import { GATHER } from '../data/balance';
import { GATHER_MAP } from '../data/gathering';
import type { ActionResult, Cost, GameState, GatherId } from '../types';
import { mod } from '../engine/derived';
import { computeRates } from '../engine/rates';
import { canAfford, count, freeSpace, gain, missingText, scaleCost, spend } from '../engine/resources';
import { randomFrom } from '../engine/rng';
import { emit } from '../engine/signals';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const isRushing = (state: GameState): boolean => state.gather.rushUntil > state.time;

/** Mittlerer Ertrag eines normalen Tippens. Bruchteile sammeln sich in `gather.rest` an, so zählt auch der kleinste Bonus. */
export function gatherPower(state: GameState, id: GatherId, tool = state.gather.tools[id]): number {
  const def = GATHER_MAP[id];
  const own = def.base * (1 + tool) * GATHER.toolGrowth ** tool;
  const share = (computeRates(state)[def.resource].produced / 60) * GATHER.productionSeconds;
  const bonus = 1 + mod(state, 'gather.all') + mod(state, `gather.${id}`);
  return Math.max(1, (own + share) * bonus * (isRushing(state) ? GATHER.rushMultiplier : 1));
}

export const critChance = (state: GameState): number => Math.min(0.6, GATHER.critChance + mod(state, 'gather.crit'));
export const critPower = (state: GameState): number => GATHER.critPower * (1 + mod(state, 'gather.critPower'));

export function gather(state: GameState, id: GatherId): ActionResult<{ amount: number; crit: boolean }> {
  const def = GATHER_MAP[id];
  if (state.age < def.age) return fail('Noch nicht verfügbar');
  if (freeSpace(state, def.resource) <= 0) return fail('Das Lager ist voll');
  const crit = randomFrom(state) < critChance(state);
  // Gutgeschrieben werden ganze Einheiten; der Rest zählt beim nächsten Handgriff mit.
  const total = gatherPower(state, id) * (crit ? critPower(state) : 1) + (state.gather.rest[id] ?? 0);
  const whole = Math.floor(total + 1e-9);
  state.gather.rest[id] = Math.max(0, total - whole);
  const amount = gain(state, def.resource, whole, 'gather');
  count(state, `gathered.${id}`, amount);
  count(state, 'taps');
  if (!isRushing(state)) {
    state.gather.zeal = Math.min(100, state.gather.zeal + GATHER.zealPerTap * (1 + mod(state, 'gather.rush')));
    if (state.gather.zeal >= 100) {
      state.gather.zeal = 0;
      state.gather.rushUntil = state.time + GATHER.rushDuration * (1 + mod(state, 'gather.rush'));
      count(state, 'rushes');
      emit({ type: 'rush' });
    }
  }
  emit({ type: 'gathered', res: def.resource, amount, crit });
  return { ok: true, value: { amount, crit } };
}

export const toolCost = (state: GameState, id: GatherId): Cost =>
  scaleCost(GATHER_MAP[id].toolCost, GATHER_MAP[id].toolCostGrowth ** state.gather.tools[id]);

export function upgradeTool(state: GameState, id: GatherId): ActionResult {
  if (state.age < GATHER_MAP[id].age) return fail('Noch nicht verfügbar');
  if (state.gather.tools[id] >= GATHER.maxTool) return fail('Meisterwerkzeug erreicht');
  const cost = toolCost(state, id);
  if (!canAfford(state, cost)) return fail(missingText(state, cost));
  spend(state, cost, 'tools');
  state.gather.tools[id]++;
  count(state, 'toolUpgrades');
  return { ok: true, value: undefined };
}

export function tickGathering(state: GameState, dt: number): void {
  if (state.gather.zeal > 0) state.gather.zeal = Math.max(0, state.gather.zeal - GATHER.zealDecay * dt);
}
