import { WONDER } from '../data/balance-prestige';
import { GLORY, WONDER_IDS, WONDER_MAP } from '../data/wonders';
import type { ActionResult, Cost, GameState, WonderDef, WonderId } from '../types';
import { mod, touch } from '../engine/derived';
import { addLog } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, capacity, count, entries, missingText, niceCeil, scaleCost, spend } from '../engine/resources';
import { emit } from '../engine/signals';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const hasWonderSite = (state: GameState): boolean => state.buildings.some((b) => b.type === 'wonder' && b.level > 0);
/** Weltwunder, an dem gerade gebaut wird. */
export const activeWonder = (state: GameState): WonderId | null => WONDER_IDS.find((id) => state.wonders[id].buildLeft > 0) ?? null;
/** Weltwunder auf dem Bauplatz: das gerade wachsende, sonst das am weitesten gediehene unvollendete, sonst ein vollendetes. */
export function siteWonder(state: GameState): WonderId | null {
  if (!hasWonderSite(state)) return null;
  const rank = (id: WonderId): number => {
    const { stage, buildLeft } = state.wonders[id];
    return buildLeft > 0 ? 100 : stage === 0 ? 0 : stage < WONDER_MAP[id].stages.length ? 50 + stage : 1;
  };
  return WONDER_IDS.filter((id) => rank(id) > 0).sort((a, b) => rank(b) - rank(a))[0] ?? null;
}
/** Begonnene und vollendete Weltwunder, die nicht (mehr) auf dem Bauplatz stehen. Sie bleiben als feste Kulisse am Rand des Reichs sichtbar. */
export const wondersBeyond = (state: GameState): WonderId[] => {
  const site = siteWonder(state);
  return WONDER_IDS.filter((id) => id !== site && state.wonders[id].stage > 0);
};
export const nextWonderStage = (state: GameState, id: WonderId): WonderDef['stages'][number] | null =>
  WONDER_MAP[id].stages[state.wonders[id].stage] ?? null;

const costFactor = (state: GameState): number => Math.max(WONDER.minCostFactor, 1 + mod(state, 'build.cost'));
const buildSpeed = (state: GameState): number => Math.max(0.2, 1 + mod(state, 'build.speed'));

/** Kosten der nächsten Etappe; null, wenn das Wunder vollendet ist. */
export function wonderStageCost(state: GameState, id: WonderId): Cost | null {
  const stage = nextWonderStage(state, id);
  return stage ? scaleCost(stage.cost, costFactor(state)) : null;
}

/** Baudauer der nächsten Etappe in Sekunden beim aktuellen Bautempo. */
export const wonderStageDuration = (state: GameState, id: WonderId): number => (nextWonderStage(state, id)?.time ?? 0) / buildSpeed(state);

/** Fortschritt des laufenden Baus. `buildLeft` zählt Arbeitssekunden beim Grundtempo. */
export function wonderProgress(state: GameState, id: WonderId): { fraction: number; secondsLeft: number } | null {
  const left = state.wonders[id].buildLeft;
  const stage = nextWonderStage(state, id);
  if (left <= 0 || !stage) return null;
  return { fraction: Math.min(1, Math.max(0, 1 - left / stage.time)), secondsLeft: left / buildSpeed(state) };
}

/** Null = Etappe kann beginnen, sonst Begründung. */
export function wonderBlocker(state: GameState, id: WonderId): string | null {
  if (!WONDER_MAP[id]) return 'Unbekanntes Weltwunder';
  if (!hasWonderSite(state)) return 'Errichte zuerst den Bauplatz des Weltwunders';
  const active = activeWonder(state);
  if (active === id) return 'An dieser Etappe wird bereits gebaut';
  if (active) return `Alle Baumeister arbeiten gerade an: ${WONDER_MAP[active].name}`;
  const cost = wonderStageCost(state, id);
  if (!cost) return 'Dieses Weltwunder ist vollendet';
  const unmet = unmetRequirements(state, WONDER_MAP[id].requires);
  if (unmet[0]) return `Benötigt: ${requirementText(unmet[0])}`;
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function startWonderStage(state: GameState, id: WonderId): ActionResult {
  const blocker = wonderBlocker(state, id);
  if (blocker) return fail(blocker);
  const stage = nextWonderStage(state, id);
  const cost = wonderStageCost(state, id);
  if (!stage || !cost) return fail('Dieses Weltwunder ist vollendet');
  spend(state, cost, 'wonder');
  state.wonders[id].buildLeft = stage.time;
  addLog(state, 'ui:crown', `Baubeginn: ${stage.name} (${WONDER_MAP[id].name}).`, 'neutral');
  return { ok: true, value: undefined };
}

export function tickWonders(state: GameState, dt: number): void {
  const id = activeWonder(state);
  if (!id) return;
  const wonder = state.wonders[id];
  wonder.buildLeft -= dt * buildSpeed(state);
  if (wonder.buildLeft > 1e-9) return;
  const stage = nextWonderStage(state, id);
  wonder.buildLeft = 0;
  if (!stage) return;
  wonder.stage++;
  touch(state);
  count(state, 'wonderStages');
  const def = WONDER_MAP[id];
  const complete = wonder.stage >= def.stages.length;
  addLog(state, 'ui:crown', complete ? `${def.name} ist vollendet! Barden besingen diesen Tag.` : `${def.name}: „${stage.name}“ ist fertiggestellt.`, 'good');
  emit({ type: 'wonderStage', wonder: id, stage: wonder.stage });
  grantXp(state, WONDER.xpPerStage[wonder.stage - 1] ?? 0);
}

// ───────────────────────────── Ruhmesprojekte ─────────────────────────────

/**
 * Kosten der nächsten Stufe. Sie wachsen geometrisch, bis eine Stufe die Lager nahezu leert;
 * danach bleiben sie bezahlbar, sodass Ruhm ein endloses Ziel ist.
 */
export function gloryCost(state: GameState): Cost {
  const cost: Cost = {};
  for (const [res, amount] of entries(GLORY.cost)) {
    const ceiling = Math.max(amount * WONDER.gloryBaseCap, capacity(state, res) * WONDER.gloryCapacityShare);
    const wanted = amount * GLORY.growth ** Math.min(state.gloryLevel, 200);
    cost[res] = wanted < ceiling ? Math.min(niceCeil(wanted), Math.floor(ceiling)) : Math.floor(ceiling);
  }
  return cost;
}

export function gloryBlocker(state: GameState): string | null {
  if (state.age < WONDER.gloryAge) return 'Ruhmesprojekte beginnen im Goldenen Zeitalter';
  const cost = gloryCost(state);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function buildGlory(state: GameState): ActionResult<number> {
  const blocker = gloryBlocker(state);
  if (blocker) return fail(blocker);
  spend(state, gloryCost(state), 'wonder');
  state.gloryLevel++;
  touch(state);
  count(state, 'glory');
  addLog(state, 'ui:trophy', `Ruhmesprojekt ${state.gloryLevel} vollendet. Dein Name hallt durch die Zeitalter.`, 'good');
  grantXp(state, WONDER.gloryXp);
  return { ok: true, value: state.gloryLevel };
}
