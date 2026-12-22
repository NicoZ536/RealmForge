/** Reine Lesefunktionen der Königreichsansicht: Zustand, Wirkung und Empfehlungen in Klartext. Verändert nie den Spielstand. */
import { AGES } from '../../game/data/ages';
import { HAPPINESS, MAP, PRODUCTION, STORAGE } from '../../game/data/balance';
import { BUILDINGS, BUILDING_MAP } from '../../game/data/buildings';
import { RECIPES } from '../../game/data/recipes';
import { REGION_MAP } from '../../game/data/regions';
import { CATEGORY_NAMES, RESOURCE_MAP } from '../../game/data/resources';
import { adjacencyBonus, derived, mod, roadTiles, touchesRoad } from '../../game/engine/derived';
import { getMetric, requirementText, unmetRequirements } from '../../game/engine/metrics';
import { computeRates } from '../../game/engine/rates';
import { capacity, entries, exceedsCapacity, missing, storageLimit } from '../../game/engine/resources';
import { scaled, staffing, workerSlots } from '../../game/engine/staffing';
import {
  availableRecipes, buildBlocker, buildingCost, checkPlacement, constructionQueue, countType, isUnlocked, maxCountOf, maxLevelOf, occupancy,
} from '../../game/systems/buildings';
import { freeCitizens, growthPerMinute, popCap } from '../../game/systems/population';
import { activeRecipe, batchInputs, batchOutputs, globalSpeed } from '../../game/systems/production';
import { nextAge } from '../../game/systems/progression';
import { activeQuests } from '../../game/systems/quests';
import type {
  Building, BuildingCategory, BuildingDef, BuildingTypeId, Cost, GameState, GatherId, GotoTarget, RecipeDef, ResourceCategory, ResourceId, Rotation,
} from '../../game/types';
import { effectText, FACTOR_NAMES, isGood } from '../effects';
import { short } from '../../utils/format';

const de = (value: number, digits = 0) => value.toLocaleString('de-DE', { maximumFractionDigits: digits });
/** Kleine Mengen mit einer Nachkommastelle, große kompakt. */
export const amount = (value: number): string => (Math.abs(value) < 9.95 ? de(value, 1) : Math.abs(value) < 10_000 ? de(value) : short(value));

// ───────────────────────────── Tempo und Mengen ─────────────────────────────

/** Tempo eines Gebäudes bei voller Besetzung (1 = Nennleistung), einschließlich Zufriedenheit und Fleißrausch. */
export function fullSpeed(state: GameState, b: Building): number {
  const share = staffing(b);
  const live = derived(state).speed.get(b.uid);
  if (live && share > 0) return (live / share) * globalSpeed(state);
  const profession = BUILDING_MAP[b.type].workers?.profession;
  const training = profession ? state.population.training[profession] * PRODUCTION.trainingBonus : 0;
  const labour = 1 + mod(state, 'worker.efficiency') + training + (profession ? mod(state, `profession.${profession}`) : 0);
  const place = b.x < 0 ? 1 : 1 + (touchesRoad(b, roadTiles(state)) ? MAP.roadBonus : 0) + adjacencyBonus(state, b);
  return place * labour * globalSpeed(state);
}

