import { ACHIEVEMENT_MAP, ACHIEVEMENTS } from '../data/achievements';
import { GATHER } from '../data/balance';
import { CHALLENGE_SCALE, QUEST } from '../data/balance-quests';
import { GATHER_MAP } from '../data/gathering';
import { DAILY_QUESTS, MAIN_QUESTS, QUEST_MAP, SIDE_QUESTS, WEEKLY_QUESTS } from '../data/quests';
import type { AchievementDef, ActionResult, ActiveQuest, Cost, GameState, QuestDef, QuestState, Requirement, ResourceId, Reward } from '../types';
import { touch } from '../engine/derived';
import { addLog, grantReward, resolveReward } from '../engine/effects';
import { getMetric, meets } from '../engine/metrics';
import { computeRates } from '../engine/rates';
import { capacity, count, niceCeil } from '../engine/resources';
import { hashString } from '../engine/rng';
import { emit } from '../engine/signals';
import { gatherPower, isRushing } from './gathering';
import { xpForNext } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const EPS = 1e-6;

export type ChallengeKind = 'daily' | 'weekly';
export type ChallengeEntry = QuestState['daily'][number];
export interface ObjectiveProgress { label: string; value: number; target: number; done: boolean }
export interface QuestProgress { objectives: ObjectiveProgress[]; done: boolean }
export interface ClaimedReward { resources: Cost; xp: number }

export const initialQuests = (): QuestState => {
  const first = MAIN_QUESTS[0];
  return {
    active: first ? [{ id: first.id, start: first.objectives.map(() => 0), targets: [] }] : [],
    done: [], dailyKey: '', weeklyKey: '', daily: [], weekly: [], achievements: {},
  };
};

// ───────────────────────────── Fortschritt ─────────────────────────────

/**
 * Einmal erfüllte Aufgaben bleiben abholbereit, auch wenn eine Kennzahl (Einwohner, Zufriedenheit …)
 * danach wieder sinkt. Der Merker liegt bei den Zählern, damit er mitgespeichert wird.
 */
const readyKey = (id: string): string => `questReady.${id}`;
const isLatched = (state: GameState, id: string): boolean => (state.counters[readyKey(id)] ?? 0) > 0;

/** Kürzt an der ersten unerfüllten Bedingung ab, damit späte Kennzahlen gar nicht erst gelesen werden. */
const allMet = (state: GameState, list: readonly Requirement[] | undefined): boolean => (list ?? []).every((r) => meets(state, r));

export function questProgress(state: GameState, active: ActiveQuest): QuestProgress {
  const def = QUEST_MAP[active.id];
  if (!def) return { objectives: [], done: false };
  const latched = isLatched(state, def.id);
  const objectives = def.objectives.map((o, i): ObjectiveProgress => {
    const target = active.targets[i] ?? o.target;
    const raw = getMetric(state, o.metric) - (o.delta ? (active.start[i] ?? 0) : 0);
    const done = latched || raw + EPS >= target;
    return { label: o.label, value: done ? target : Math.max(0, Math.floor(raw + EPS)), target, done };
  });
  return { objectives, done: objectives.every((o) => o.done) };
}

/** Aktive Haupt- und Nebenquests samt Definition, Hauptquest zuerst. */
export function activeQuests(state: GameState): { active: ActiveQuest; def: QuestDef; progress: QuestProgress }[] {
  return state.quests.active
    .flatMap((active) => {
      const def = QUEST_MAP[active.id];
      return def ? [{ active, def, progress: questProgress(state, active) }] : [];
    })
    .sort((a, b) => Number(b.def.category === 'main') - Number(a.def.category === 'main'));
}

export function mainQuest(state: GameState): { active: ActiveQuest; def: QuestDef; progress: QuestProgress } | null {
  const first = activeQuests(state)[0];
  return first && first.def.category === 'main' ? first : null;
}

function activate(state: GameState, def: QuestDef): void {
  const start = def.objectives.map((o) => (o.delta ? getMetric(state, o.metric) : 0));
  state.quests.active.push({ id: def.id, start, targets: [] });
}

