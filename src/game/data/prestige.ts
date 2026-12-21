import type { HeritageDef, PerkDef } from '../types';
export const PERKS: readonly PerkDef[] = [];
export const PERK_MAP: Record<string, PerkDef | undefined> = Object.fromEntries(PERKS.map((t) => [t.id, t]));
export const HERITAGES: readonly HeritageDef[] = [];
export const HERITAGE_MAP: Record<string, HeritageDef | undefined> = Object.fromEntries(HERITAGES.map((t) => [t.id, t]));
