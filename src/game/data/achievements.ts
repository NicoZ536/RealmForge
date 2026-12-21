import type { AchievementDef } from '../types';
export const ACHIEVEMENTS: readonly AchievementDef[] = [];
export const ACHIEVEMENT_MAP: Record<string, AchievementDef | undefined> = Object.fromEntries(ACHIEVEMENTS.map((t) => [t.id, t]));
