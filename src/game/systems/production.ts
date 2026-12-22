import { BUILD, PRODUCTION } from '../data/balance';
import { BUILDING_MAP } from '../data/buildings';
import { RECIPE_MAP } from '../data/recipes';
import type { ActionResult, Building, Cost, GameState, RecipeDef, RecipeId, ResourceId } from '../types';
import { derived, mod } from '../engine/derived';
import { capacity, count, entries, gain } from '../engine/resources';

/** Rezept, das als Nächstes bzw. aktuell läuft. */
export function activeRecipe(b: Building): RecipeDef | null {
  const id: RecipeId | null = b.queue[0]?.recipe ?? b.recipe;
  return id ? (RECIPE_MAP[id] ?? null) : null;
}

export function levelMultiplier(b: Building): number {
  return (BUILDING_MAP[b.type].outputGrowth ?? BUILD.defaultOutputGrowth) ** Math.max(0, b.level - 1);
}

export function batchInputs(state: GameState, b: Building, recipe: RecipeDef): Cost {
  const factor = levelMultiplier(b) * Math.max(0.3, 1 + mod(state, 'input.all') + mod(state, `input.building.${b.type}`));
  const out: Cost = {};
  for (const [res, amount] of entries(recipe.inputs)) out[res] = amount * factor;
  return out;
}

export function batchOutputs(state: GameState, b: Building, recipe: RecipeDef): Cost {
  const def = BUILDING_MAP[b.type];
  const factor = levelMultiplier(b) * (1 + mod(state, 'prod.all') + mod(state, `prod.cat.${def.category}`)) * (1 + mod(state, `prod.building.${b.type}`));
  const out: Cost = {};
  for (const [res, amount] of entries(recipe.outputs)) out[res] = amount * factor * (1 + mod(state, `prod.res.${res}`));
  return out;
}

/** Reichsweite Einflüsse: Zufriedenheit, Zahlungsmoral, Fleißrausch. */
export function globalSpeed(state: GameState): number {
  const mood = PRODUCTION.happinessMin + PRODUCTION.happinessSpan * (state.population.happiness / 100);
  const wages = 1 - PRODUCTION.unpaidPenalty * state.economy.unpaid;
  const rush = state.gather.rushUntil > state.time ? 1 + PRODUCTION.rushBonus : 1;
  return mood * wages * rush;
}

/** Durchläufe-Tempo relativ zur Rezeptdauer (1 = Nennleistung). */
export function buildingSpeed(state: GameState, b: Building, global = globalSpeed(state)): number {
  const base = derived(state).speed.get(b.uid) ?? 0;
  return base * global * (b.cheerUntil > state.time ? 1 + PRODUCTION.cheerBonus : 1);
}

function hasInputs(state: GameState, inputs: Cost): boolean {
  for (const [res, amount] of entries(inputs)) if (state.resources[res] < amount) return false;
  return true;
}

/** Wahr, wenn sämtliche Ausgaben an vollen Lagern scheitern. */
function outputsBlocked(state: GameState, recipe: RecipeDef): boolean {
  for (const res of Object.keys(recipe.outputs) as ResourceId[]) {
    if (state.resources[res] < capacity(state, res) - 0.01) return false;
  }
  return true;
}

export function tickProduction(state: GameState, dt: number): void {
  const global = globalSpeed(state);
  for (const b of derived(state).order) produce(state, b, dt, global);
}

function produce(state: GameState, b: Building, dt: number, global: number): void {
  if (b.paused) {
    b.status = 'paused';
    return;
  }
  const speed = buildingSpeed(state, b, global);
  if (speed <= 0) {
    b.status = 'noWorkers';
    return;
  }
  let recipe = activeRecipe(b);
  if (!recipe) {
    // Bibliothek und Heilerhaus dienen dem Reich auch, bevor sie eine Ware herstellen können.
    const def = BUILDING_MAP[b.type];
    b.status = def.service || def.researchSpeed ? 'active' : 'idle';
    return;
  }
  let budget = dt;
  // Mehrere kurze Durchläufe pro Schritt sind erlaubt; die Grenze schützt vor Endlosschleifen.
  for (let guard = 0; guard < 32 && budget > 1e-9; guard++) {
    if (!b.running) {
      if (outputsBlocked(state, recipe)) {
        b.status = 'storageFull';
        return;
      }
      const inputs = batchInputs(state, b, recipe);
      if (!hasInputs(state, inputs)) {
        b.status = 'noInput';
        return;
      }
      for (const [res, amount] of entries(inputs)) {
        state.resources[res] = Math.max(0, state.resources[res] - amount);
        count(state, `consumed.${res}`, amount);
      }
      b.batchPaid = inputs;
      b.running = true;
      b.progress = 0;
    }
    b.status = 'active';
    const needed = ((1 - b.progress) * recipe.duration) / speed;
    if (needed > budget) {
      b.progress += (budget * speed) / recipe.duration;
      return;
    }
    budget -= needed;
    for (const [res, amount] of entries(batchOutputs(state, b, recipe))) {
      gain(state, res, amount);
      count(state, `produced.${res}`, amount);
    }
    b.batchPaid = null;
    b.running = false;
    b.progress = 0;
    const order = b.queue[0];
    if (order && order.recipe === recipe.id && order.remaining > 0 && --order.remaining === 0) b.queue.shift();
    recipe = activeRecipe(b);
    if (!recipe) return;
  }
}

/** Anfeuern: vorübergehend höheres Tempo für ein Gebäude. */
export function cheer(state: GameState, uid: number): ActionResult {
  const b = derived(state).byUid.get(uid);
  if (!b || b.level === 0 || !BUILDING_MAP[b.type].recipes) return { ok: false, error: 'Hier wird nichts hergestellt' };
  if (b.cheerReadyAt > state.time) return { ok: false, error: 'Die Arbeiter brauchen eine Verschnaufpause' };
  b.cheerUntil = state.time + PRODUCTION.cheerDuration;
  b.cheerReadyAt = state.time + PRODUCTION.cheerCooldown;
  count(state, 'cheered');
  return { ok: true, value: undefined };
}
