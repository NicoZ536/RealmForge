import { BUILDING_MAP } from '../../game/data/buildings';
import { RECIPE_MAP } from '../../game/data/recipes';
import { RESOURCE_MAP } from '../../game/data/resources';
import { entries } from '../../game/engine/resources';
import type { ActiveEffect, Building, GameState, ModKey, ResourceId } from '../../game/types';
import { gatherFor } from '../economy/resourceInfo';
import { isGood } from '../effects';

/** Laufende Wirkungen, die zuerst enden, stehen vorn. Abgelaufene räumt erst der nächste Takt weg. */
export const running = (state: GameState): ActiveEffect[] => state.effects.filter((e) => e.until > state.time).sort((a, b) => a.until - b.until);

/** Überwiegt das Gute? Gemischte Wirkungen zählen nach der Mehrheit, bei Gleichstand als gut. */
export const isBoon = (effect: ActiveEffect): boolean => effect.effects.filter(isGood).length * 2 >= effect.effects.length;

/** Laufende Wirkungen, gekürzt auf die Teile, die eine der Kennzahlen betreffen. */
function touching(state: GameState, keys: ReadonlySet<ModKey>): ActiveEffect[] {
  return running(state).flatMap((e) => {
    const effects = e.effects.filter((x) => keys.has(x.mod));
    return effects.length > 0 ? [{ ...e, effects }] : [];
  });
}

/** Was gerade Förderung, Lager oder Preis einer Ware verändert. */
export function runningOnResource(state: GameState, res: ResourceId): ActiveEffect[] {
  const hand = gatherFor(state, res);
  return touching(state, new Set([
    'prod.all', `prod.res.${res}`, `market.${res}`, 'storage.all', `storage.res.${res}`, `storage.cat.${RESOURCE_MAP[res].category}`,
    ...(res === 'gold' ? ['tax.income'] : []), ...(hand ? ['gather.all', `gather.${hand.id}`] : []),
  ]));
}

/** Was gerade Leistung oder Nutzen eines Gebäudes verändert. */
export function runningOnBuilding(state: GameState, b: Building): ActiveEffect[] {
  const def = BUILDING_MAP[b.type];
  const keys: ModKey[] = b.buildLeft > 0 ? ['build.speed'] : [];
  if (def.workers) keys.push('worker.efficiency', `profession.${def.workers.profession}`);
  if (def.recipes) {
    const recipe = b.recipe ? RECIPE_MAP[b.recipe] : undefined;
    keys.push('prod.all', 'input.all', `prod.cat.${def.category}`, `prod.building.${b.type}`, `input.building.${b.type}`,
      ...(recipe ? entries(recipe.outputs).map(([res]) => `prod.res.${res}`) : []));
  }
  if (def.category === 'housing') keys.push('pop.cap');
  if (def.storage) keys.push('storage.all');
  return touching(state, new Set(keys));
}
