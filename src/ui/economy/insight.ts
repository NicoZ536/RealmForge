/** Lesende Auswertungen für den Wirtschaftsbereich: Auslastung, Engpässe, Hinweise. Verändert nie den Spielstand. */
import { ECONOMY, HAPPINESS, PRODUCTION } from '../../game/data/balance';
import { AGES } from '../../game/data/ages';
import { BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSION_IDS, PROFESSION_MAP } from '../../game/data/professions';
import { REGION_MAP } from '../../game/data/regions';
import { RESOURCE_IDS, RESOURCE_MAP, RESOURCES } from '../../game/data/resources';
import { TROOP_IDS, TROOP_MAP } from '../../game/data/troops';
import { MILITARY } from '../../game/data/balance-world';
import { derived, mod } from '../../game/engine/derived';
import { requirementText, unmetRequirements } from '../../game/engine/metrics';
import type { Rates } from '../../game/engine/rates';
import { capacity, entries, freeSpace } from '../../game/engine/resources';
import { scaled, slotsOf, staffing } from '../../game/engine/staffing';
import { goldFlow, wageBill } from '../../game/systems/economy';
import { troopSupplyPerMinute } from '../../game/systems/military';
import { availableRecipes } from '../../game/systems/buildings';
import { diet, freeCitizens, happinessTarget } from '../../game/systems/population';
import { activeRecipe, batchInputs, batchOutputs, buildingSpeed, globalSpeed } from '../../game/systems/production';
import { canBuyGood, hasMarket, maxBuy, maxSell, partnerBlocker, previewRoute, routeLimit } from '../../game/systems/trade';
import type { Building, BuildingTypeId, Cost, GameState, GoldReason, RecipeDef, ResourceDef, ResourceId, TaxLevel } from '../../game/types';
import { duration, percent, rate, short } from '../../utils/format';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const zero = (): Record<ResourceId, number> => Object.fromEntries(RESOURCE_IDS.map((id) => [id, 0])) as Record<ResourceId, number>;

// ───────────────────────────── Auslastung ─────────────────────────────

export type ShopState = 'ok' | 'paused' | 'noWorkers' | 'noRecipe' | 'noInput' | 'storageFull' | 'fewWorkers';

export interface Workshop {
  b: Building;
  recipe: RecipeDef | null;
  slots: number;
  /** Besetzung 0..1 */
  staff: number;
  /** Anteil der Zeit, in der Rohstoffe und Lagerplatz reichen (0..1). */
  flow: number;
  /** Auslastung = Besetzung × Fluss. */
  load: number;
  state: ShopState;
  /** Ware, an der es hängt (fehlender Rohstoff oder volles Lager). */
  cause: ResourceId | null;
  /** Mengen pro Minute bei jetziger Besetzung und ungestörtem Betrieb. */
  inputs: Cost;
  outputs: Cost;
}

export interface Insight {
  shops: Workshop[];
  /** Zu erwartende Herstellung und Entnahme pro Minute. */
  supply: Record<ResourceId, number>;
  /** Bedarf pro Minute, wenn alle Betriebe ungestört arbeiten könnten. */
  demand: Record<ResourceId, number>;
  /** Volle Lager; schließt solche ein, die binnen Sekunden wieder voll sind. */
  full: ReadonlySet<ResourceId>;
  /** Beruhigte Flüsse pro Minute mit Herkunft und Verbleib. Ohne Engpässe gleich computeRates(). */
  rates: Rates;
}

const ROUNDS = 8;
/** Vorrat unter diesem Anteil (Minuten) des Bedarfs gilt als knapp. */
const SCARCE_MINUTES = 0.5;
/** Freier Platz für weniger als diesen Zeitraum (Minuten) an Überschuss gilt als voll. */
const FULL_MINUTES = 0.25;

/**
 * Erwartete Dauerauslastung aller Betriebe. Anders als der Sekundenstatus der Simulation (der bei Mangel ständig
 * zwischen „arbeitet“ und „wartet“ springt) verteilt diese Rechnung knappe Waren nach Priorität und bleibt ruhig.
 */
