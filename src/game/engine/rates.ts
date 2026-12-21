import { BUILDING_MAP } from '../data/buildings';
import { RESOURCE_IDS } from '../data/resources';
import type { GameState, ResourceId } from '../types';
import { activeRecipe, batchInputs, batchOutputs, buildingSpeed } from '../systems/production';
import { goldFlow } from '../systems/economy';
import { troopSupplyPerMinute } from '../systems/military';
import { diet } from '../systems/population';
import { derived } from './derived';
import { entries } from './resources';

export interface RatePart {
  /** Gebäude-uid oder null für reichsweite Posten. */
  uid: number | null;
  label: string;
  perMinute: number;
}
export interface ResourceRate {
  produced: number;
  consumed: number;
  net: number;
  sources: RatePart[];
  sinks: RatePart[];
}
export type Rates = Record<ResourceId, ResourceRate>;

const cache = new WeakMap<GameState, { time: number; token: unknown; rates: Rates }>();

/**
 * Aktuelle Flüsse pro Minute. Blockierte Gebäude zählen mit 0, solange sie stillstehen.
 * Das Ergebnis wird je Simulationsschritt und Ableitungsstand zwischengespeichert.
 */
export function computeRates(state: GameState): Rates {
  const token = derived(state);
  const hit = cache.get(state);
  if (hit && hit.time === state.time && hit.token === token) return hit.rates;

  const rates = {} as Rates;
  for (const id of RESOURCE_IDS) rates[id] = { produced: 0, consumed: 0, net: 0, sources: [], sinks: [] };
  const add = (res: ResourceId, amount: number, label: string, uid: number | null) => {
    if (Math.abs(amount) < 1e-9) return;
    const rate = rates[res];
    if (amount > 0) {
      rate.produced += amount;
      rate.sources.push({ uid, label, perMinute: amount });
    } else {
      rate.consumed -= amount;
      rate.sinks.push({ uid, label, perMinute: -amount });
    }
  };

  for (const b of token.order) {
    const recipe = activeRecipe(b);
    if (!recipe || b.status === 'noInput' || b.status === 'storageFull' || b.status === 'paused') continue;
    const perMinute = (60 / recipe.duration) * buildingSpeed(state, b);
    if (perMinute <= 0) continue;
    const name = BUILDING_MAP[b.type].name;
    for (const [res, amount] of entries(batchOutputs(state, b, recipe))) add(res, amount * perMinute, name, b.uid);
    for (const [res, amount] of entries(batchInputs(state, b, recipe))) add(res, -amount * perMinute, name, b.uid);
  }
  for (const [res, perMinute] of entries(diet(state))) add(res, -perMinute, 'Bevölkerung', null);
  for (const part of goldFlow(state).parts) add('gold', part.perMinute, part.label, null);
  add('food', -troopSupplyPerMinute(state), 'Truppen', null);

  for (const id of RESOURCE_IDS) rates[id].net = rates[id].produced - rates[id].consumed;
  cache.set(state, { time: state.time, token, rates });
  return rates;
}
