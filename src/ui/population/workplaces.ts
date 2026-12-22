/** Arbeitsplätze: Lesemodell, Gruppen und Sammelzuteilung für den Reiter „Arbeiter“. */
import { BUILDING_CATEGORY_NAMES, BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSIONS } from '../../game/data/professions';
import { REGION_MAP } from '../../game/data/regions';
import { derived, mod } from '../../game/engine/derived';
import type { Rates } from '../../game/engine/rates';
import { scaled, slotsOf, staffing } from '../../game/engine/staffing';
import { activeRecipe } from '../../game/systems/production';
import { freeCitizens, setWorkers } from '../../game/systems/population';
import type { ActionResult, Building, BuildingCategory, BuildingStatus, BuildingTypeId, GameState, Priority, ProfessionId, ResourceId } from '../../game/types';
import { rate, short } from '../../utils/format';
import { effectText } from '../effects';

export interface Workplace {
  uid: number;
  type: BuildingTypeId;
  name: string;
  level: number;
  profession: ProfessionId;
  category: BuildingCategory;
  region: string | null;
  workers: number;
  slots: number;
  /** Unbesetzte Stellen; 0, solange der Betrieb pausiert. */
  open: number;
  paused: boolean;
  priority: Priority;
  status: BuildingStatus;
}

export function workplaces(state: GameState): Workplace[] {
  return state.buildings.flatMap((b) => {
    const def = BUILDING_MAP[b.type];
    const slots = slotsOf(b);
    if (!def.workers || slots <= 0) return [];
    return [{
      uid: b.uid, type: b.type, name: def.name, level: b.level, profession: def.workers.profession, category: def.category, region: b.region ? REGION_MAP[b.region].name : null,
      workers: b.workers, slots, open: b.paused ? 0 : Math.max(0, slots - b.workers), paused: b.paused, priority: b.priority, status: b.status,
    }];
  });
}

export type Grouping = 'open' | 'profession' | 'category';
export interface Group { id: string; name: string; icon: string; places: Workplace[]; workers: number; slots: number; open: number }

const CATEGORY_ICONS: Partial<Record<BuildingCategory, string>> = {
  production: 'building:farm', processing: 'building:sawmill', economy: 'building:market', administration: 'building:townhall', special: 'building:university', regional: 'nav:map',
};

/** Dringendstes zuerst: hohe Priorität, dann leere Betriebe, dann viele offene Stellen. */
export const byNeed = (a: Workplace, b: Workplace): number =>
  Number(b.open > 0) - Number(a.open > 0) || (a.open > 0 ? b.priority - a.priority || Number(a.workers > 0) - Number(b.workers > 0) || b.open - a.open : 0)
  || a.name.localeCompare(b.name, 'de') || b.level - a.level || a.uid - b.uid;

export function groups(list: readonly Workplace[], by: 'profession' | 'category'): Group[] {
  const heads: { id: string; name: string; icon: string }[] = by === 'profession'
    ? PROFESSIONS.map((p) => ({ id: p.id, name: p.plural, icon: `prof:${p.id}` }))
    : (Object.keys(CATEGORY_ICONS) as BuildingCategory[]).map((id) => ({ id, name: BUILDING_CATEGORY_NAMES[id], icon: CATEGORY_ICONS[id]! }));
  return heads.flatMap((head) => {
    const places = list.filter((p) => p[by] === head.id);
    if (places.length === 0) return [];
    const sum = (pick: (p: Workplace) => number) => places.reduce((s, p) => s + pick(p), 0);
    return [{ ...head, places, workers: sum((p) => p.workers), slots: sum((p) => p.slots), open: sum((p) => p.open) }];
  });
}

/** Behält die zuletzt gezeigte Reihenfolge bei; Neues kommt ans Ende, Verschwundenes fällt heraus. */
export function keepOrder<T extends { uid: number }>(list: readonly T[], order: readonly number[]): T[] {
  const rank = new Map(order.map((uid, i) => [uid, i]));
  return [...list].sort((a, b) => (rank.get(a.uid) ?? Infinity) - (rank.get(b.uid) ?? Infinity) || a.uid - b.uid);
}

