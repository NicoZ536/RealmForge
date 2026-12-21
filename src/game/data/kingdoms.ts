import type { KingdomDef, KingdomId } from '../types';
export const KINGDOMS: readonly KingdomDef[] = [];
export const KINGDOM_MAP = Object.fromEntries(KINGDOMS.map((t) => [t.id, t])) as Record<KingdomId, KingdomDef>;
export const KINGDOM_IDS: readonly KingdomId[] = ['aldermark', 'veyra', 'thornwall', 'sunhold', 'frostgard'];
