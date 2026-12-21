import type { GameState, QuestState } from '../types';
export const initialQuests = (): QuestState => ({ active: [], done: [], dailyKey: '', weeklyKey: '', daily: [], weekly: [], achievements: {} });
export function tickQuests(_state: GameState, _dt: number): void {}