/** Gedachtes Gebäude ohne Standort, für Vorschauen vor dem Bau. */
export function blueprint(state: GameState, type: BuildingTypeId, level = 1): Building {
  const b: Building = {
    uid: -1, type, level, x: -1, y: -1, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0, buildSeq: 0,
    paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  b.recipe = availableRecipes(state, b)[0] ?? null;
  return b;
}

const perMinute = (cost: Cost, recipe: RecipeDef, speed: number): Cost =>
  Object.fromEntries(entries(cost).map(([res, n]) => [res, (n * speed * 60) / recipe.duration]));

/** Ein- und Ausgänge je Minute bei gegebenem Tempo. */
export function flow(state: GameState, b: Building, recipe: RecipeDef, speed: number): { inputs: Cost; outputs: Cost } {
  return { inputs: perMinute(batchInputs(state, b, recipe), recipe, speed), outputs: perMinute(batchOutputs(state, b, recipe), recipe, speed) };
}

// ───────────────────────────── Wirkung je Stufe ─────────────────────────────

export interface Stat {
  key: string;
  icon: string;
  label: string;
  value: number;
  text: string;
  /** Kosten statt Nutzen: ein höherer Wert ist kein Gewinn. */
  burden?: boolean;
}

const STORAGE_ICONS: Record<ResourceCategory | 'gold', string> = { basic: 'ui:storage', raw: 'res:coal', processed: 'res:planks', rare: 'res:gems', gold: 'res:gold' };

/** Alle Wirkungen eines Gebäudes auf einer Stufe, bei voller Besetzung. */
export function statsAt(state: GameState, b: Building, level: number): Stat[] {
  const def = BUILDING_MAP[b.type];
  const at: Building = { ...b, level };
  const out: Stat[] = [];
  const add = (key: string, icon: string, label: string, value: number, text = amount(value), burden = false) => {
    if (value !== 0) out.push({ key, icon, label, value, text, ...(burden ? { burden } : {}) });
  };
  const recipe = activeRecipe(at);
  if (recipe) {
    const { inputs, outputs } = flow(state, at, recipe, fullSpeed(state, b));
    for (const [res, n] of entries(outputs)) add(`out.${res}`, `res:${res}`, `${RESOURCE_MAP[res].name} je Minute`, n);
    for (const [res, n] of entries(inputs)) add(`in.${res}`, `res:${res}`, `Verbrauch ${RESOURCE_MAP[res].name}`, n, amount(n), true);
  }
  add('housing', 'ui:home', 'Wohnraum', scaled(def.housing, level) * (1 + mod(state, 'pop.cap')));
  add('service', def.service ? `happy:${def.service.factor}` : '', def.service ? `${FACTOR_NAMES[def.service.factor]} für Bewohner` : '', Math.floor(scaled(def.service?.coverage, level)));
  add('security', 'ui:security', 'Sicherheit', scaled(def.security, level));
  add('gold', 'res:gold', 'Gold je Minute', scaled(def.goldIncome, level) * (1 + mod(state, 'prod.res.gold')));
  const research = scaled(def.researchSpeed, level);
  add('research', 'nav:research', 'Forschungstempo', research, `+${de(research * 100)} %`);
  for (const [key, value] of Object.entries(def.storage ?? {}) as [ResourceCategory | 'gold', { base: number }][]) {
    const bonus = (1 + state.age * STORAGE.perAge) * (1 + mod(state, 'storage.all') + (key === 'gold' ? 0 : mod(state, `storage.cat.${key}`)));
    add(`storage.${key}`, STORAGE_ICONS[key], key === 'gold' ? 'Lager: Gold' : `Lager: ${CATEGORY_NAMES[key]}`, Math.floor(scaled(value, level) * bonus));
  }
  for (const e of def.effectsPerLevel ?? []) {
    const text = effectText(e, level);
    const cut = text.indexOf(' ', text.includes(' %') ? text.indexOf(' %') + 1 : 0);
    add(e.mod, isGood(e) ? 'ui:up' : 'ui:down', text.slice(cut + 1), e.add * level, text.slice(0, cut));
  }
  add('beauty', 'ui:happiness', 'Schönheit', def.beauty ?? 0, `+${de(def.beauty ?? 0, 2)}`);
  add('jobs', def.workers ? `prof:${def.workers.profession}` : '', 'Arbeitsplätze', workerSlots(def, level));
  if (state.age >= 1) add('upkeep', 'ui:coins', 'Unterhalt je Minute', scaled(def.upkeep, level) * Math.max(0.2, 1 + mod(state, 'upkeep')), undefined, true);
  return out;
}

export interface StatRow { stat: Stat; /** Wirkung des Ausbaus; fehlt bei Unverändertem. */ change?: { from: string; to: string; /** Null = weder Gewinn noch Verlust. */ better: boolean | null } }

/**
 * Wirkungen eines Gebäudes, mit `next` samt Vorher/Nachher der nächsten Stufe. Warenfluss und Arbeitsplätze haben im
 * Blatt eigene Abschnitte und erscheinen deshalb nur, wenn der Ausbau sie verändert.
 */
export function effectRows(state: GameState, b: Building, next: boolean): StatRow[] {
  const shownElsewhere = (key: string) => key === 'jobs' || key.startsWith('out.') || key.startsWith('in.');
  const now = statsAt(state, b, b.level);
  if (!next) return now.filter((s) => !shownElsewhere(s.key)).map((stat) => ({ stat }));
  const before = new Map(now.map((s) => [s.key, s]));
  return statsAt(state, b, b.level + 1).flatMap((stat): StatRow[] => {
    const old = before.get(stat.key);
    if (old?.text === stat.text) return shownElsewhere(stat.key) ? [] : [{ stat }];
    return [{ stat, change: { from: old?.text ?? '0', to: stat.text, better: stat.burden ? null : stat.value > (old?.value ?? 0) } }];
  });
}

/** Die wichtigsten Wirkungen eines Neubaus für die Bauliste. */
export function mainStats(state: GameState, type: BuildingTypeId): Stat[] {
  const list = statsAt(state, blueprint(state, type), 1);
  const gains = list.filter((s) => !s.burden && s.key !== 'jobs');
  return gains.length > 0 ? gains : list.filter((s) => s.key === 'jobs');
}

// ───────────────────────────── Zustand ─────────────────────────────

export interface Diagnosis {
  id: 'constructing' | 'waiting' | 'paused' | 'noWorkers' | 'noInput' | 'storageFull' | 'short' | 'active' | 'rest';
  label: string;
  icon: string;
  tone: 'good' | 'bad' | 'gold' | 'dark';
  /** Was der Spieler tun kann; null = alles in Ordnung. */
  help: string | null;
  /** Ware, um die es geht. */
  res?: ResourceId;
  goto?: { target: GotoTarget; label: string };
}

/** Gebäude, die eine Ware herstellen und bereits gebaut werden können (oder regional sind). */
export const producersOf = (res: ResourceId): BuildingTypeId[] => [...new Set(RECIPES.filter((r) => r.outputs[res]).map((r) => r.building))];

function sourceHint(state: GameState, res: ResourceId): string {
  const known = producersOf(res).filter((type) => isUnlocked(state, type));
  const own = known.find((type) => state.buildings.some((b) => b.type === type && b.level > 0));
  const name = RESOURCE_MAP[res].name;
  if (own) return `${name} kommt aus: ${BUILDING_MAP[own].name}. Mehr Arbeiter oder ein Ausbau dort helfen.`;
  if (known[0]) return `${name} stellt ein Gebäude her, das dir noch fehlt: ${BUILDING_MAP[known[0]].name}.`;
  return `${name} erhältst du über Handel, Regionen oder spätere Bauten.`;
}

export function diagnose(state: GameState, b: Building): Diagnosis {
  const def = BUILDING_MAP[b.type];
  if (b.level === 0) {
    const waiting = constructionQueue(state).indexOf(b) >= derived(state).builderSlots;
    return waiting
      ? { id: 'waiting', label: 'Wartet auf Bautrupp', icon: 'ui:time', tone: 'dark', help: 'Alle Bautrupps sind beschäftigt. Weitere bringt ein größeres Rathaus.' }
      : { id: 'constructing', label: 'Im Bau', icon: 'ui:builder', tone: 'gold', help: null };
  }
  if (b.paused) return { id: 'paused', label: 'Pausiert', icon: 'ui:pause', tone: 'dark', help: 'Der Betrieb ruht und wirkt nicht. Setze ihn fort, wenn du ihn wieder brauchst.' };
  const slots = workerSlots(def, b.level);
  if (slots > 0 && b.workers === 0) {
    if (freeCitizens(state) > 0) return { id: 'noWorkers', label: 'Keine Arbeiter', icon: 'ui:population', tone: 'bad', help: 'Teile unten freie Bewohner zu, dann geht es sofort los.' };
    const full = state.population.total >= popCap(state) || growthPerMinute(state) <= 0;
    return {
      id: 'noWorkers', label: 'Keine Arbeiter', icon: 'ui:population', tone: 'bad',
      help: full ? 'Niemand ist frei. Baue Wohnraum oder ziehe Arbeiter aus einem anderen Gebäude ab.' : 'Niemand ist frei. Neue Siedler sind unterwegs, oder du ziehst anderswo Arbeiter ab.',
      goto: { target: 'workers', label: 'Arbeiter verteilen' },
    };
  }
  const recipe = activeRecipe(b);
  if (def.recipes && recipe) {
    if (b.status === 'noInput') {
      const lack = entries(batchInputs(state, b, recipe)).find(([res, n]) => state.resources[res] < n)?.[0];
      if (lack) return { id: 'noInput', label: `Es fehlt ${RESOURCE_MAP[lack].name}`, icon: `res:${lack}`, tone: 'bad', help: sourceHint(state, lack), res: lack };
    }
    if (b.status === 'storageFull') {
      const [res] = entries(recipe.outputs)[0] ?? [];
      if (res) return { id: 'storageFull', label: 'Lager voll', icon: 'ui:storage', tone: 'bad', res, help: `Für ${RESOURCE_MAP[res].name} ist kein Platz mehr. Verbrauche oder verkaufe Vorräte, oder erweitere Lagerhaus und Rathaus.` };
    }
  }
  if (b.type === 'wonder') return { id: 'rest', label: 'Stätte der Weltwunder', icon: 'ui:star', tone: 'good', help: null };
  if (def.category === 'decor' || def.category === 'housing') return { id: 'rest', label: def.category === 'decor' ? 'Schmückt dein Reich' : 'Bewohnt', icon: 'ui:check', tone: 'good', help: null };
  if (slots > 0 && b.workers < slots) {
    return { id: 'short', label: `${b.workers} von ${slots} Plätzen besetzt`, icon: 'ui:population', tone: 'gold', help: null };
  }
  return { id: 'active', label: 'In Betrieb', icon: 'ui:check', tone: 'good', help: null };
}

// ───────────────────────────── Baumenü ─────────────────────────────

export interface BuildEntry {
  def: BuildingDef;
  count: number;
  max: number;
  cost: Cost;
  /** 0 = jetzt baubar, 1 = Rohstoffe fehlen, 2 = Höchstzahl erreicht, 3 = gesperrt. */
  rank: 0 | 1 | 2 | 3;
  /** Verständlicher Sperrgrund; null = baubar. */
  reason: string | null;
}

export function buildEntry(state: GameState, def: BuildingDef): BuildEntry {
  const count = countType(state, def.id), max = maxCountOf(state, def.id);
  const cost = buildingCost(state, def.id, 1, count);
  const entry = (rank: BuildEntry['rank'], reason: string | null): BuildEntry => ({ def, count, max, cost, rank, reason });
  if (state.age < def.age) return entry(3, `Ab Zeitalter „${AGES[def.age]!.name}“`);
  const unmet = unmetRequirements(state, def.requires)[0];
  if (unmet) return entry(3, `Benötigt: ${requirementText(unmet)}`);
  if (def.region && count > 0) return entry(2, 'Bereits errichtet');
  if (count >= max) {
    const later = def.maxCount?.findIndex((n, age) => age > state.age && n > max) ?? -1;
    return entry(2, later > 0 ? `Alle ${max === 1 ? '' : `${max} `}gebaut, mehr ab „${AGES[later]!.name}“`.replace('Alle gebaut', 'Schon gebaut') : max === 1 ? 'Steht bereits' : `Alle ${max} stehen bereits`);
  }
  if (def.region && state.regions[def.region].status !== 'claimed') return entry(3, `Erschließe zuerst: ${REGION_MAP[def.region].name}`);
  const blocker = buildBlocker(state, def.id);
  return blocker ? entry(1, blocker) : entry(0, null);
}

export const CATEGORY_ORDER: readonly BuildingCategory[] = ['housing', 'production', 'processing', 'economy', 'administration', 'special', 'regional', 'decor'];

/** Kategorien, in denen es jetzt oder im nächsten Zeitalter etwas gibt. */
export const openCategories = (state: GameState): BuildingCategory[] =>
  CATEGORY_ORDER.filter((c) => BUILDINGS.some((d) => d.category === c && d.age <= state.age && (d.age < 1 || state.age >= 1)));

/** Einträge einer Kategorie; ferne Zeitalter bleiben eine Überraschung. */
export function categoryEntries(state: GameState, category: BuildingCategory): { entries: BuildEntry[]; hidden: number } {
  const all = BUILDINGS.filter((d) => d.category === category);
  const near = all.filter((d) => d.age <= state.age + 1);
  const list = near.map((d) => buildEntry(state, d));
  // Neuere Bauten zuerst, Gesperrtes ans Ende.
  list.sort((a, b) => Number(a.rank >= 2) - Number(b.rank >= 2) || a.rank - b.rank || (a.rank === 3 ? a.def.age - b.def.age : 0));
  return { entries: list, hidden: all.length - near.length };
}

export interface Advice { type: BuildingTypeId; reason: string; /** Bestehendes Gebäude ausbauen statt neu bauen. */ upgrade?: number }

/** Beste verfügbare Behausung, die bezahlbar in die Lager passt. */
function bestHome(state: GameState): BuildingTypeId | null {
  const homes = BUILDINGS.filter((d) => d.category === 'housing' && isUnlocked(state, d.id)).reverse();
  return (homes.find((d) => exceedsCapacity(state, buildingCost(state, d.id, 1)).length === 0) ?? homes[0])?.id ?? null;
}

export interface StoragePlan { type: BuildingTypeId; /** Bestehendes Gebäude: ausbauen; fehlt beim Neubau. */ uid?: number; /** Es wird bereits daran gebaut. */ running: boolean }

/** Welcher Bau mehr Platz für eine Ware schafft, bevorzugt einer, der selbst ins Lager passt. */
export function storagePlan(state: GameState, res: ResourceId): StoragePlan | null {
  const { category } = RESOURCE_MAP[res];
  const types: BuildingTypeId[] = res === 'gold' ? ['treasury', 'bank', 'townhall'] : category === 'rare' ? ['treasury', 'warehouse'] : category === 'basic' ? ['warehouse', 'townhall'] : ['warehouse'];
  const options: (StoragePlan & { fits: boolean })[] = [];
  for (const type of types) {
    const own = state.buildings.filter((b) => b.type === type);
    const site = own.find((b) => b.buildLeft > 0);
    if (site) return { type, uid: site.uid, running: true };
    const fits = (cost: Cost) => exceedsCapacity(state, cost).length === 0;
    const best = own.filter((b) => b.level > 0 && b.level < maxLevelOf(state, type)).sort((a, b) => b.level - a.level)[0];
    if (best) options.push({ type, uid: best.uid, running: false, fits: fits(buildingCost(state, type, best.level + 1)) });
    if (isUnlocked(state, type) && own.length < maxCountOf(state, type)) options.push({ type, running: false, fits: fits(buildingCost(state, type, 1, own.length)) });
  }
  const pick = options.find((o) => o.fits) ?? options[0];
  return pick ? { type: pick.type, running: false, ...(pick.uid === undefined ? {} : { uid: pick.uid }) } : null;
}

/** Ab so vielen Bewohnern ohne freie Stelle – und ab diesem Anteil am Volk – ist Arbeit dringender als Wohnraum. */
const IDLE_FROM = 6, IDLE_SHARE = 0.2;

/** Bewohner, für die es auch nach Abschluss aller Baustellen keine Stelle gibt; 0, solange es nur wenige sind. */
export function withoutWork(state: GameState): number {
  const coming = state.buildings.reduce((sum, b) => sum + (b.buildLeft > 0 ? workerSlots(BUILDING_MAP[b.type], b.level + 1) - workerSlots(BUILDING_MAP[b.type], b.level) : 0), 0);
  const { slots, assigned } = derived(state);
  const idle = freeCitizens(state) - Math.max(0, slots - assigned) - coming;
  return idle >= Math.max(IDLE_FROM, state.population.total * IDLE_SHARE) ? idle : 0;
}

/**
 * Betrieb, der freien Bewohnern Arbeit gibt: am liebsten einer, der eine der `needs` herstellt (die dringendste zuerst),
 * sonst der für die Ware mit dem leersten Lager. Betriebe, deren Zutaten jetzt schon knapp werden, helfen nicht.
 */
function workplaceFor(state: GameState, needs: readonly ResourceId[]): { type: BuildingTypeId; res: ResourceId | null } | null {
  const rates = computeRates(state);
  const open = (type: BuildingTypeId) => {
    const def = BUILDING_MAP[type];
    return def.workers !== undefined && !def.region && isUnlocked(state, type) && countType(state, type) < maxCountOf(state, type)
      && exceedsCapacity(state, buildingCost(state, type, 1)).length === 0;
  };
  const fed = (type: BuildingTypeId, res: ResourceId) =>
    RECIPES.some((r) => r.building === type && r.outputs[res] && entries(r.inputs).every(([id]) => rates[id].net > 0));
  const makes = (res: ResourceId) => producersOf(res).find((type) => open(type) && fed(type, res));
  for (const res of needs) {
    const type = makes(res);
    if (type) return { type, res };
  }
  const fill = (res: ResourceId) => state.resources[res] / Math.max(1, capacity(state, res));
  const rest = [...new Set(RECIPES.flatMap((r) => entries(r.outputs).map(([id]) => id)))].sort((a, b) => fill(a) - fill(b)).map(makes).find((type) => type !== undefined);
  return rest ? { type: rest, res: null } : null;
}

/** Bis zu `limit` sinnvolle nächste Bauten: offene Aufgaben, Engpässe, dann das nächste Zeitalter. */
export function advice(state: GameState, limit = 3): Advice[] {
  const out: Advice[] = [];
  const push = (type: BuildingTypeId | null | undefined, reason: string) => {
    if (type && out.length < limit && !out.some((a) => a.type === type) && isUnlocked(state, type) && countType(state, type) < maxCountOf(state, type)) out.push({ type, reason });
  };
  const next = nextAge(state);
  const idle = withoutWork(state);
  /** Kosten, die kein volles Lager deckt: Warten hilft nicht, also zuerst den Lagerraum empfehlen. */
  const makeRoom = (cost: Cost, reason: string) => {
    const res = storageLimit(state, cost);
    const plan = res && storagePlan(state, res);
    if (!plan || plan.running) return;
    if (plan.uid === undefined) return push(plan.type, reason);
    if (out.length < limit && !out.some((a) => a.type === plan.type)) out.push({ type: plan.type, reason: `${reason}: ausbauen`, upgrade: plan.uid });
  };
  const wants = (metric: string, target: number, reason: string) => {
    if (metric === 'age') return next ? makeRoom(next.cost, `Mehr Lagerraum für „${next.name}“`) : undefined;
    const [head, kind, ...rest] = metric.split('.');
    const id = rest.join('.');
    if (head === 'building' && (kind === 'count' || kind === 'level') && id in BUILDING_MAP) {
      const type = id as BuildingTypeId;
      const own = state.buildings.filter((b) => b.type === type);
      if (kind === 'count') { if (own.length < target) push(type, reason); return; }
      if (own.length === 0) return push(type, reason);
      const top = own.reduce((a, b) => (b.level > a.level ? b : a));
      if (top.buildLeft > 0) return;
      makeRoom(buildingCost(state, type, top.level + 1), `Mehr Lagerraum für: ${BUILDING_MAP[type].name}`);
      if (out.length < limit && !out.some((a) => a.type === type)) out.push({ type, reason: `${reason}: auf Stufe ${top.level + 1} ausbauen`, upgrade: top.uid });
      return;
    }
    if (metric === 'pop' || metric === 'popCap' || (metric === 'building.total' && state.population.total >= popCap(state))) {
      if (metric !== 'pop' || popCap(state) < target) push(bestHome(state), reason);
      return;
    }
    if (metric.startsWith('counter.produced.')) {
      const types = producersOf(metric.slice(17) as ResourceId);
      if (!state.buildings.some((b) => types.includes(b.type))) push(types.find((t) => isUnlocked(state, t)), reason);
    }
  };
  for (const { active, def, progress } of activeQuests(state)) {
    def.objectives.forEach((o, i) => {
      if (!progress.objectives[i]?.done) wants(o.metric, active.targets[i] ?? o.target, `Aufgabe „${def.name}“`);
    });
  }
  if (idle > 0) {
    // Gesucht ist zuerst, was den Vorhaben der Aufgaben fehlt, dann, was das nächste Zeitalter kostet.
    const plans = out.map((a) => buildingCost(state, a.type, a.upgrade === undefined ? 1 : (state.buildings.find((b) => b.uid === a.upgrade)?.level ?? 0) + 1));
    const goals = activeQuests(state).flatMap(({ def, progress }) => def.objectives.filter((_, i) => !progress.objectives[i]?.done).map((o) => o.metric));
    const wanted = goals.flatMap((m) => (/^counter\.(produced|gathered)\./.test(m) ? [m.split('.')[2] as ResourceId] : []));
    const lacks = [...plans, next?.cost ?? {}].flatMap((cost) => missing(state, cost).map(([res]) => res));
    const work = workplaceFor(state, [...wanted, ...lacks]);
    const reason = `${de(idle)} Bewohner suchen Arbeit${work?.res ? `. Gefragt: ${RESOURCE_MAP[work.res].name}` : ''}`;
    // Verlangt die Aufgabe ohnehin einen Betrieb, bleibt er vorn. Neuer Wohnraum stünde dagegen nur für noch mehr Arbeitslose.
    const first = out[0];
    const ahead = first && first.upgrade === undefined && BUILDING_MAP[first.type].workers ? 1 : 0;
    if (work && !out.some((a) => a.type === work.type)) out.splice(ahead, 0, { type: work.type, reason });
    out.length = Math.min(out.length, limit);
  }
  const rates = computeRates(state);
  const stock = (res: ResourceId) => state.resources[res] / Math.max(1, capacity(state, res));
  if (rates.water.net < 0 && stock('water') < 0.5) push('well', 'Dein Wasser wird knapp');
  if (rates.food.net < 0 && stock('food') < 0.5) push('farm', 'Die Nahrung wird knapp');
  if (idle === 0 && state.population.total >= popCap(state) * 0.95) push(bestHome(state), 'Der Wohnraum wird eng');
  for (const r of next?.requirements ?? []) if (getMetric(state, r.metric) < r.min) wants(r.metric, r.min, `Für „${next!.name}“`);
  wants('age', state.age + 1, '');
  if (state.age >= HAPPINESS.factorAge.religion && !state.buildings.some((b) => b.type === 'chapel')) push('chapel', 'Dein Volk sehnt sich nach einer Kapelle');
  return out;
}

/** Sammelstelle, nach der die aktuelle Hauptaufgabe gerade verlangt. */
export function questGather(state: GameState): GatherId | null {
  const main = activeQuests(state)[0];
  if (!main || main.def.category !== 'main') return null;
  for (const [i, o] of main.def.objectives.entries()) {
    if (o.metric.startsWith('counter.gathered.') && !main.progress.objectives[i]?.done) return o.metric.slice(17) as GatherId;
  }
  return null;
}

// ───────────────────────────── Bauplatz ─────────────────────────────

/**
 * Vorschlag für einen guten ersten Bauplatz: viel passende Landschaft und ein Weg in der Nähe, aber nicht zu weit
 * vom Bezugspunkt. Ohne Vorlieben bleibt der Bezugspunkt selbst.
 */
export function suggestSpot(state: GameState, type: BuildingTypeId, near: { x: number; y: number } = { x: MAP.center, y: MAP.center }): { x: number; y: number } {
  const def = BUILDING_MAP[type];
  if (def.category === 'decor' || def.region) return near;
  const taken = occupancy(state), roads = roadTiles(state);
  const [w, h] = def.size;
  const reach = Math.ceil(MAP.territory[state.age] ?? 7);
  let best = near, top = -Infinity;
  const ranked: { x: number; y: number; score: number }[] = [];
  for (let y = MAP.center - reach; y < MAP.center + reach; y++) {
    for (let x = MAP.center - reach; x < MAP.center + reach; x++) {
      if (taken.has(y * MAP.size + x) || taken.has((y + h - 1) * MAP.size + x + w - 1)) continue;
      // Nicht hinter ein anderes Gebäude, das den Neubau verdecken würde.
      const hidden = [[w, h], [w - 1, h], [w, h - 1]].some(([dx, dy]) => !roads.has((y + dy!) * MAP.size + x + dx!) && taken.has((y + dy!) * MAP.size + x + dx!));
      const spot = { type, x, y, rot: 0 as Rotation, region: null } as Building;
      const score = adjacencyBonus(state, spot) * 34 + (touchesRoad(spot, roads) ? 1.5 : 0) - (hidden ? 3 : 0) - Math.hypot(x + w / 2 - near.x, y + h / 2 - near.y) * 0.75;
      ranked.push({ x, y, score });
    }
  }
  // Die volle Prüfung ist teuer: erst nach Güte ordnen, dann den ersten gültigen nehmen.
  ranked.sort((a, b) => b.score - a.score);
  for (const { x, y, score } of ranked) {
    if (score <= top) break;
    if (checkPlacement(state, type, x, y, 0).ok) { best = { x, y }; top = score; }
  }
  return best;
}

export interface Line { tiles: { x: number; y: number }[]; dir: { x: number; y: number } }

/** Gerade Wegstrecke vom zuletzt gesetzten Stück bis zur Vorschau; vorhandene Wege werden übersprungen. Null = kein durchgehender Weg. */
export function roadLine(state: GameState, from: { x: number; y: number } | null, to: { x: number; y: number }): Line | null {
  if (!from || (from.x !== to.x && from.y !== to.y)) return null;
  const dir = { x: Math.sign(to.x - from.x), y: Math.sign(to.y - from.y) };
  const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
  if (length < 2) return null;
  const roads = roadTiles(state);
  const tiles: Line['tiles'] = [];
  for (let i = 1; i <= length; i++) {
    const x = from.x + dir.x * i, y = from.y + dir.y * i;
    if (roads.has(y * MAP.size + x)) continue;
    if (!checkPlacement(state, 'road', x, y, 0).ok) return null;
    tiles.push({ x, y });
  }
  return tiles.length > 1 ? { tiles, dir } : null;
}

/** Laufrichtung einer Reihe: letzter Schritt, sofern er zu einer Nachbarkachel führte, sonst wie bisher. */
export function nextDirection(from: { x: number; y: number } | null, to: { x: number; y: number }, last: { x: number; y: number }): { x: number; y: number } {
  if (!from) return last;
  const dx = to.x - from.x, dy = to.y - from.y;
  if ((dx === 0) === (dy === 0)) return last;
  return { x: Math.sign(dx), y: Math.sign(dy) };
}

// ───────────────────────────── Zugehörige Bereiche ─────────────────────────────

export interface Area { target: GotoTarget | 'happiness' | 'region'; label: string; icon: string }

/** Spielbereiche, die zu einem Gebäude gehören. */
export function areasOf(b: Pick<Building, 'type' | 'region'>): Area[] {
  const def = BUILDING_MAP[b.type];
  if (def.region) return [{ target: 'region', label: REGION_MAP[def.region].name, icon: 'nav:map' }];
  const AREAS: Partial<Record<BuildingTypeId, Area[]>> = {
    townhall: [{ target: 'age', label: 'Zeitalter', icon: 'ui:crown' }, { target: 'economy', label: 'Steuern', icon: 'happy:taxes' }],
    market: [{ target: 'market', label: 'Zum Markt', icon: 'ui:trade' }],
    tradehouse: [{ target: 'market', label: 'Handel', icon: 'ui:route' }],
    guild: [{ target: 'market', label: 'Handel', icon: 'ui:route' }],
    bank: [{ target: 'economy', label: 'Staatskasse', icon: 'ui:coins' }],
    treasury: [{ target: 'economy', label: 'Staatskasse', icon: 'ui:coins' }],
    library: [{ target: 'research', label: 'Forschung', icon: 'nav:research' }],
    academy: [{ target: 'research', label: 'Forschung', icon: 'nav:research' }],
    university: [{ target: 'research', label: 'Forschung', icon: 'nav:research' }],
    observatory: [{ target: 'research', label: 'Forschung', icon: 'nav:research' }],
    barracks: [{ target: 'military', label: 'Truppen', icon: 'ui:sword' }],
    watchtower: [{ target: 'military', label: 'Verteidigung', icon: 'ui:shield' }],
    embassy: [{ target: 'diplomacy', label: 'Diplomatie', icon: 'ui:treaty' }],
    castle: [{ target: 'prestige', label: 'Dynastie', icon: 'ui:legacy' }, { target: 'age', label: 'Zeitalter', icon: 'ui:crown' }],
    wonder: [{ target: 'wonders', label: 'Weltwunder', icon: 'ui:star' }],
  };
  const own = AREAS[b.type];
  if (own) return own;
  if (def.service) return [{ target: 'happiness', label: 'Zufriedenheit', icon: 'ui:happiness' }];
  if (def.category === 'housing') return [{ target: 'population', label: 'Volk', icon: 'nav:population' }];
  return [];
}
