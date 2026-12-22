import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENT_MAP } from '@/game/data/achievements';
import { QUEST } from '@/game/data/balance-quests';
import { MAIN_QUESTS, QUEST_MAP } from '@/game/data/quests';
import { TECHS } from '@/game/data/techs';
import { mod, touch } from '@/game/engine/derived';
import { count } from '@/game/engine/resources';
import { setSignalSink } from '@/game/engine/signals';
import { simulate } from '@/game/engine/simulate';
import { createGame } from '@/game/engine/state';
import { gather } from '@/game/systems/gathering';
import {
  achievementStatus, activeQuests, claimableCount, claimAchievement, claimChallenge, claimQuest, mainQuest, questProgress, questReward,
  refreshChallenges, tickQuests,
} from '@/game/systems/quests';
import type { GameSignal, GameState } from '@/game/types';

const newGame = (seed = 7): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });
const check = (state: GameState): void => {
  state.time += QUEST.checkInterval - (state.time % QUEST.checkInterval);
  tickQuests(state, 1);
};

let signals: GameSignal[] = [];
beforeEach(() => {
  signals = [];
  setSignalSink((s) => signals.push(s));
});
afterEach(() => void setSignalSink(null));
const seen = (type: GameSignal['type']) => signals.filter((s) => s.type === type);

/** Markiert die Hauptkette bis vor `id` als erledigt. */
function jumpTo(state: GameState, id: string): void {
  state.quests.done = MAIN_QUESTS.slice(0, MAIN_QUESTS.findIndex((q) => q.id === id)).map((q) => q.id);
  state.quests.active = [];
  check(state);
}

/** Zielwert einer Tagesaufgabe, sobald sie zum ersten Mal ausgelost wird. */
const targetAt = (age: GameState['age'], tool: number, id: string): number => {
  const state = newGame();
  state.age = age;
  state.gather.tools.wood = tool;
  touch(state);
  for (let d = 1; d < 400; d++) {
    refreshChallenges(state, `tag-${d}`, 'w');
    const hit = state.quests.daily.find((c) => c.id === id);
    if (hit) return hit.targets[0]!;
  }
  throw new Error('nie ausgelost');
};

const playBriefly = (): GameState => {
  const state = newGame();
  refreshChallenges(state, 'tag-1', 'woche-1');
  for (let i = 0; i < 40; i++) gather(state, 'wood');
  simulate(state, 600);
  return state;
};