export function analyse(state: GameState): Insight {
  const global = globalSpeed(state);
  const fixed = zero();
  for (const [res, amount] of entries(diet(state))) fixed[res] += amount;
  fixed.food += troopSupplyPerMinute(state);

  // Häuser, deren Rezepte noch niemand kennt (etwa ein frühes Heilerhaus), stellen nichts her.
  const makers = derived(state).order.filter((b) => activeRecipe(b) !== null || availableRecipes(state, b).length > 0);
  const shops = makers.map((b): Workshop => {
    const recipe = activeRecipe(b);
    const slots = slotsOf(b);
    const staff = staffing(b);
    const perMinute = recipe ? (60 / recipe.duration) * buildingSpeed(state, b, global) : 0;
    const times = (cost: Cost): Cost => Object.fromEntries(entries(cost).map(([res, amount]) => [res, amount * perMinute]));
    const shop: Workshop = {
      b, recipe, slots, staff, flow: 1, load: 0, state: 'ok', cause: null,
      inputs: recipe ? times(batchInputs(state, b, recipe)) : {}, outputs: recipe ? times(batchOutputs(state, b, recipe)) : {},
    };
    if (b.paused) Object.assign(shop, { flow: 0, state: 'paused' });
    else if (slots > 0 && b.workers === 0) Object.assign(shop, { flow: 0, state: 'noWorkers' });
    else if (!recipe) Object.assign(shop, { flow: 0, state: 'noRecipe' });
    return shop;
  });
  const running = shops.filter((s) => s.state === 'ok');

  const demand = { ...fixed };
  const nominal = zero();
  for (const s of running) {
    for (const [res, amount] of entries(s.inputs)) demand[res] += amount;
    for (const [res, amount] of entries(s.outputs)) nominal[res] += amount;
  }
  const full = new Set(RESOURCE_IDS.filter((res) => {
    const surplus = nominal[res] - demand[res];
    return state.resources[res] >= capacity(state, res) * 0.995 || (surplus > 0 && freeSpace(state, res) < surplus * FULL_MINUTES);
  }));
  let supply = { ...nominal };
  let used = { ...demand };
  for (let round = 0; round < ROUNDS; round++) {
    const left = zero();
    for (const res of RESOURCE_IDS) {
      left[res] = state.resources[res] < demand[res] * SCARCE_MINUTES ? Math.max(0, supply[res] - fixed[res]) : Infinity;
    }
    const nextSupply = zero();
    const nextUsed = { ...fixed };
    for (const s of running) {
      let inFlow = 1;
      let missing: ResourceId | null = null;
      for (const [res, amount] of entries(s.inputs)) {
        const batch = amount > 0 && s.recipe ? (batchInputs(state, s.b, s.recipe)[res] ?? 0) : 0;
        const share = batch > capacity(state, res) ? 0 : amount > 0 ? Math.min(1, left[res] / amount) : 1;
        if (share < inFlow) { inFlow = share; missing = res; }
      }
      const outs = entries(s.outputs);
      let outFlow = 1;
      if (outs.length > 0 && outs.every(([res]) => full.has(res))) {
        outFlow = Math.min(1, Math.max(...outs.map(([res]) => (nominal[res] > 0 ? used[res] / nominal[res] : 1))));
      }
      s.flow = Math.min(inFlow, outFlow);
      s.state = 'ok';
      s.cause = null;
      if (s.flow < 0.9) {
        s.state = outFlow <= inFlow ? 'storageFull' : 'noInput';
        s.cause = s.state === 'noInput' ? missing : (outs[0]?.[0] ?? null);
      } else if (s.staff < 0.6) s.state = 'fewWorkers';
      for (const [res, amount] of entries(s.inputs)) {
        left[res] -= amount * s.flow;
        nextUsed[res] += amount * s.flow;
      }
      for (const [res, amount] of outs) nextSupply[res] += amount * s.flow;
    }
    supply = nextSupply;
    used = nextUsed;
  }
  for (const s of shops) s.load = clamp(s.staff * s.flow, 0, 1);
  return { shops, supply, demand, full, rates: steadyRates(state, shops) };
}

