import type { Cost, Effect, WonderDef, WonderId } from '../types';
export const WONDERS: readonly WonderDef[] = [];
export const WONDER_MAP = Object.fromEntries(WONDERS.map((t) => [t.id, t])) as Record<WonderId, WonderDef>;
export const WONDER_IDS: readonly WonderId[] = ['lighthouse', 'sky_cathedral', 'world_tree'];
/** Endloses Ruhmesprojekt des Goldenen Zeitalters. */
export const GLORY: { cost: Cost; growth: number; effectsPerLevel: Effect[] } = { cost: { gold: 5_000_000 }, growth: 1.35, effectsPerLevel: [{ mod: 'prod.all', add: 0.02 }] };
