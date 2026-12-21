import type { TalentDef } from '../types';
export const TALENTS: readonly TalentDef[] = [];
export const TALENT_MAP: Record<string, TalentDef | undefined> = Object.fromEntries(TALENTS.map((t) => [t.id, t]));