function steadyRates(state: GameState, shops: readonly Workshop[]): Rates {
  const rates = {} as Rates;
  for (const id of RESOURCE_IDS) rates[id] = { produced: 0, consumed: 0, net: 0, sources: [], sinks: [] };
  const add = (res: ResourceId, value: number, label: string, uid: number | null) => {
    if (Math.abs(value) < 1e-3) return;
    const line = rates[res];
    if (value > 0) line.produced += value;
    else line.consumed -= value;
    line[value > 0 ? 'sources' : 'sinks'].push({ uid, label, perMinute: Math.abs(value) });
  };
  for (const s of shops) {
    const { name } = BUILDING_MAP[s.b.type];
    for (const [res, v] of entries(s.outputs)) add(res, v * s.flow, name, s.b.uid);
    for (const [res, v] of entries(s.inputs)) add(res, -v * s.flow, name, s.b.uid);
  }
  for (const [res, v] of entries(diet(state))) add(res, -v, 'Bewohner', null);
  for (const part of goldFlow(state).parts) add('gold', part.perMinute, part.label, null);
  add('food', -troopSupplyPerMinute(state), 'Truppen', null);
  for (const id of RESOURCE_IDS) rates[id].net = rates[id].produced - rates[id].consumed;
  return rates;
}

/** Kurze Zustandsangabe eines Betriebs. */
export function shopText(state: GameState, s: Workshop, insight: Insight): string {
  switch (s.state) {
    case 'paused': return 'Angehalten';
    case 'noWorkers': return 'Keine Arbeiter';
    case 'noRecipe': return 'Wähle, was hier hergestellt werden soll';
    case 'fewWorkers': return `Nur ${s.b.workers} von ${s.slots} Plätzen besetzt`;
    case 'storageFull': return s.cause ? `Lager voll: ${RESOURCE_MAP[s.cause].name}` : 'Lager voll';
    case 'noInput': return s.cause ? shortageText(state, s.cause, insight) : 'Rohstoffe fehlen';
    default: return s.staff < 1 ? `${s.b.workers} von ${s.slots} Plätzen besetzt` : 'Läuft ungestört';
  }
}

function shortageText(state: GameState, res: ResourceId, { supply, demand }: Insight): string {
  const name = RESOURCE_MAP[res].name;
  const need = amount(demand[res]);
  if (supply[res] < 0.05) return `${name} fehlt: ${need} pro Minute nötig, nichts kommt nach`;
  if (supply[res] >= demand[res]) return state.resources[res] < 1 ? `${name} fehlt` : `${name}: Der Vorrat reicht nicht für einen Durchlauf`;
  return `${name} ist knapp: ${amount(supply[res])} von ${need} pro Minute`;
}

/** Menge ohne Vorzeichen, unter 10 mit einer Nachkommastelle. */
export const amount = (value: number): string => {
  const text = rate(Math.abs(value));
  return text === '±0' ? '0' : text.slice(1);
};
/** Ganze Zahl mit Vorzeichen, z. B. +1.240. */
export const signed = (value: number): string => (Math.abs(value) < 0.5 ? '±0' : `${value > 0 ? '+' : ''}${short(value)}`);

export interface ShopGroup { type: BuildingTypeId; shops: Workshop[]; load: number; worst: Workshop; trouble: boolean }

/** Betriebe je Gebäudeart in Datenreihenfolge der Gebäudeliste. */
export function groupShops(shops: readonly Workshop[]): ShopGroup[] {
  const map = new Map<BuildingTypeId, Workshop[]>();
  for (const s of shops) map.set(s.b.type, [...(map.get(s.b.type) ?? []), s]);
  const order = Object.keys(BUILDING_MAP);
  return [...map].map(([type, list]) => {
    const active = list.filter((s) => s.state !== 'paused');
    const worst = [...(active.length ? active : list)].sort((a, b) => Number(a.state === 'ok') - Number(b.state === 'ok') || a.load - b.load)[0]!;
    return {
      type, shops: list.sort((a, b) => a.b.uid - b.b.uid), worst, trouble: worst.state !== 'ok' && worst.state !== 'paused',
      load: list.reduce((sum, s) => sum + s.load, 0) / list.length,
    };
  }).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}

// ───────────────────────────── Vorräte ─────────────────────────────

export type Forecast = { kind: 'empty' | 'full'; seconds: number } | null;

/** Zeit bis zum leeren oder vollen Lager beim jetzigen Fluss. */
export function forecast(state: GameState, res: ResourceId, { rates, full }: Insight): Forecast {
  const { net } = rates[res];
  const stock = state.resources[res];
  if (net < -0.05 && stock > 0.5) return { kind: 'empty', seconds: (stock / -net) * 60 };
  if (net > 0.05 && !full.has(res)) return { kind: 'full', seconds: (freeSpace(state, res) / net) * 60 };
  return null;
}

