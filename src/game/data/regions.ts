import type { RegionDef, RegionId } from '../types';
export const REGIONS: readonly RegionDef[] = [];
export const REGION_MAP = Object.fromEntries(REGIONS.map((t) => [t.id, t])) as Record<RegionId, RegionDef>;
export const REGION_IDS: readonly RegionId[] = ['green_valley', 'dark_forest', 'mountains', 'fertile_plains', 'coast', 'desert', 'ruins', 'northlands', 'magic_highlands'];
