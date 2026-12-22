/** Herkunft und Verwendung einer Ware, aus den Spieldaten abgeleitet. */
import { BUILDINGS } from '../../game/data/buildings';
import { GATHERS } from '../../game/data/gathering';
import { KINGDOM_IDS, KINGDOM_MAP } from '../../game/data/kingdoms';
import { RECIPES } from '../../game/data/recipes';
import type { Rates } from '../../game/engine/rates';
import { partnerBlocker, partnerName, previewRoute, routeLimit } from '../../game/systems/trade';
import type { BuildingTypeId, GameState, GatherDef, KingdomId, RecipeDef, ResourceId } from '../../game/types';
import { buildingLock, recipeLock } from './insight';

export interface FlowLine {
  key: string;
  icon: string;
  label: string;
  count: number;
  perMinute: number;
  /** Einzelnes Gebäude bzw. Gebäudeart für den Sprung. */
  uid: number | null;
  type: BuildingTypeId | null;
}

const COMMON: Record<string, string> = {
  Bevölkerung: 'ui:population', Steuern: 'happy:taxes', Gebäudeerträge: 'ui:coins', Löhne: 'happy:work', Unterhalt: 'ui:hammer', Militär: 'ui:sword', Truppen: 'ui:shield',
};

/** Fasst gleichartige Gebäude zusammen, größter Posten zuerst. */
export function flowLines(state: GameState, res: ResourceId, rates: Rates, side: 'sources' | 'sinks'): FlowLine[] {
  const map = new Map<string, FlowLine>();
  for (const part of rates[res][side]) {
    const type = part.uid === null ? null : (state.buildings.find((b) => b.uid === part.uid)?.type ?? null);
    const key = type ?? part.label;
    const line = map.get(key);
    if (line) {
      line.count++;
      line.perMinute += part.perMinute;
      line.uid = null;
    } else map.set(key, { key, icon: type ? `building:${type}` : (COMMON[part.label] ?? 'ui:info'), label: part.label, count: 1, perMinute: part.perMinute, uid: part.uid, type });
  }
  return [...map.values()].sort((a, b) => b.perMinute - a.perMinute);
}

/** Handelsrouten mit dieser Ware (Gold: alle Routen), Durchschnitt pro Minute. */
export function routeLines(state: GameState, res: ResourceId): { id: number; label: string; perMinute: number }[] {
  const limit = routeLimit(state);
  return state.trade.routes.flatMap((r, i) => {
    if (!r.active || i >= limit || partnerBlocker(state, r.partner) || (res !== 'gold' && r.res !== res)) return [];
    const plan = previewRoute(state, r.partner, r.mode, r.res, r.amount);
    const goods = ((r.mode === 'sell' ? -1 : 1) * plan.amount * 60) / plan.travel;
    return [{ id: r.id, label: partnerName(r.partner), perMinute: res === 'gold' ? plan.goldPerMinute : goods }];
  });
}

export interface Way { recipe: RecipeDef; owned: number; lock: string | null }

const waysFor = (state: GameState, list: readonly RecipeDef[]): Way[] =>
  list.map((recipe) => ({
    recipe, owned: state.buildings.filter((b) => b.type === recipe.building && b.level > 0).length,
    lock: buildingLock(state, recipe.building) ?? recipeLock(state, recipe),
  })).sort((a, b) => Number(a.lock !== null) - Number(b.lock !== null) || b.owned - a.owned || a.recipe.age - b.recipe.age);

export const producers = (state: GameState, res: ResourceId): Way[] => waysFor(state, RECIPES.filter((r) => r.outputs[res]));
export const consumers = (state: GameState, res: ResourceId): Way[] => waysFor(state, RECIPES.filter((r) => r.inputs[res]));

/** Freigeschaltete Gebäude, deren Bau oder Ausbau die Ware kostet. */
export const builtWith = (state: GameState, res: ResourceId): BuildingTypeId[] =>
  BUILDINGS.filter((b) => b.category !== 'decor' && (b.cost[res] || b.extraCosts?.some((e) => e.cost[res])) && buildingLock(state, b.id) === null).map((b) => b.id);

/** Bekannte Reiche, die diese Ware liefern bzw. begehren. */
export const kingdomsWith = (state: GameState, res: ResourceId, side: 'sells' | 'buys'): KingdomId[] =>
  KINGDOM_IDS.filter((id) => state.kingdoms[id].discovered && KINGDOM_MAP[id][side].includes(res));

export const gatherFor = (state: GameState, res: ResourceId): GatherDef | null => GATHERS.find((g) => g.resource === res && g.age <= state.age) ?? null;