export const forecastText = (f: Forecast): string | null => (f && f.seconds < 86_400 ? `${f.kind === 'empty' ? 'leer' : 'voll'} in ${duration(f.seconds)}` : null);

/** Dem Spieler bekannte Waren. */
export const knownResources = (state: GameState): ResourceDef[] => RESOURCES.filter((r) => state.seen[r.id] || state.resources[r.id] > 0);

export interface FillState { share: number; full: boolean; low: boolean }
export function fillState(state: GameState, res: ResourceId, { rates, full }: Insight): FillState {
  const share = clamp(state.resources[res] / Math.max(1, capacity(state, res)), 0, 1);
  return { share, full: full.has(res), low: share < 0.08 && rates[res].net <= 0.05 };
}

// ───────────────────────────── Hinweise ─────────────────────────────

export type Jump =
  | { to: 'building'; uid: number } | { to: 'shops'; type: BuildingTypeId } | { to: 'resource'; res: ResourceId }
  | { to: 'finance' } | { to: 'storage' } | { to: 'workers' };
export interface Issue { id: string; tone: 'bad' | 'warn'; icon: string; title: string; text: string; jump: Jump; weight: number }

const SOON = 900;
const names = (list: readonly ResourceId[], max = 3): string =>
  list.slice(0, max).map((r) => RESOURCE_MAP[r].name).join(', ') + (list.length > max ? ` und ${list.length - max} weitere` : '');

