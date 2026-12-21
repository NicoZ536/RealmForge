import type { EventState, GameState } from '../types';
export const initialEvents = (): EventState => ({ pending: [], nextIn: 240, recent: [] });
export function tickEvents(_state: GameState, _dt: number): void {}
