import type { Effect, GameState, LogEntry, Reward } from '../types';
import { derived, touch } from './derived';
import { computeRates } from './rates';
import { gain } from './resources';
import { grantXp } from '../systems/progression';
import { RESOURCE_MAP } from '../data/resources';
import type { Cost, ResourceId } from '../types';
import { mod } from './derived';

export const nextId = (state: GameState): number => state.nextId++;

/** Fügt einen zeitlich begrenzten Effekt hinzu; gleichnamige Effekte werden erneuert statt gestapelt. */
export function addEffect(state: GameState, name: string, effects: Effect[], duration: number): void {
  state.effects = state.effects.filter((e) => e.name !== name);
  state.effects.push({ id: nextId(state), name, effects, until: state.time + duration });
  touch(state);
}

export function tickEffects(state: GameState): void {
  if (state.effects.some((e) => e.until <= state.time)) {
    state.effects = state.effects.filter((e) => e.until > state.time);
    touch(state);
  }
}

const LOG_LIMIT = 60;

export function addLog(state: GameState, icon: string, text: string, tone: LogEntry['tone'] = 'neutral'): void {
  state.log.unshift({ id: nextId(state), at: state.time, icon, text, tone });
  if (state.log.length > LOG_LIMIT) state.log.length = LOG_LIMIT;
}

/** Menge, die `minutes` Minuten der aktuellen Produktion entspricht – mindestens `floor`. */
export function minutesOf(state: GameState, res: ResourceId, minutes: number, floor = 0): number {
  const perMinute = computeRates(state)[res].produced;
  // Belohnungen dürfen nie das halbe Lager übersteigen, bleiben aber immer mindestens `floor`.
  return Math.round(Math.max(floor, Math.min(perMinute * minutes, derived(state).capacity[res] * 0.5)));
}

/** Löst eine Belohnung in konkrete Mengen auf (für Vorschau und Auszahlung). */
export function resolveReward(state: GameState, reward: Reward): { resources: Cost; xp: number } {
  const bonus = 1 + mod(state, 'quest.reward');
  const resources: Cost = {};
  for (const [res, amount] of Object.entries(reward.resources ?? {}) as [ResourceId, number][]) {
    resources[res] = (resources[res] ?? 0) + Math.round(amount * bonus);
  }
  for (const m of reward.minutes ?? []) {
    resources[m.res] = (resources[m.res] ?? 0) + Math.round(minutesOf(state, m.res, m.minutes, m.floor) * bonus);
  }
  return { resources, xp: reward.xp ?? 0 };
}

/** Zahlt eine Belohnung aus und gibt die tatsächlich eingelagerten Mengen zurück. */
export function grantReward(state: GameState, reward: Reward): { resources: Cost; xp: number } {
  const resolved = resolveReward(state, reward);
  const stored: Cost = {};
  for (const [res, amount] of Object.entries(resolved.resources) as [ResourceId, number][]) stored[res] = gain(state, res, amount, 'reward');
  if (resolved.xp > 0) grantXp(state, resolved.xp);
  if (reward.effects) addEffect(state, reward.effects.name, reward.effects.effects, reward.effects.duration);
  return { resources: stored, xp: resolved.xp };
}

export function rewardText(cost: Cost): string {
  return (Object.entries(cost) as [ResourceId, number][])
    .filter(([, amount]) => amount >= 0.5)
    .map(([res, amount]) => `${Math.round(amount).toLocaleString('de-DE')} ${RESOURCE_MAP[res].name}`)
    .join(', ');
}