/** Dringendes zuerst: Löhne und Versorgung, dann stehende Betriebe, zuletzt volle Lager. */
export function issues(state: GameState, insight: Insight): Issue[] {
  const out: Issue[] = [];
  const { unpaid } = state.economy;
  const goldAhead = forecast(state, 'gold', insight);
  if (unpaid > 0.02) {
    out.push({
      id: 'unpaid', tone: 'bad', icon: 'ui:coins', title: 'Löhne bleiben aus', weight: 100, jump: { to: 'finance' },
      text: `${percent(unpaid)} der Ausgaben sind nicht gedeckt. Alle Betriebe arbeiten ${percent(unpaid * PRODUCTION.unpaidPenalty)} langsamer.`,
    });
  } else if (goldAhead?.kind === 'empty' && goldAhead.seconds < 3600) {
    out.push({
      id: 'gold', tone: 'bad', icon: 'res:gold', title: 'Die Schatzkammer leert sich', weight: 90, jump: { to: 'finance' },
      text: `In ${duration(goldAhead.seconds)} ist das Gold aufgebraucht, dann bleiben Löhne aus.`,
    });
  }
  for (const res of ['food', 'water'] as const) {
    const supply = res === 'food' ? state.population.foodSupply : state.population.waterSupply;
    const ahead = forecast(state, res, insight);
    const name = RESOURCE_MAP[res].name;
    if (supply < 0.95) {
      out.push({
        id: res, tone: 'bad', icon: `res:${res}`, title: res === 'food' ? 'Dein Volk hungert' : 'Dein Volk leidet Durst', weight: 98, jump: { to: 'resource', res },
        text: `Nur ${percent(supply)} des Bedarfs sind gedeckt. Die Zufriedenheit sinkt.`,
      });
    } else if (ahead?.kind === 'empty' && ahead.seconds < SOON) {
      out.push({
        id: res, tone: 'bad', icon: `res:${res}`, title: `${name} geht zur Neige`, weight: 95, jump: { to: 'resource', res },
        text: `Reicht noch ${duration(ahead.seconds)}. Es fehlen ${amount(insight.rates[res].net)} pro Minute.`,
      });
    }
  }

  const groups = new Map<string, Workshop[]>();
  const understaffed: Workshop[] = [];
  for (const s of insight.shops) {
    if (s.state === 'fewWorkers' || s.state === 'noWorkers') understaffed.push(s);
    else if (s.state === 'noInput' || s.state === 'noRecipe') {
      const key = `${s.b.type}:${s.state}:${s.cause ?? ''}`;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
  }
  for (const [id, list] of groups) {
    const first = list[0]!;
    const flow = list.reduce((sum, s) => sum + s.flow, 0) / list.length;
    const what = first.state === 'noRecipe' ? 'ohne Rezept' : flow < 0.05 ? 'steht still' : `läuft nur zu ${percent(flow)}`;
    out.push({
      id, tone: flow < 0.05 ? 'bad' : 'warn', icon: `building:${first.b.type}`, title: `${BUILDING_MAP[first.b.type].name} ${what}`,
      text: `${list.length > 1 ? `${list.length} Gebäude betroffen. ` : ''}${shopText(state, first, insight)}`, weight: 70 - flow * 30 + Math.min(5, list.length),
      jump: list.length === 1 ? { to: 'building', uid: first.b.uid } : { to: 'shops', type: first.b.type },
    });
  }
  if (understaffed.length > 0) {
    const open = understaffed.reduce((sum, s) => sum + s.slots - s.b.workers, 0);
    const free = freeCitizens(state);
    const only = understaffed.length === 1 ? understaffed[0]! : null;
    out.push({
      id: 'staff', tone: understaffed.some((s) => s.state === 'noWorkers') ? 'bad' : 'warn', icon: only ? `building:${only.b.type}` : 'happy:work',
      title: only ? `${BUILDING_MAP[only.b.type].name} ${only.b.workers === 0 ? 'ohne Arbeiter' : 'unterbesetzt'}` : `${understaffed.length} Betriebe unterbesetzt`,
      text: `${open} ${open === 1 ? 'Stelle ist' : 'Stellen sind'} offen. ${free === 0 ? 'Niemand ist frei.' : free === 1 ? '1 Bewohner ist frei.' : `${free} Bewohner sind frei.`}`,
      weight: free > 0 ? 80 : 45, jump: only ? { to: 'building', uid: only.b.uid } : { to: 'workers' },
    });
  }

  const full = [...insight.full].filter((res) => (res === 'gold' ? goldFlow(state).net > 0 : insight.shops.some((s) => s.state === 'storageFull' && s.outputs[res])));
  if (full.length > 0) {
    const gold = full.includes('gold');
    out.push({
      id: 'full', tone: 'warn', icon: full.length === 1 ? `res:${full[0]}` : 'ui:storage', weight: gold ? 65 : 40,
      title: gold ? 'Die Schatzkammer ist voll' : full.length === 1 ? `Lager voll: ${RESOURCE_MAP[full[0]!].name}` : `${full.length} Lager sind voll`,
      text: gold ? 'Weitere Einnahmen verfallen. Investiere oder schaffe Platz.' : full.length === 1 ? 'Die Herstellung ruht. Verkaufe, verbrauche oder baue das Lager aus.' : `${names(full)}. Die Herstellung ruht.`,
      jump: full.length === 1 ? { to: 'resource', res: full[0]! } : { to: 'storage' },
    });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

export interface Upcoming { res: ResourceId; kind: 'empty' | 'full'; seconds: number }
/** Lager, die in absehbarer Zeit leer oder voll sind, das nächste zuerst. */
export function upcoming(state: GameState, insight: Insight, within = 3600): Upcoming[] {
  return knownResources(state)
    .flatMap((r) => {
      const f = forecast(state, r.id, insight);
      return f && f.seconds < within ? [{ res: r.id, ...f }] : [];
    })
    .sort((a, b) => a.seconds - b.seconds);
}

// ───────────────────────────── Freischaltung ─────────────────────────────

/** Was dem Bau noch im Weg steht (ohne Kosten); null = baubar. */
export function buildingLock(state: GameState, type: BuildingTypeId): string | null {
  const def = BUILDING_MAP[type];
  if (state.age < def.age) return `Ab Zeitalter: ${AGES[def.age]!.name}`;
  const unmet = unmetRequirements(state, def.requires)[0];
  if (unmet) return `Benötigt: ${requirementText(unmet)}`;
  if (def.region && state.regions[def.region].status !== 'claimed') return `Region noch nicht erschlossen: ${REGION_MAP[def.region].name}`;
  return null;
}
export function recipeLock(state: GameState, recipe: RecipeDef): string | null {
  if (state.age < recipe.age) return `Ab Zeitalter: ${AGES[recipe.age]!.name}`;
  const unmet = unmetRequirements(state, recipe.requires)[0];
  return unmet ? `Benötigt: ${requirementText(unmet)}` : null;
}

// ───────────────────────────── Finanzen ─────────────────────────────

export interface TaxOption { level: TaxLevel; name: string; income: number; /** Punkte auf die Zufriedenheit. */ mood: number; /** Zufriedenheit, die sich einpendelt. */ target: number }
export function taxOptions(state: GameState, incomeAt: (level: TaxLevel) => number): TaxOption[] {
  const target = happinessTarget(state);
  return ([0, 1, 2, 3, 4] as const).map((level) => ({
    level, name: ECONOMY.taxNames[level]!, income: incomeAt(level), mood: HAPPINESS.tax[level],
    target: clamp(target + HAPPINESS.tax[level] - HAPPINESS.tax[state.economy.tax], 0, 100),
  }));
}

export interface BillLine { icon: string; label: string; count: number; perMinute: number }
const byAmount = (list: BillLine[]): BillLine[] => list.filter((l) => l.perMinute > 0.005).sort((a, b) => b.perMinute - a.perMinute);

/** Aufschlüsselung eines Postens des Goldflusses; die Summe entspricht dem Posten. */
export function billLines(state: GameState, id: 'taxes' | 'buildings' | 'wages' | 'upkeep' | 'military'): BillLine[] {
  const total = Math.abs(goldFlow(state).parts.find((p) => p.id === id)?.perMinute ?? 0);
  const built = state.buildings.filter((b) => b.level > 0);
  if (id === 'wages') {
    if (wageBill(state) <= 0) return [];
    const factor = Math.max(0.2, 1 + mod(state, 'wages'));
    return byAmount(PROFESSION_IDS.map((p) => {
      const workers = built.reduce((n, b) => n + (BUILDING_MAP[b.type].workers?.profession === p ? b.workers : 0), 0);
      return { icon: `prof:${p}`, label: PROFESSION_MAP[p].plural, count: workers, perMinute: workers * PROFESSION_MAP[p].wage * (1 + 0.05 * state.population.training[p]) * factor };
    }));
  }
  if (id === 'military') {
    const { troops, expedition } = state.military;
    const raw = TROOP_IDS.map((t) => ({ icon: `troop:${t}`, label: TROOP_MAP[t].name, count: troops[t] + (expedition?.troops[t] ?? 0), pay: MILITARY.pay[t] }));
    const sum = raw.reduce((n, l) => n + l.count * l.pay, 0);
    return byAmount(raw.map(({ pay, ...l }) => ({ ...l, perMinute: sum > 0 ? (l.count * pay * total) / sum : 0 })));
  }
  if (id === 'taxes') return [{ icon: 'ui:population', label: 'Bewohner', count: state.population.total, perMinute: total }];
  const map = new Map<BuildingTypeId, { count: number; value: number }>();
  for (const b of built) {
    const def = BUILDING_MAP[b.type];
    const value = id === 'upkeep' ? scaled(def.upkeep, b.level) : scaled(def.goldIncome, b.level) * (b.paused ? 0 : staffing(b));
    if (value <= 0) continue;
    const line = map.get(b.type) ?? { count: 0, value: 0 };
    map.set(b.type, { count: line.count + 1, value: line.value + value });
  }
  const sum = [...map.values()].reduce((n, l) => n + l.value, 0);
  return byAmount([...map].map(([type, l]) => ({ icon: `building:${type}`, label: BUILDING_MAP[type].name, count: l.count, perMinute: sum > 0 ? (l.value * total) / sum : 0 })));
}

/** Durchschnittlicher Goldstrom laufender Handelsrouten pro Minute, wenn jede Fahrt voll beladen ist. */
export function routeGold(state: GameState): number {
  const limit = routeLimit(state);
  return state.trade.routes.reduce((sum, r, i) =>
    (r.active && i < limit && !partnerBlocker(state, r.partner) ? sum + previewRoute(state, r.partner, r.mode, r.res, r.amount).goldPerMinute : sum), 0);
}

/** Beschriftung der Anlässe im Kassenbuch: als Einnahme und als Ausgabe. */
const BOOK_LABELS: Record<GoldReason, { icon: string; income: string; expense: string }> = {
  taxes: { icon: 'ui:crown', income: 'Steuern', expense: 'Steuern' },
  buildings: { icon: 'building:market', income: 'Gebäudeerträge', expense: 'Gebäude' },
  wages: { icon: 'happy:work', income: 'Löhne', expense: 'Löhne' },
  upkeep: { icon: 'ui:storage', income: 'Unterhalt', expense: 'Gebäudeunterhalt' },
  military: { icon: 'ui:sword', income: 'Kriegsbeute', expense: 'Militär' },
  trade: { icon: 'ui:trade', income: 'Handel am Markt', expense: 'Einkauf am Markt' },
  route: { icon: 'ui:route', income: 'Handelsrouten', expense: 'Einkauf auf Routen' },
  contract: { icon: 'ui:scroll', income: 'Aufträge', expense: 'Aufträge' },
  gather: { icon: 'gather:gold', income: 'Von Hand kassiert', expense: 'Von Hand' },
  reward: { icon: 'ui:quest', income: 'Aufgaben und Aufstiege', expense: 'Aufgaben' },
  event: { icon: 'ui:event', income: 'Ereignisse', expense: 'Ereignisse' },
  raid: { icon: 'ui:shield', income: 'Abgewehrte Überfälle', expense: 'Geraubt' },
  build: { icon: 'ui:hammer', income: 'Erstattung aus Bauten', expense: 'Bau und Ausbau' },
  research: { icon: 'nav:research', income: 'Erstattete Forschung', expense: 'Forschung' },
  region: { icon: 'nav:map', income: 'Regionen', expense: 'Regionen' },
  diplomacy: { icon: 'ui:treaty', income: 'Diplomatie', expense: 'Diplomatie' },
  people: { icon: 'ui:population', income: 'Volk', expense: 'Feste und Ausbildung' },
  tools: { icon: 'ui:builder', income: 'Werkzeuge', expense: 'Werkzeuge' },
  realm: { icon: 'ui:star', income: 'Reich', expense: 'Zeitalter und Talente' },
  wonder: { icon: 'building:wonder', income: 'Weltwunder', expense: 'Weltwunder' },
  other: { icon: 'res:gold', income: 'Sonstiges', expense: 'Sonstiges' },
};
export interface BookLine { id: GoldReason; icon: string; label: string; amount: number }
export interface HourBook { income: BookLine[]; expense: BookLine[]; earned: number; spent: number }

/** Tatsächlich gebuchtes Gold der letzten Stunde nach Anlass, größte Posten zuerst. */
export function hourBook(state: GameState): HourBook {
  const oldest = Math.floor(state.time / ECONOMY.bookPage) - ECONOMY.bookPages;
  const pages = state.economy.goldBook.filter((p) => p.at > oldest);
  const side = (kind: 'income' | 'expense'): BookLine[] =>
    (Object.keys(BOOK_LABELS) as GoldReason[])
      .map((id) => ({ id, icon: BOOK_LABELS[id].icon, label: BOOK_LABELS[id][kind], amount: pages.reduce((sum, p) => sum + (p[kind][id] ?? 0), 0) }))
      .filter((l) => l.amount >= 0.5)
      .sort((a, b) => b.amount - a.amount);
  const income = side('income'), expense = side('expense');
  const total = (list: readonly BookLine[]) => list.reduce((sum, l) => sum + l.amount, 0);
  return { income, expense, earned: total(income), spent: total(expense) };
}

// ───────────────────────────── Handel ─────────────────────────────

export type TradeMode = 'sell' | 'buy';
export const tradeLimit = (state: GameState, mode: TradeMode, res: ResourceId): number => (mode === 'sell' ? maxSell(state, res) : maxBuy(state, res));

/** Warum gerade nicht gehandelt werden kann; null = möglich. `max` ist die Grenze aus tradeLimit. */
export function tradeBlocker(state: GameState, mode: TradeMode, res: ResourceId, max: number, wanted: number): string | null {
  const { name } = RESOURCE_MAP[res];
  if (!hasMarket(state)) return 'Dafür brauchst du einen Marktplatz';
  if (mode === 'sell') {
    if (state.resources[res] < 1) return `Nichts auf Lager: ${name}`;
    if (max < 1) return 'Deine Schatzkammer ist voll';
  } else {
    if (!canBuyGood(state, res)) return 'Diese Ware führt noch kein Händler';
    if (freeSpace(state, res) < 1) return `Das Lager ist voll: ${name}`;
    if (max < 1) return 'Nicht genug Gold';
  }
  if (wanted < 1) return 'Wähle eine Menge';
  if (wanted > max) return `Höchstens ${short(max)} möglich`;
  return null;
}

/** Gut greifbare Schrittweite für den Schrittwähler. */
export function stepFor(max: number): number {
  if (max <= 30) return 1;
  const raw = max / 20;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / magnitude;
  return Math.max(1, (lead < 2 ? 1 : lead < 5 ? 2 : 5) * magnitude);
}
