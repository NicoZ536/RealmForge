/** Konkrete Hebel je Zufriedenheitsfaktor: was sich jetzt tun lässt und was es bringt. */
import { ECONOMY, HAPPINESS } from '../../game/data/balance';
import { BUILDINGS, BUILDING_MAP } from '../../game/data/buildings';
import { derived, mod } from '../../game/engine/derived';
import { requirementText, unmetRequirements } from '../../game/engine/metrics';
import { computeRates } from '../../game/engine/rates';
import { scaled, slotsOf, staffing } from '../../game/engine/staffing';
import { countType, isUnlocked, maxCountOf, upgradeBlocker } from '../../game/systems/buildings';
import { taxIncome } from '../../game/systems/economy';
import { diet, freeCitizens } from '../../game/systems/population';
import type { Building, BuildingCategory, BuildingDef, BuildingTypeId, GameState, HappinessFactorId, ResourceId, TaxLevel } from '../../game/types';
import { rate } from '../../utils/format';
import { ageName, type Factor } from './insight';

export type LeverAction =
  | { kind: 'building'; uid: number }
  | { kind: 'build'; category: BuildingCategory }
  | { kind: 'resource'; res: ResourceId }
  | { kind: 'workers' }
  | { kind: 'professions' }
  | { kind: 'economy' }
  | { kind: 'tax'; level: TaxLevel };

export interface Lever {
  id: string;
  icon: string;
  text: string;
  /** Zusatz, z. B. ein Nachteil oder die Begründung, warum es noch nicht geht. */
  detail?: string;
  /** Zugewinn an Zufriedenheit, sofern berechenbar. */
  gain?: number;
  /** null = nur Auskunft über eine noch fehlende Bedingung. */
  action: LeverAction | null;
}

const ICONS = (type: BuildingTypeId) => `building:${type}`;
const n = (v: number) => Math.round(v).toLocaleString('de-DE');

/** Hebel über Gebäude: besetzen, wieder öffnen, ausbauen, bauen, freischalten. `worth` bewertet zusätzliche Wirkung. */
function buildingLevers(state: GameState, defs: readonly BuildingDef[], power: (def: BuildingDef, level: number) => number, worth: (added: number) => number, unit: (added: number) => string): Lever[] {
  const out: Lever[] = [];
  const own = state.buildings.filter((b) => b.level > 0 && defs.some((d) => d.id === b.type));
  const best = (list: Building[], value: (b: Building) => number) => list.reduce<Building | null>((top, b) => (value(b) > 0 && (!top || value(b) > value(top)) ? b : top), null);

  const missing = (b: Building) => power(BUILDING_MAP[b.type], b.level) * (1 - (b.paused ? 0 : staffing(b)));
  const paused = best(own.filter((b) => b.paused), missing);
  if (paused) out.push({ id: 'resume', icon: ICONS(paused.type), text: `${BUILDING_MAP[paused.type].name} wieder öffnen`, detail: 'Pausiert, wirkt derzeit nicht', gain: worth(missing(paused)), action: { kind: 'building', uid: paused.uid } });
  const lacking = own.filter((b) => !b.paused && slotsOf(b) > b.workers);
  const understaffed = best(lacking, missing);
  if (understaffed) {
    const open = lacking.reduce((s, b) => s + slotsOf(b) - b.workers, 0);
    const free = freeCitizens(state);
    out.push({
      id: 'staff', icon: ICONS(understaffed.type), text: `${BUILDING_MAP[understaffed.type].name} voll besetzen`,
      detail: `${open === 1 ? '1 Stelle' : `${n(open)} Stellen`} unbesetzt, ${free > 0 ? `${n(free)} Bürger frei` : 'aber niemand ist frei'}`,
      gain: worth(lacking.reduce((s, b) => s + missing(b), 0)), action: { kind: 'workers' },
    });
  }
  const growthOf = (b: Building) => power(BUILDING_MAP[b.type], b.level + 1) - power(BUILDING_MAP[b.type], b.level);
  const ready = own.filter((b) => upgradeBlocker(state, b) === null);
  const upgrade = best(ready, growthOf);
  if (upgrade) {
    const added = growthOf(upgrade);
    out.push({ id: 'upgrade', icon: ICONS(upgrade.type), text: `${BUILDING_MAP[upgrade.type].name} auf Stufe ${upgrade.level + 1} ausbauen`, detail: unit(added), gain: worth(added), action: { kind: 'building', uid: upgrade.uid } });
  }
  const fresh = defs.filter((d) => isUnlocked(state, d.id) && countType(state, d.id) < maxCountOf(state, d.id)).reduce<BuildingDef | null>((top, d) => (!top || power(d, 1) > power(top, 1) ? d : top), null);
  if (fresh) out.push({ id: 'build', icon: ICONS(fresh.id), text: `${fresh.name} bauen`, detail: unit(power(fresh, 1)), gain: worth(power(fresh, 1)), action: { kind: 'build', category: fresh.category } });
  const locked = defs.find((d) => !isUnlocked(state, d.id) && !d.region);
  if (locked && !fresh) {
    const unmet = unmetRequirements(state, locked.requires)[0];
    out.push({ id: 'locked', icon: ICONS(locked.id), text: locked.name, detail: `Freischalten: ${state.age < locked.age ? ageName(locked.age) : unmet ? requirementText(unmet) : ''}`, action: null });
  }
  return out;
}

