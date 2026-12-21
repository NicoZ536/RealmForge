import type { GameState, TradeState } from '../types';
export const initialTrade = (): TradeState => ({ market: {}, offers: [], contracts: [], routes: [], nextOfferIn: 300, nextContractIn: 120, historyIn: 60 });
export function tickTrade(_state: GameState, _dt: number): void {}