/** Ergänzt die nächste Hauptquest und passende Nebenquests. */
function fillQuests(state: GameState): void {
  const q = state.quests;
  if (q.active.some((a) => !QUEST_MAP[a.id])) q.active = q.active.filter((a) => QUEST_MAP[a.id]);
  const taken = new Set([...q.done, ...q.active.map((a) => a.id)]);
  const running = q.active.map((a) => QUEST_MAP[a.id]?.category);

  if (!running.includes('main')) {
    const next = MAIN_QUESTS.find((d) => !taken.has(d.id) && (!d.after || q.done.includes(d.after)));
    if (next) activate(state, next);
  }
  let open = QUEST.maxSideActive - running.filter((c) => c === 'side').length;
  for (const def of SIDE_QUESTS) {
    if (open <= 0) break;
    if (taken.has(def.id) || !allMet(state, def.requires)) continue;
    activate(state, def);
    open--;
  }
}

/** Merkt frisch erfüllte Aufgaben vor und meldet sie genau einmal. */
function latchReady(state: GameState, list: readonly ActiveQuest[]): void {
  for (const active of list) {
    const def = QUEST_MAP[active.id];
    if (!def || isLatched(state, active.id)) continue;
    // Zurückgesetzte Zähler dürfen eine Aufgabe nicht unlösbar machen.
    def.objectives.forEach((o, i) => {
      if (o.delta) active.start[i] = Math.min(active.start[i] ?? 0, getMetric(state, o.metric));
    });
    if (!questProgress(state, active).done) continue;
    state.counters[readyKey(active.id)] = 1;
    emit({ type: 'questReady', quest: active.id });
  }
}

function checkQuests(state: GameState): void {
  const q = state.quests;
  fillQuests(state);
  latchReady(state, q.active);
  latchReady(state, q.daily.filter((c) => !c.claimed));
  latchReady(state, q.weekly.filter((c) => !c.claimed));
  for (const def of ACHIEVEMENTS) {
    const before = reachedTier(state, def);
    const now = liveTier(state, def, before);
    if (now <= before) continue;
    state.lifetime[achievedKey(def.id)] = now;
    for (let tier = before + 1; tier <= now; tier++) emit({ type: 'achievement', id: def.id, tier });
  }
}

export function tickQuests(state: GameState, _dt: number): void {
  if (state.time % QUEST.checkInterval === 0) checkQuests(state);
}

// ───────────────────────────── Belohnungen ─────────────────────────────

function scaledReward(state: GameState, def: QuestDef): Reward {
  if (def.category !== 'daily' && def.category !== 'weekly') return def.reward;
  const share = def.category === 'daily' ? QUEST.dailyXpShare : QUEST.weeklyXpShare;
  return { ...def.reward, xp: Math.round(xpForNext(state.level) * share) };
}

/** Vorschau der Belohnung in konkreten Mengen – für alle Aufgabenarten. */
export function questReward(state: GameState, id: string): ClaimedReward {
  const def = QUEST_MAP[id];
  return def ? resolveReward(state, scaledReward(state, def)) : { resources: {}, xp: 0 };
}

function payOut(state: GameState, def: QuestDef): ClaimedReward {
  const reward = scaledReward(state, def);
  delete state.counters[readyKey(def.id)];
  count(state, 'questsDone');
  if (def.category === 'daily' || def.category === 'weekly') count(state, `${def.category}Done`);
  const granted = grantReward(state, reward);
  addLog(state, 'ui:quest', `Aufgabe erfüllt: ${def.name}`, 'good');
  emit({ type: 'questDone', quest: def.id });
  return granted;
}

export function claimQuest(state: GameState, id: string): ActionResult<ClaimedReward> {
  const active = state.quests.active.find((a) => a.id === id);
  const def = QUEST_MAP[id];
  if (!active || !def) return fail('Diese Aufgabe ist nicht aktiv');
  if (!questProgress(state, active).done) return fail('Die Aufgabe ist noch nicht erfüllt');
  state.quests.active = state.quests.active.filter((a) => a.id !== id);
  state.quests.done.push(id);
  const value = payOut(state, def);
  // Folgequest sofort zeigen; ist sie bereits erfüllt, kann sie direkt abgeholt werden.
  checkQuests(state);
  return { ok: true, value };
}

