import { TIME } from '../data/balance';
import type { GameState } from '../types';
import { tickConstruction } from '../systems/buildings';
import { tickDiplomacy } from '../systems/diplomacy';
import { tickEconomy } from '../systems/economy';
import { tickEvents } from '../systems/events';
import { tickGathering } from '../systems/gathering';
import { tickMilitary } from '../systems/military';
import { tickPopulation } from '../systems/population';
import { tickProduction } from '../systems/production';
import { tickQuests } from '../systems/quests';
import { tickRegions } from '../systems/regions';
import { tickResearch } from '../systems/research';
import { tickTrade } from '../systems/trade';
import { tickWonders } from '../systems/wonders';
import { mod } from './derived';
import { tickEffects } from './effects';

/** Ein Simulationsschritt. Aktives Spiel und Offline-Fortschritt durchlaufen exakt denselben Code. */
export function tick(state: GameState): void {
  const dt = TIME.step;
  state.time += dt;
  tickEffects(state);
  tickConstruction(state, dt);
  tickResearch(state, dt);
  tickProduction(state, dt);
  tickPopulation(state, dt);
  tickEconomy(state, dt);
  tickTrade(state, dt);
  tickRegions(state, dt);
  tickDiplomacy(state, dt);
  tickMilitary(state, dt);
  tickWonders(state, dt);
  tickEvents(state, dt);
  tickGathering(state, dt);
  tickQuests(state, dt);
}

/** Simuliert ganze Schritte synchron. */
export function simulate(state: GameState, seconds: number): void {
  const steps = Math.floor(seconds / TIME.step);
  for (let i = 0; i < steps; i++) tick(state);
}

export const offlineCapSeconds = (state: GameState): number => (TIME.offlineCapHours + mod(state, 'offline.cap')) * 3600;