const SERVICES = (id: HappinessFactorId) => BUILDINGS.filter((b) => b.service?.factor === id);
const GUARDS = BUILDINGS.filter((b) => b.security);
const HOMES = BUILDINGS.filter((b) => b.housing && b.category === 'housing');

/** Versorgungsgrad eines Dienstes: gedeckter und benötigter Wert. */
export function coverage(state: GameState, id: HappinessFactorId): { have: number; need: number } | null {
  const pop = state.population.total;
  if (id === 'security') return { have: derived(state).security, need: pop * HAPPINESS.securityPerPop };
  if (id === 'religion' || id === 'entertainment' || id === 'health') return { have: derived(state).coverage[id] ?? 0, need: pop };
  return null;
}

export function leversFor(state: GameState, factor: Factor): Lever[] {
  const { id } = factor;
  const left = Math.max(0, factor.max - factor.value);
  const pop = Math.max(1, state.population.total);
  const span = HAPPINESS.range[id].max - HAPPINESS.range[id].min;
  /** Dienste steigen linear mit der Abdeckung bis zum Höchstwert. */
  const linear = (need: number) => (added: number) => Math.min(left, (added / need) * span);

  switch (id) {
    case 'religion': case 'entertainment': case 'health':
      if (left < 0.05) return [];
      return buildingLevers(state, SERVICES(id), (d, level) => scaled(d.service?.coverage, level), linear(pop), (v) => `Für ${n(v)} weitere Bürger, wenn voll besetzt`);
    case 'security':
      if (left < 0.05) return [];
      return buildingLevers(state, GUARDS, (d, level) => scaled(d.security, level), linear(pop * HAPPINESS.securityPerPop), (v) => `+${n(v)} Sicherheit, wenn voll besetzt`);
    case 'housing': {
      if (left < 0.05) return [];
      const { popCap } = derived(state);
      const worth = (added: number) => {
        const crowd = pop / (popCap + added), { max, min } = HAPPINESS.range.housing;
        return (crowd <= 0.9 ? max : crowd <= 1 ? max * (1 - (crowd - 0.9) * 10) : min) - (factor.value - (factor.max - max));
      };
      return buildingLevers(state, HOMES, (d, level) => scaled(d.housing, level) * (1 + mod(state, 'pop.cap')), worth, (v) => `Wohnraum für ${n(v)} weitere Bürger`);
    }
    case 'taxes':
      if (state.economy.tax === 0) return [];
      return [taxLever(state, (state.economy.tax - 1) as TaxLevel)];
    case 'food': return foodLevers(state, left);
    case 'work': return workLevers(state, left);
  }
}

export function taxLever(state: GameState, level: TaxLevel): Lever {
  const gold = taxIncome(state, level) - taxIncome(state);
  return {
    id: `tax${level}`, icon: 'res:gold', text: `Steuersatz auf „${ECONOMY.taxNames[level]}“ setzen`, detail: `${rate(gold)} Gold pro Minute`,
    gain: HAPPINESS.tax[level] - HAPPINESS.tax[state.economy.tax], action: { kind: 'tax', level },
  };
}

