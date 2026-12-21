import type { ExpeditionDef, TroopDef, TroopId } from '../types';
export const TROOPS: readonly TroopDef[] = [];
export const TROOP_MAP = Object.fromEntries(TROOPS.map((t) => [t.id, t])) as Record<TroopId, TroopDef>;
export const TROOP_IDS: readonly TroopId[] = ['militia', 'spearman', 'archer', 'knight', 'battlemage'];
export const EXPEDITIONS: readonly ExpeditionDef[] = [];
export const EXPEDITION_MAP: Record<string, ExpeditionDef | undefined> = Object.fromEntries(EXPEDITIONS.map((t) => [t.id, t]));