// ───────────────────────────── Tages- und Wochenaufgaben ─────────────────────────────

/** An Zeitalter und aktuelle Wirtschaftskraft angepasste Zielwerte. */
export function challengeTargets(state: GameState, def: QuestDef): number[] {
  const scale = CHALLENGE_SCALE[def.id];
  return def.objectives.map((o) => {
    if (!scale) return o.target;
    let target = o.target * (scale.growth ?? 1) ** Math.max(0, state.age - scale.fromAge);
    if (scale.minutes && o.metric.startsWith('counter.produced.')) {
      const res = o.metric.slice('counter.produced.'.length) as ResourceId;
      target = Math.max(target, computeRates(state)[res].produced * scale.minutes);
    }
    if (scale.taps) {
      // Ein gerade laufender Fleißrausch soll das Tagesziel nicht verdoppeln.
      const power = gatherPower(state, scale.taps.gather) / (isRushing(state) ? GATHER.rushMultiplier : 1);
      const limit = capacity(state, GATHER_MAP[scale.taps.gather].resource) * QUEST.gatherCapacityLimit;
      target = Math.max(target, Math.min(power * scale.taps.count, limit));
    }
    return Math.max(1, niceCeil(target));
  });
}

/** Wählt reproduzierbar aus; bevorzugt Aufgaben aus unterschiedlichen Spielbereichen. */
function draw(state: GameState, pool: readonly QuestDef[], key: string, amount: number): ChallengeEntry[] {
  const ranked = pool
    .filter((def) => allMet(state, def.requires))
    .map((def) => ({ def, rank: hashString(`${key}|${state.map.seed}|${def.id}`) }))
    .sort((a, b) => a.rank - b.rank || (a.def.id < b.def.id ? -1 : 1))
    .map((r) => r.def);
  const chosen: QuestDef[] = [];
  for (const def of ranked) {
    if (chosen.length < amount && !chosen.some((c) => c.goto === def.goto)) chosen.push(def);
  }
  for (const def of ranked) if (chosen.length < amount && !chosen.includes(def)) chosen.push(def);
  return chosen.map((def) => ({
    id: def.id, claimed: false, start: def.objectives.map((o) => (o.delta ? getMetric(state, o.metric) : 0)), targets: challengeTargets(state, def),
  }));
}

/** Zahlt erfüllte, aber nicht abgeholte Aufgaben aus, bevor sie ersetzt werden. */
function settle(state: GameState, list: readonly ChallengeEntry[]): void {
  for (const entry of list) {
    const def = QUEST_MAP[entry.id];
    if (!def) continue;
    if (!entry.claimed && questProgress(state, entry).done) {
      payOut(state, def);
      emit({ type: 'notice', text: `Belohnung für „${def.name}“ wurde gutgeschrieben`, tone: 'good', icon: 'ui:gift' });
    }
    delete state.counters[readyKey(entry.id)];
  }
}

/**
 * Von der Laufzeit mit echten Kalenderschlüsseln aufzurufen (z. B. „2026-05-17“ und „2026-W20“).
 * Gleiche Schlüssel ändern nichts. Rückgabe: wahr, wenn neue Aufgaben ausgelost wurden.
 */
export function refreshChallenges(state: GameState, dayKey: string, weekKey: string): boolean {
  const q = state.quests;
  let changed = false;
  if (q.dailyKey !== dayKey) {
    settle(state, q.daily);
    q.daily = draw(state, DAILY_QUESTS, `d:${dayKey}`, QUEST.dailyCount);
    q.dailyKey = dayKey;
    changed = true;
  }
  if (q.weeklyKey !== weekKey) {
    settle(state, q.weekly);
    q.weekly = draw(state, WEEKLY_QUESTS, `w:${weekKey}`, QUEST.weeklyCount);
    q.weeklyKey = weekKey;
    changed = true;
  }
  return changed;
}

