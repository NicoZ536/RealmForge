import { PROGRESSION } from '../data/balance';
import { AGES } from '../data/ages';
import { TALENT_MAP } from '../data/talents';
import type { ActionResult, AgeDef, AgeIndex, GameState } from '../types';
import { mod, touch } from '../engine/derived';
import { addLog } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, gain, missingText, spend } from '../engine/resources';
import { emit } from '../engine/signals';
import { refreshRecipes } from './buildings';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** XP für den Aufstieg von `level` auf `level + 1`. */
export const xpForNext = (level: number): number => Math.round(PROGRESSION.xpBase * PROGRESSION.xpGrowth ** (level - 1) + level * 20);

export const levelGold = (level: number): number => Math.round(PROGRESSION.levelGold * level * PROGRESSION.levelGoldGrowth ** level);

export function grantXp(state: GameState, amount: number): void {
  if (!(amount > 0)) return;
  state.xp += amount * (1 + mod(state, 'xp.gain'));
  while (state.xp >= xpForNext(state.level)) {
    state.xp -= xpForNext(state.level);
    state.level++;
    state.talentPoints++;
    gain(state, 'gold', levelGold(state.level), 'reward');
    emit({ type: 'levelUp', level: state.level });
  }
}

export const nextAge = (state: GameState): AgeDef | null => AGES[state.age + 1] ?? null;

export function advanceAge(state: GameState): ActionResult<AgeIndex> {
  const next = nextAge(state);
  if (!next) return fail('Das höchste Zeitalter ist erreicht');
  const unmet = unmetRequirements(state, next.requirements);
  if (unmet[0]) return fail(requirementText(unmet[0]));
  if (!canAfford(state, next.cost)) return fail(missingText(state, next.cost));
  spend(state, next.cost, 'realm');
  state.age = next.index;
  touch(state);
  refreshRecipes(state);
  addLog(state, 'ui:crown', `Ein neues Zeitalter beginnt: ${next.name}.`, 'good');
  grantXp(state, 60 * 4 ** next.index);
  emit({ type: 'ageUp', age: next.index });
  return { ok: true, value: next.index };
}

export function talentBlocker(state: GameState, id: string): string | null {
  const def = TALENT_MAP[id];
  if (!def) return 'Unbekanntes Talent';
  if ((state.talents[id] ?? 0) >= def.maxRank) return 'Höchster Rang erreicht';
  if (def.requires && !state.talents[def.requires]) return `Benötigt „${TALENT_MAP[def.requires]?.name ?? def.requires}“`;
  if (state.talentPoints < 1) return 'Keine Talentpunkte';
  return null;
}

export function learnTalent(state: GameState, id: string): ActionResult {
  const blocker = talentBlocker(state, id);
  if (blocker) return fail(blocker);
  state.talents[id] = (state.talents[id] ?? 0) + 1;
  state.talentPoints--;
  touch(state);
  return { ok: true, value: undefined };
}

/** Kosten in Gold, um alle Talente neu zu verteilen. */
export const respecCost = (state: GameState): number => state.level * 50;

export function resetTalents(state: GameState): ActionResult {
  const points = Object.values(state.talents).reduce((s, r) => s + r, 0);
  if (points === 0) return fail('Noch keine Talente gelernt');
  if (!spend(state, { gold: respecCost(state) }, 'realm')) return fail('Nicht genug Gold');
  state.talents = {};
  state.talentPoints += points;
  touch(state);
  return { ok: true, value: undefined };
}
