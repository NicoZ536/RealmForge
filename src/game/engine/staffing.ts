import { BUILDING_MAP } from '../data/buildings';
import type { Building, BuildingDef, LevelScaled } from '../types';

export function scaled(value: LevelScaled | undefined, level: number): number {
  if (!value || level <= 0) return 0;
  return value.base * (value.growth ?? 1) ** (level - 1) + (value.perLevel ?? 0) * (level - 1);
}

/** Arbeitsplätze eines Gebäudes auf seiner fertigen Stufe. */
export function workerSlots(def: BuildingDef, level: number): number {
  return def.workers ? Math.floor(scaled(def.workers, level)) : 0;
}

export const slotsOf = (b: Building): number => workerSlots(BUILDING_MAP[b.type], b.level);

/** Besetzungsgrad 0..1; Gebäude ohne Arbeitsplätze gelten als voll besetzt. */
export function staffing(b: Building): number {
  const slots = slotsOf(b);
  if (slots <= 0) return b.level > 0 ? 1 : 0;
  return Math.min(1, b.workers / slots);
}
