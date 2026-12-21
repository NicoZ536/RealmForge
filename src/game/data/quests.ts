import type { QuestDef } from '../types';
export const QUESTS: readonly QuestDef[] = [];
export const QUEST_MAP: Record<string, QuestDef | undefined> = Object.fromEntries(QUESTS.map((t) => [t.id, t]));
