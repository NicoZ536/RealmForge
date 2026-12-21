import type { GameState, MilitaryState } from '../types';
export const initialMilitary = (): MilitaryState => ({
  troops: { militia: 0, spearman: 0, archer: 0, knight: 0, battlemage: 0 }, training: [], equipment: 0, expedition: null,
  expeditionsDone: {}, reports: [], nextRaidIn: 3600,
});
/** Alle Einwohner in Uniform: stehende Truppen, Rekruten in Ausbildung und Truppen auf Expedition. */
export const troopCount = (state: GameState): number => Object.values(state.military.troops).reduce((s, n) => s + n, 0);
export const armyPower = (_state: GameState): number => 0;
export const troopSupplyPerMinute = (_state: GameState): number => 0;
export const militaryUpkeepPerMinute = (_state: GameState): number => 0;
export function tickMilitary(_state: GameState, _dt: number): void {}
