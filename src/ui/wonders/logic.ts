/** Lesehilfen für Weltwunder: Kosten späterer Etappen, Freischaltung, Wirkungen, Lagergrenzen. */
import { WONDER } from '../../game/data/balance-prestige';
import { BUILDING_MAP } from '../../game/data/buildings';
import { WONDER_IDS, WONDER_MAP } from '../../game/data/wonders';
import { mod } from '../../game/engine/derived';
import { meets, requirementText } from '../../game/engine/metrics';
import { capacity, exceedsCapacity, scaleCost } from '../../game/engine/resources';
import { metricJump, type Jump } from '../quests/logic';
import type { Building, Cost, Effect, GameState, Requirement, ResourceId, WonderId } from '../../game/types';

/** Wohin eine offene Bedingung führt. */
export const conditionJump = (state: GameState, condition: Condition): Jump => metricJump(state, condition.requirement.metric) ?? { target: 'kingdom', label: '' };

export interface Condition { text: string; met: boolean; requirement: Requirement }
const check = (state: GameState, requirement: Requirement): Condition => ({ text: requirementText(requirement), met: meets(state, requirement), requirement });

/** Was vor dem Bauplatz erfüllt sein muss. */
export const siteConditions = (state: GameState): Condition[] =>
  [{ metric: 'age', min: BUILDING_MAP.wonder.age }, ...(BUILDING_MAP.wonder.requires ?? [])].map((r) => check(state, r));
/** Eigene Bedingungen eines Wunders. */
export const wonderConditions = (state: GameState, id: WonderId): Condition[] => WONDER_MAP[id].requires.map((r) => check(state, r));

/** Bauplatz, solange er noch errichtet wird. */
export const siteUnderConstruction = (state: GameState): Building | null => state.buildings.find((b) => b.type === 'wonder' && b.level === 0) ?? null;

/** Kosten einer beliebigen Etappe nach aktuellem Stand (Index 0–4). */
export const stageCost = (state: GameState, id: WonderId, index: number): Cost =>
  scaleCost(WONDER_MAP[id].stages[index]?.cost ?? {}, Math.max(WONDER.minCostFactor, 1 + mod(state, 'build.cost')));
export const stageDuration = (state: GameState, id: WonderId, index: number): number =>
  (WONDER_MAP[id].stages[index]?.time ?? 0) / Math.max(0.2, 1 + mod(state, 'build.speed'));

/** Waren, die selbst ein volles Lager nicht hergibt. */
export const storageGaps = (state: GameState, cost: Cost): { res: ResourceId; capacity: number }[] =>
  exceedsCapacity(state, cost).map((res) => ({ res, capacity: Math.floor(capacity(state, res)) }));

/** Zusammengezählte Wirkung aller vollendeten Etappen. */
export function wonderEffects(state: GameState, ids: readonly WonderId[] = WONDER_IDS): Effect[] {
  const sum = new Map<string, number>();
  for (const id of ids) for (const stage of WONDER_MAP[id].stages.slice(0, state.wonders[id].stage)) {
    for (const e of stage.effects) sum.set(e.mod, (sum.get(e.mod) ?? 0) + e.add);
  }
  return [...sum].map(([key, add]) => ({ mod: key, add }));
}

/** Womit das Blatt beginnt: laufender Bau, sonst das am weitesten gediehene unvollendete Wunder. */
export function defaultWonder(state: GameState): WonderId {
  const running = WONDER_IDS.find((id) => state.wonders[id].buildLeft > 0);
  if (running) return running;
  const open = WONDER_IDS.filter((id) => state.wonders[id].stage < WONDER_MAP[id].stages.length);
  return open.sort((a, b) => state.wonders[b].stage - state.wonders[a].stage)[0] ?? WONDER_IDS[0]!;
}
