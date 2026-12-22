import { RESEARCH } from '../data/balance';
import { TECH_MAP } from '../data/techs';
import type { ActionResult, Cost, GameState } from '../types';
import { derived, mod, touch } from '../engine/derived';
import { addLog } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, count, gainAll, missingText, scaleCost, spend } from '../engine/resources';
import { emit } from '../engine/signals';
import { refreshRecipes } from './buildings';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const hasTech = (state: GameState, id: string): boolean => state.research.done.includes(id);
export const queueLimit = (state: GameState): number => RESEARCH.baseQueue + Math.floor(mod(state, 'research.queue'));
export const techCost = (state: GameState, id: string): Cost =>
  scaleCost(TECH_MAP[id]?.cost ?? {}, Math.max(0.3, 1 + mod(state, 'research.cost')));
/** Reale Dauer in Sekunden bei aktuellem Forschungstempo. */
export const techDuration = (state: GameState, id: string): number => (TECH_MAP[id]?.time ?? 0) / derived(state).researchSpeed;

export function researchBlocker(state: GameState, id: string): string | null {
  const def = TECH_MAP[id];
  if (!def) return 'Unbekannte Technologie';
  if (hasTech(state, id)) return 'Bereits erforscht';
  if (state.research.queue.some((q) => q.tech === id)) return 'Wird bereits erforscht';
  if (!state.buildings.some((b) => b.type === 'library' && b.level > 0)) return 'Benötigt eine Bibliothek';
  if (state.age < def.age) return 'Benötigt ein höheres Zeitalter';
  const known = (t: string) => hasTech(state, t) || state.research.queue.some((q) => q.tech === t);
  const open = def.prereqs.find((p) => !known(p));
  if (open) return `Benötigt „${TECH_MAP[open]?.name ?? open}“`;
  const unmet = unmetRequirements(state, def.requires);
  if (unmet[0]) return requirementText(unmet[0]);
  if (state.research.queue.length >= queueLimit(state)) return 'Forschungswarteschlange ist voll';
  const cost = techCost(state, id);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function startResearch(state: GameState, id: string): ActionResult {
  const blocker = researchBlocker(state, id);
  if (blocker) return fail(blocker);
  const paid = techCost(state, id);
  spend(state, paid, 'research');
  state.research.queue.push({ tech: id, progress: 0, paid });
  return { ok: true, value: undefined };
}

export function cancelResearch(state: GameState, id: string): ActionResult {
  const entry = state.research.queue.find((q) => q.tech === id);
  if (!entry) return fail('Keine laufende Forschung');
  // Technologien, die auf dieser aufbauen, werden mit abgebrochen.
  const dependents = state.research.queue.filter((q) => TECH_MAP[q.tech]?.prereqs.includes(id));
  for (const q of dependents) cancelResearch(state, q.tech);
  state.research.queue = state.research.queue.filter((q) => q.tech !== id);
  gainAll(state, entry.paid ?? techCost(state, id), 'research');
  return { ok: true, value: undefined };
}

export function tickResearch(state: GameState, dt: number): void {
  let budget = derived(state).researchSpeed * dt;
  while (budget > 0) {
    const current = state.research.queue[0];
    if (!current) return;
    const def = TECH_MAP[current.tech];
    if (!def) {
      state.research.queue.shift();
      continue;
    }
    const needed = def.time - current.progress;
    if (needed > budget) {
      current.progress += budget;
      return;
    }
    budget -= needed;
    state.research.queue.shift();
    state.research.done.push(def.id);
    touch(state);
    refreshRecipes(state);
    count(state, 'researched');
    grantXp(state, Math.round(10 + (def.time / 60) * RESEARCH.xpPerMinute));
    addLog(state, `tech:${def.branch}`, `Forschung abgeschlossen: ${def.name}`, 'good');
    emit({ type: 'researchDone', tech: def.id });
  }
}