function foodLevers(state: GameState, left: number): Lever[] {
  const out: Lever[] = [];
  const { foodSupply, waterSupply } = state.population;
  const rates = computeRates(state);
  for (const [res, supply, types, name] of [['food', foodSupply, ['farm', 'fisher', 'hunter'], 'Nahrung'], ['water', waterSupply, ['well'], 'Wasser']] as const) {
    const falling = rates[res].net < -0.05;
    if (supply >= 0.98 && !falling) continue;
    const idle = state.buildings.filter((b) => b.level > 0 && !b.paused && (types as readonly string[]).includes(b.type) && slotsOf(b) > b.workers);
    const detail = supply < 0.98 ? `${name} deckt nur ${Math.floor(supply * 100)} % des Bedarfs` : `${name}: ${rate(rates[res].net)} pro Minute`;
    if (idle.length > 0) out.push({ id: `${res}Staff`, icon: ICONS(idle[0]!.type), text: `Mehr Hände für ${name}`, detail, action: { kind: 'workers' } });
    const def = BUILDING_MAP[types[0]];
    if (countType(state, def.id) < maxCountOf(state, def.id)) out.push({ id: `${res}Build`, icon: ICONS(def.id), text: `${def.name} bauen oder ausbauen`, detail, action: { kind: 'build', category: def.category } });
    else out.push({ id: `${res}Rate`, icon: `res:${res}`, text: `Quellen für ${name} prüfen`, detail, action: { kind: 'resource', res } });
  }
  if (out.length > 0) return out;
  const plan = diet(state);
  const half = (HAPPINESS.range.food.max - 4) / 2;
  for (const [res, name, maker] of [['bread', 'Brot', 'bakery'], ['meat', 'Fleisch', 'livestock']] as const) {
    if (plan[res]) continue;
    const def = BUILDING_MAP[maker];
    const gain = Math.min(left, half);
    if (!isUnlocked(state, maker)) {
      const unmet = unmetRequirements(state, def.requires)[0];
      out.push({ id: res, icon: `res:${res}`, text: `${name} auf den Tisch bringen`, detail: `Braucht ${def.name}: ${state.age < def.age ? ageName(def.age) : unmet ? requirementText(unmet) : ''}`, gain, action: null });
    } else if (countType(state, maker) === 0) out.push({ id: res, icon: ICONS(maker), text: `${def.name} bauen`, detail: `${name} macht das Essen abwechslungsreich`, gain, action: { kind: 'build', category: def.category } });
    else out.push({ id: res, icon: `res:${res}`, text: `Mehr ${name} herstellen`, detail: 'Wird gegessen, sobald das Lager zu mehr als 10 % gefüllt ist', gain, action: { kind: 'resource', res } });
  }
  return out;
}

function workLevers(state: GameState, left: number): Lever[] {
  if (left < 0.05) return [];
  const out: Lever[] = [];
  const { unpaid } = state.economy;
  if (unpaid > 0.05) out.push({ id: 'wages', icon: 'res:gold', text: 'Löhne wieder voll zahlen', detail: `${Math.round(unpaid * 100)} % der Löhne stehen aus`, gain: Math.min(left, unpaid * 12), action: { kind: 'economy' } });
  const pop = state.population.total;
  const free = freeCitizens(state);
  if (pop > 15 && free / pop > 0.35) {
    const target = Math.ceil(free - pop * 0.35);
    out.push({
      id: 'idle', icon: 'ui:population', text: `${n(target)} Bürgern Arbeit geben`, detail: 'Mehr als ein Drittel des Volkes ist ohne Beschäftigung', gain: Math.min(left, 3),
      action: derived(state).slots > derived(state).assigned ? { kind: 'workers' } : { kind: 'build', category: 'production' },
    });
  }
  if (state.age >= 2) out.push({ id: 'training', icon: 'ui:upgrade', text: 'Berufe ausbilden', detail: 'Jede Stufe hebt die Arbeit ein wenig', action: { kind: 'professions' } });
  else out.push({ id: 'training', icon: 'ui:upgrade', text: 'Berufe ausbilden', detail: `Freischalten: ${ageName(2)}`, action: null });
  return out;
}

/** Die lohnendsten Schritte über alle Faktoren: je Faktor der beste, größter Zugewinn zuerst. */
export function topLevers(state: GameState, factors: readonly Factor[], count: number): (Lever & { factor: HappinessFactorId })[] {
  return factors
    .flatMap((f) => {
      const usable = leversFor(state, f).filter((l) => l.action && (l.gain === undefined || l.gain >= 0.05));
      const urgent = f.value < 0;
      const top = usable.sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0))[0];
      return top ? [{ ...top, factor: f.id, // Steuern senken kostet laufend Gold: Es steht hinter gleich starken Maßnahmen.
        rank: (top.gain ?? (urgent ? -f.value : 0.1)) * (f.id === 'taxes' ? 0.5 : 1) + (urgent ? 5 : 0) }] : [];
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, count)
    .map(({ rank: _rank, ...lever }) => lever);
}