export function claimChallenge(state: GameState, kind: ChallengeKind, index: number): ActionResult<ClaimedReward> {
  const entry = state.quests[kind][index];
  const def = entry && QUEST_MAP[entry.id];
  if (!entry || !def) return fail('Diese Aufgabe gibt es nicht mehr');
  if (entry.claimed) return fail('Belohnung bereits abgeholt');
  if (!questProgress(state, entry).done) return fail('Die Aufgabe ist noch nicht erfüllt');
  entry.claimed = true;
  return { ok: true, value: payOut(state, def) };
}

// ───────────────────────────── Errungenschaften ─────────────────────────────

/** Höchste je erreichte Stufe; liegt in den dynastieübergreifenden Zählern und geht nie verloren. */
const achievedKey = (id: string): string => `achieved.${id}`;
const claimedTier = (state: GameState, def: AchievementDef): number => Math.min(def.tiers.length, state.quests.achievements[def.id] ?? 0);
const reachedTier = (state: GameState, def: AchievementDef): number =>
  Math.min(def.tiers.length, Math.max(claimedTier(state, def), state.lifetime[achievedKey(def.id)] ?? 0));

function liveTier(state: GameState, def: AchievementDef, from: number): number {
  if (from >= def.tiers.length) return from;
  const value = getMetric(state, def.metric);
  let tier = from;
  while (tier < def.tiers.length && value + EPS >= (def.tiers[tier] ?? Infinity)) tier++;
  return tier;
}

export interface AchievementStatus {
  def: AchievementDef;
  /** Bereits beanspruchte Stufen. */
  claimed: number;
  /** Erreichte Stufen. */
  reached: number;
  claimable: boolean;
  /** Aktueller Wert und nächstes Ziel (bei Vollendung das letzte). */
  value: number;
  target: number;
  complete: boolean;
  /** Beschreibung mit eingesetztem Ziel. */
  text: string;
}

function statusOf(state: GameState, def: AchievementDef): AchievementStatus {
  const claimed = claimedTier(state, def);
  const reached = liveTier(state, def, reachedTier(state, def));
  const target = def.tiers[Math.min(claimed, def.tiers.length - 1)] ?? 0;
  const value = Math.max(0, Math.floor(getMetric(state, def.metric) + EPS));
  return {
    def, claimed, reached, target, claimable: reached > claimed, value: reached > claimed ? Math.max(value, target) : value,
    complete: claimed >= def.tiers.length, text: def.description.replace('{n}', target.toLocaleString('de-DE')),
  };
}

export const achievementStatus = (state: GameState): AchievementStatus[] => ACHIEVEMENTS.map((def) => statusOf(state, def));

/** Beansprucht die nächste erreichte Stufe und schaltet deren dauerhaften Bonus frei. */
export function claimAchievement(state: GameState, id: string): ActionResult<{ tier: number }> {
  const def = ACHIEVEMENT_MAP[id];
  if (!def) return fail('Unbekannte Errungenschaft');
  const claimed = claimedTier(state, def);
  if (claimed >= def.tiers.length) return fail('Bereits vollständig errungen');
  const reached = liveTier(state, def, reachedTier(state, def));
  if (reached <= claimed) return fail('Dieses Ziel ist noch nicht erreicht');
  const before = reachedTier(state, def);
  state.lifetime[achievedKey(id)] = reached;
  for (let tier = before + 1; tier <= reached; tier++) emit({ type: 'achievement', id, tier });
  state.quests.achievements[id] = claimed + 1;
  touch(state);
  addLog(state, 'ui:trophy', `Errungenschaft: ${def.name} (Stufe ${claimed + 1})`, 'good');
  return { ok: true, value: { tier: claimed + 1 } };
}

// ───────────────────────────── Übersicht ─────────────────────────────

/** Anzahl abholbereiter Belohnungen (für Hinweispunkte in der Oberfläche). */
export function claimableCount(state: GameState): number {
  const q = state.quests;
  const ready = (list: readonly ActiveQuest[]) => list.filter((a) => questProgress(state, a).done).length;
  const achievements = ACHIEVEMENTS.filter((def) => liveTier(state, def, reachedTier(state, def)) > claimedTier(state, def)).length;
  return ready(q.active) + ready(q.daily.filter((c) => !c.claimed)) + ready(q.weekly.filter((c) => !c.claimed)) + achievements;
}