export interface Yield { icon: string; text: string; verdict: 'good' | 'bad' | 'off' }

/** Was der Betrieb gerade leistet, in einer kurzen Angabe. */
export function yieldOf(state: GameState, uid: number, outputs: ReadonlyMap<number, { res: ResourceId; perMinute: number }>): Yield | null {
  const b = derived(state).byUid.get(uid);
  if (!b) return null;
  if (b.paused) return { icon: 'ui:pause', text: 'Pausiert', verdict: 'off' };
  const def = BUILDING_MAP[b.type];
  if (b.workers === 0) return { icon: 'ui:warning', text: 'Steht still', verdict: 'bad' };
  if (b.status === 'noInput') return { icon: 'ui:warning', text: 'Rohstoffe fehlen', verdict: 'bad' };
  if (b.status === 'storageFull') return { icon: 'ui:storage', text: 'Lager voll', verdict: 'bad' };
  const out = outputs.get(uid);
  if (out) return { icon: `res:${out.res}`, text: `${rate(out.perMinute)}/min`, verdict: 'good' };
  return serviceYield(state, b) ?? (def.recipes && !activeRecipe(b) ? { icon: 'ui:info', text: 'Kein Auftrag', verdict: 'bad' } : null);
}

function serviceYield(state: GameState, b: Building): Yield | null {
  const def = BUILDING_MAP[b.type], staff = staffing(b);
  if (def.service) return { icon: `happy:${def.service.factor}`, text: `Für ${short(scaled(def.service.coverage, b.level) * staff)} Bewohner`, verdict: 'good' };
  if (def.security) return { icon: 'ui:security', text: `+${short(scaled(def.security, b.level) * staff)} Sicherheit`, verdict: 'good' };
  if (def.researchSpeed) return { icon: 'nav:research', text: `+${Math.round(scaled(def.researchSpeed, b.level) * staff * 100)} % Forschung`, verdict: 'good' };
  if (def.goldIncome) return { icon: 'res:gold', text: `${rate(scaled(def.goldIncome, b.level) * staff * (1 + mod(state, 'prod.res.gold')))}/min`, verdict: 'good' };
  const effect = def.effectsPerLevel?.[0];
  return effect ? { icon: 'ui:sparkle', text: effectText(effect, b.level * staff), verdict: 'good' } : null;
}

/** Wichtigster Ertrag je Betrieb aus den laufenden Raten. */
export function mainOutputs(rates: Rates): Map<number, { res: ResourceId; perMinute: number }> {
  const out = new Map<number, { res: ResourceId; perMinute: number }>();
  for (const res of Object.keys(rates) as ResourceId[]) {
    for (const part of rates[res].sources) {
      if (part.uid !== null && part.perMinute > (out.get(part.uid)?.perMinute ?? 0)) out.set(part.uid, { res, perMinute: part.perMinute });
    }
  }
  return out;
}

/** Besetzt die offenen Stellen einer Gruppe reihum mit freien Bewohnern. */
export function staffAll(state: GameState, uids: readonly number[]): ActionResult<number> {
  if (freeCitizens(state) === 0) return { ok: false, error: 'Keine freien Bewohner' };
  let placed = 0;
  for (let more = true; more && freeCitizens(state) > 0;) {
    more = false;
    for (const uid of uids) {
      const b = derived(state).byUid.get(uid);
      if (!b || b.paused || b.workers >= slotsOf(b) || freeCitizens(state) === 0) continue;
      if (setWorkers(state, uid, b.workers + 1).ok) { placed++; more = true; }
    }
  }
  return placed > 0 ? { ok: true, value: placed } : { ok: false, error: 'Alle Stellen sind besetzt' };
}

/** Zieht alle Arbeiter einer Gruppe ab. */
export function dismissAll(state: GameState, uids: readonly number[]): ActionResult<number> {
  const before = freeCitizens(state);
  for (const uid of uids) setWorkers(state, uid, 0);
  return { ok: true, value: freeCitizens(state) - before };
}