describe('Hauptquests', () => {
  it('beginnt mit dem ersten Holz und rückt nach dem Abholen weiter', () => {
    const state = newGame();
    expect(mainQuest(state)?.def.id).toBe('m_first_wood');
    expect(claimQuest(state, 'm_first_wood').ok).toBe(false);
    while ((state.counters['gathered.wood'] ?? 0) < 20) gather(state, 'wood');
    check(state);
    check(state);
    expect(seen('questReady')).toEqual([{ type: 'questReady', quest: 'm_first_wood' }]);
    expect(claimableCount(state)).toBe(1);

    const wood = state.resources.wood;
    const preview = questReward(state, 'm_first_wood');
    const result = claimQuest(state, 'm_first_wood');
    expect(result).toEqual({ ok: true, value: preview });
    expect(state.resources.wood).toBe(wood + 20);
    expect(state.xp).toBeGreaterThan(0);
    expect(seen('questDone')).toHaveLength(1);
    expect(state.counters.questsDone).toBe(1);
    expect(mainQuest(state)?.def.id).toBe('m_lumberjack');

    const before = JSON.stringify(state);
    expect(claimQuest(state, 'm_first_wood').ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('zählt absolute Ziele auch dann, wenn sie vorher erledigt wurden', () => {
    const state = newGame();
    count(state, 'gathered.wood', 20);
    count(state, 'toolUpgrades', 1);
    expect(claimQuest(state, 'm_first_wood').ok).toBe(true);
    jumpTo(state, 'm_tool');
    expect(mainQuest(state)?.progress.done).toBe(true);
    expect(claimQuest(state, 'm_tool').ok).toBe(true);
  });

  it('lässt eine erfüllte Aufgabe abholbereit, auch wenn der Wert danach sinkt', () => {
    const state = newGame();
    jumpTo(state, 'm_woodhouses');
    const template = state.buildings[1]!;
    state.buildings.push({ ...template, uid: 50, type: 'woodhouse' }, { ...template, uid: 51, type: 'woodhouse' });
    state.population.total = 45;
    touch(state);
    check(state);
    expect(mainQuest(state)?.progress.done).toBe(true);
    state.population.total = 10;
    check(state);
    expect(mainQuest(state)?.progress).toEqual({ done: true, objectives: expect.arrayContaining([expect.objectContaining({ value: 40, target: 40, done: true })]) });
    expect(claimQuest(state, 'm_woodhouses').ok).toBe(true);
    expect(seen('questReady')).toHaveLength(1);
  });

  it('lässt sich lückenlos bis zum Ende durchlaufen und hört dann auf', () => {
    const state = newGame();
    for (const quest of MAIN_QUESTS) {
      expect(mainQuest(state)?.def.id).toBe(quest.id);
      state.counters[`questReady.${quest.id}`] = 1;
      expect(claimQuest(state, quest.id).ok, quest.id).toBe(true);
    }
    expect(mainQuest(state)).toBeNull();
    expect(Object.keys(state.counters).filter((k) => k.startsWith('questReady.m_'))).toEqual([]);
  });

  it('prüft nur im vorgesehenen Takt und übersteht unbekannte IDs aus alten Spielständen', () => {
    const state = newGame();
    count(state, 'gathered.wood', 20);
    state.quests.active.push({ id: 'gibt_es_nicht', start: [], targets: [] });
    state.time = 1;
    tickQuests(state, 1);
    expect(seen('questReady')).toHaveLength(0);
    state.time = QUEST.checkInterval;
    tickQuests(state, 1);
    expect(seen('questReady')).toHaveLength(1);
    expect(state.quests.active.map((a) => a.id)).toEqual(['m_first_wood']);
  });
});

describe('Nebenquests', () => {
  it('erscheinen erst mit erfüllten Bedingungen, zählen Delta-Ziele ab Annahme und bleiben auf vier begrenzt', () => {
    const state = newGame();
    check(state);
    expect(activeQuests(state)).toHaveLength(1);

    count(state, 'cheered', 10);
    state.age = 1;
    state.population.total = 40;
    const template = state.buildings[1]!;
    state.buildings.push({ ...template, uid: 60, type: 'sawmill' });
    touch(state);
    check(state);
    const cheer = activeQuests(state).find((q) => q.def.id === 's_cheer');
    expect(cheer?.progress.objectives[0]).toMatchObject({ value: 0, target: 4, done: false });
    count(state, 'cheered', 3);
    expect(questProgress(state, cheer!.active).objectives[0]?.value).toBe(3);
    expect(claimQuest(state, 's_cheer').ok).toBe(false);
    count(state, 'cheered', 1);
    expect(claimQuest(state, 's_cheer').ok).toBe(true);
    expect(state.quests.active.some((a) => a.id === 's_cheer')).toBe(false);

    state.buildings.push(...(['market', 'warehouse', 'chapel', 'hut', 'farm'] as const).map((type, i) => ({ ...template, uid: 70 + i, type })));
    touch(state);
    check(state);
    expect(activeQuests(state).filter((q) => q.def.category === 'side')).toHaveLength(QUEST.maxSideActive);
    expect(activeQuests(state)[0]?.def.category).toBe('main');
  });
});

describe('Tages- und Wochenaufgaben', () => {
  it('werden reproduzierbar ausgelost und nur bei neuem Schlüssel ersetzt', () => {
    const a = newGame(), b = newGame();
    expect(refreshChallenges(a, '2026-05-17', '2026-W20')).toBe(true);
    refreshChallenges(b, '2026-05-17', '2026-W20');
    expect(a.quests).toEqual(b.quests);
    expect(a.quests.daily).toHaveLength(QUEST.dailyCount);
    expect(a.quests.weekly).toHaveLength(QUEST.weeklyCount);
    expect(new Set(a.quests.daily.map((d) => d.id)).size).toBe(QUEST.dailyCount);

    const snapshot = JSON.stringify(a);
    expect(refreshChallenges(a, '2026-05-17', '2026-W20')).toBe(false);
    expect(JSON.stringify(a)).toBe(snapshot);

    const picks = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const state = newGame();
      refreshChallenges(state, `2026-02-${String(d).padStart(2, '0')}`, '2026-W05');
      picks.add(state.quests.daily.map((q) => q.id).sort().join());
    }
    expect(picks.size).toBeGreaterThan(8);
    expect(a.rng).toBe(newGame().rng);
  });

  it('passen zum Zeitalter und wachsen mit dem Reich', () => {
    for (let age = 0; age <= 6; age++) {
      const state = newGame();
      state.age = age as GameState['age'];
      touch(state);
      for (let d = 1; d <= 20; d++) {
        refreshChallenges(state, `tag-${d}`, `woche-${d}`);
        for (const c of [...state.quests.daily, ...state.quests.weekly]) {
          const min = QUEST_MAP[c.id]?.requires?.find((r) => r.metric === 'age')?.min ?? 0;
          expect(min, c.id).toBeLessThanOrEqual(age);
          expect(c.targets.every((t) => Number.isFinite(t) && t >= 1), c.id).toBe(true);
        }
      }
    }
    expect(targetAt(5, 0, 'd_spend')).toBeGreaterThan(targetAt(1, 0, 'd_spend') * 100);
    expect(targetAt(0, 1, 'd_wood')).toBeGreaterThan(targetAt(0, 0, 'd_wood'));
  });

  it('lassen sich genau einmal abholen', () => {
    const state = newGame();
    count(state, 'taps', 500);
    refreshChallenges(state, 'tag-1', 'woche-1');
    for (const [i, c] of state.quests.daily.entries()) {
      expect(questProgress(state, c).done, c.id).toBe(false);
      expect(claimChallenge(state, 'daily', i).ok).toBe(false);
      count(state, QUEST_MAP[c.id]!.objectives[0]!.metric.slice('counter.'.length), c.targets[0]);
    }
    check(state);
    expect(seen('questReady').filter((s) => 'quest' in s && s.quest.startsWith('d_'))).toHaveLength(3);
    const xp = state.xp;
    expect(claimChallenge(state, 'daily', 0).ok).toBe(true);
    expect(state.xp !== xp || state.level > 1).toBe(true);
    expect(claimChallenge(state, 'daily', 0)).toMatchObject({ ok: false });
    expect(claimChallenge(state, 'daily', 9)).toMatchObject({ ok: false });
    check(state);
    expect(seen('questReady').filter((s) => 'quest' in s && s.quest.startsWith('d_'))).toHaveLength(3);
  });

  it('zahlen erfüllte, nicht abgeholte Belohnungen beim Tageswechsel aus', () => {
    const state = newGame();
    refreshChallenges(state, 'tag-1', 'woche-1');
    const entry = state.quests.daily[1]!;
    count(state, QUEST_MAP[entry.id]!.objectives[0]!.metric.slice('counter.'.length), entry.targets[0]);
    const gold = state.resources.gold;
    refreshChallenges(state, 'tag-2', 'woche-1');
    expect(state.counters.questsDone).toBe(1);
    expect(state.resources.gold).toBeGreaterThan(gold);
    expect(state.quests.daily.every((c) => !c.claimed)).toBe(true);
    expect(Object.keys(state.counters).some((k) => k.startsWith('questReady.d_'))).toBe(false);
  });
});

describe('Errungenschaften', () => {
  it('melden jede Stufe einmal, geben dauerhafte Boni und gehen nicht verloren', () => {
    const state = newGame();
    count(state, 'gathered.wood', 6000);
    check(state);
    check(state);
    expect(seen('achievement').filter((s) => 'id' in s && s.id === 'hands_wood')).toHaveLength(2);
    expect(achievementStatus(state).find((a) => a.def.id === 'hands_wood')).toMatchObject({ claimed: 0, reached: 2, claimable: true, target: 250 });

    expect(mod(state, 'gather.wood')).toBe(0);
    expect(claimAchievement(state, 'hands_wood')).toEqual({ ok: true, value: { tier: 1 } });
    expect(mod(state, 'gather.wood')).toBeCloseTo(ACHIEVEMENT_MAP.hands_wood!.effectsPerTier[0]!.add);
    expect(claimAchievement(state, 'hands_wood').ok).toBe(true);
    expect(claimAchievement(state, 'hands_wood').ok).toBe(false);
    expect(mod(state, 'gather.wood')).toBeCloseTo(0.2);
    expect(claimAchievement(state, 'unbekannt').ok).toBe(false);
  });

  it('bewahren erreichte Stufen auch bei sinkenden Werten und über Dynastien hinweg', () => {
    const state = newGame();
    state.population.total = 130;
    check(state);
    const next = newGame(8);
    next.lifetime = { ...state.lifetime };
    next.quests.achievements = { ...state.quests.achievements };
    check(next);
    expect(claimAchievement(next, 'population').ok).toBe(true);
    expect(claimAchievement(next, 'population').ok).toBe(true);
    expect(claimAchievement(next, 'population').ok).toBe(false);
  });

  it('lassen sich vollständig abschließen', () => {
    const state = newGame();
    state.research.done = TECHS.map((t) => t.id);
    touch(state);
    for (let i = 0; i < 4; i++) expect(claimAchievement(state, 'scholar_king').ok).toBe(true);
    expect(claimAchievement(state, 'scholar_king')).toMatchObject({ ok: false });
    expect(achievementStatus(state).find((a) => a.def.id === 'scholar_king')).toMatchObject({ complete: true, claimable: false });
  });
});

describe('Simulation', () => {
  it('bleibt mit Quests deterministisch und als JSON speicherbar', () => {
    const a = playBriefly(), b = playBriefly();
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
});
