import type { TechDef } from '../types';
export const TECHS: readonly TechDef[] = [];
export const TECH_MAP: Record<string, TechDef | undefined> = Object.fromEntries(TECHS.map((t) => [t.id, t]));
