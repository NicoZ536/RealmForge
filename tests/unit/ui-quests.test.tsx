// @vitest-environment jsdom
import { act as flush, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS } from '@/game/data/achievements';
import { BUILDING_MAP, BUILDINGS } from '@/game/data/buildings';
import { MAIN_QUESTS, QUEST_MAP, QUESTS } from '@/game/data/quests';
import { WONDER_IDS, WONDER_MAP } from '@/game/data/wonders';
import { touch } from '@/game/engine/derived';
import { capacity } from '@/game/engine/resources';
import { createGame } from '@/game/engine/state';
import { spawnEvent } from '@/game/systems/events';
import { questProgress, questReward, refreshChallenges } from '@/game/systems/quests';
import { wonderStageCost, wonderStageDuration } from '@/game/systems/wonders';
import type { Building, BuildingTypeId, GameState, ResourceId } from '@/game/types';
import { hasIcon } from '@/gfx/icons';
import { game, ui } from '@/store';
import { session } from '@/store/session';
import { EventDialog } from '@/ui/dialogs/EventDialog';
import { producersOf } from '@/ui/kingdom/logic';
import {
  ACHIEVEMENT_GROUPS, achievementText, claimAll, costText, isWasteful, metricIcon, metricJump, questJump, readyCounts, rewardLoss, UNGROUPED, untilNextDay, untilNextWeek,
} from '@/ui/quests/logic';
import { QuestsSheet } from '@/ui/sheets/QuestsSheet';
import { WondersSheet } from '@/ui/sheets/WondersSheet';
import { makeDemo } from '../support/demo';
import { crispScale } from '@/ui/wonders/WonderScene';
import { defaultWonder, siteConditions, stageCost, stageDuration, storageGaps, wonderEffects } from '@/ui/wonders/logic';

const fresh = (): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 7, now: 0 });
const quest = (id: string) => ({ id, start: QUEST_MAP[id]!.objectives.map(() => 0), targets: [] });
const jumpOf = (state: GameState, id: string) => questJump(state, QUEST_MAP[id]!, questProgress(state, quest(id)));

const add = (state: GameState, type: BuildingTypeId): Building => {
  const b: Building = { ...structuredClone(state.buildings[0]!), uid: state.nextId++, type, level: 1, buildLeft: 0, recipe: BUILDING_MAP[type].recipes?.[0] ?? null };
  state.buildings.push(b);
  touch(state);
  return b;
};

describe('Symbole und Gruppen', () => {
  it('kennt für jede Aufgabe und Errungenschaft ein vorhandenes Symbol', () => {
    const metrics = [...QUESTS.flatMap((q) => q.objectives.map((o) => o.metric)), ...ACHIEVEMENTS.map((a) => a.metric)];
    expect(metrics.filter((m) => !hasIcon(metricIcon(m) ?? ''))).toEqual([]);
  });

  it('ordnet jede Errungenschaft genau einer Gruppe zu', () => {
    const members = ACHIEVEMENT_GROUPS.flatMap((g) => g.members);
    expect(UNGROUPED).toEqual([]);
    expect([...members].sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
    expect(ACHIEVEMENT_GROUPS.filter((g) => !hasIcon(g.icon))).toEqual([]);
  });

  it('beugt die Einzahl', () => {
    expect(achievementText('Erkunde 1 Regionen.')).toBe('Erkunde eine Region.');
    expect(achievementText('Erkunde 11 Regionen.')).toBe('Erkunde 11 Regionen.');
    expect(achievementText('Begründe 1 Mal eine neue Dynastie.')).toBe('Begründe 1 Mal eine neue Dynastie.');
  });
});

describe('Hinführung', () => {
  it('öffnet das genaue Blatt zum offenen Ziel', () => {
    const s = fresh();
    const hall = s.buildings.find((b) => b.type === 'townhall')!;
    expect(jumpOf(s, 'm_first_wood').sheet).toEqual({ name: 'gather', params: { id: 'wood' } });
    expect(jumpOf(s, 'm_lumberjack')).toMatchObject({ target: 'build', sheet: { name: 'build', params: { type: 'lumberjack' } } });
    expect(jumpOf(s, 'm_townhall2').sheet).toEqual({ name: 'building', params: { uid: hall.uid } });
    expect(jumpOf(s, 'm_stewardship').sheet).toEqual({ name: 'tech', params: { tech: 'stewardship' } });
    // Ein Betrieb für die gefragte Ware fehlt noch: erst bauen, dann dorthin.
    expect(jumpOf(s, 'm_workers').sheet).toEqual({ name: 'build', params: { type: 'lumberjack' } });
    const camp = add(s, 'lumberjack');
    expect(jumpOf(s, 'm_workers').sheet).toEqual({ name: 'building', params: { uid: camp.uid } });
  });

  it('führt bei Herstellungs-, Fest- und Ausbildungszielen zur Handlung statt ins Baumenü', () => {
    const s = makeDemo(fresh(), 6);
    for (const { id: type, region } of BUILDINGS) if (!region && !s.buildings.some((b) => b.type === type)) add(s, type);
    let checked = 0;
    for (const q of QUESTS) for (const { metric } of q.objectives) {
      if (/^(building|tech|pop|popCap)/.test(metric)) continue;
      const jump = metricJump(s, metric) ?? { target: q.goto };
      expect(['build', 'research'], `${q.id}: ${metric}`).not.toContain(jump.target);
      if (metric.startsWith('counter.produced.')) {
        const { sheet } = metricJump(s, metric)!;
        const made = s.buildings.find((b) => sheet?.name === 'building' && b.uid === sheet.params.uid)!;
        expect(producersOf(metric.slice('counter.produced.'.length) as ResourceId), q.id).toContain(made.type);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('bevorzugt den Betrieb, um den es der Aufgabe geht, und zeigt das Volksfest', () => {
    const s = fresh();
    const mill = add(s, 'sawmill');
    const def = QUEST_MAP.m_sawmill!;
    const progress = questProgress(s, quest('m_sawmill'));
    progress.objectives.forEach((o, i) => { o.done = def.objectives[i]!.metric.startsWith('building.'); });
    expect(questJump(s, def, progress).sheet).toEqual({ name: 'building', params: { uid: mill.uid } });
    expect(metricJump(s, 'counter.festivals')).toMatchObject({ target: 'population', tab: 'overview', params: { focus: 'festival' } });
    expect(metricJump(s, 'counter.trained')).toMatchObject({ target: 'population', tab: 'professions' });
  });

  it('führt nach dem ersten erfüllten Ziel zum nächsten', () => {
    const s = fresh();
    s.counters['gathered.stone'] = 999;
    expect(jumpOf(s, 'm_clay').sheet).toEqual({ name: 'gather', params: { id: 'clay' } });
  });

  it('nennt für jede Aufgabe ein Ziel', () => {
    const s = fresh();
    for (const q of QUESTS) expect(jumpOf(s, q.id).label, q.id).not.toBe('');
  });
});

describe('Belohnungen', () => {
  it('zeigt, was nicht ins Lager passt, und erkennt spürbare Verluste', () => {
    const s = fresh();
    s.resources.wood = capacity(s, 'wood') - 95;
    expect(rewardLoss(s, { wood: 100 })).toEqual({ wood: 5 });
    expect(isWasteful(s, { wood: 100 })).toBe(false);
    expect(isWasteful(s, { wood: 150 })).toBe(true);
    expect(rewardLoss(s, { stone: 1 })).toEqual({});
    expect(costText({ wood: 1200, stone: 5, gold: 2 })).toBe('1.200 Holz, 5 Stein und 2 Gold');
  });

  it('sammelt samt bereits erfüllter Folgeaufgaben ein und lässt liegen, was verfallen würde', () => {
    const s = fresh();
    refreshChallenges(s, '2026-05-17', '2026-W20');
    s.counters['gathered.wood'] = 25;
    s.counters[`questReady.${s.quests.daily[0]!.id}`] = 1;
    for (const res of Object.keys(questReward(s, s.quests.daily[0]!.id).resources)) s.resources[res as 'gold'] = capacity(s, res as 'gold');
    s.resources.wood = 0;
    if (!isWasteful(s, questReward(s, s.quests.daily[0]!.id).resources)) s.resources.gold = capacity(s, 'gold');
    const before = readyCounts(s);
    expect(before).toMatchObject({ active: 1, daily: 1 });
    const result = claimAll(s);
    expect(result.ok && result.value.count).toBe(before.fitting);
    expect(s.quests.done).toContain(MAIN_QUESTS[0]!.id);
    if (result.ok) expect(result.value.skipped).toBe(before.total - before.fitting);
  });

  it('meldet, wenn nichts bereitliegt', () => {
    expect(claimAll(fresh())).toMatchObject({ ok: false });
  });
});

describe('Restzeiten', () => {
  it('zählt bis Mitternacht und bis Montag', () => {
    const wednesday = new Date(2026, 4, 20, 22, 30);
    expect(untilNextDay(wednesday)).toBe(5400);
    expect(untilNextWeek(wednesday)).toBe(4 * 86_400 + 5400);
    expect(untilNextWeek(new Date(2026, 4, 18, 0, 0))).toBe(7 * 86_400);
    expect(untilNextWeek(new Date(2026, 4, 24, 23, 0))).toBe(3600);
  });
});

describe('Weltwunder', () => {
  it('rechnet Etappenkosten und Dauer wie das Spielsystem', () => {
    const s = fresh();
    for (const id of WONDER_IDS) for (let i = 0; i < 5; i++) {
      s.wonders[id].stage = i;
      touch(s);
      expect(stageCost(s, id, i)).toEqual(wonderStageCost(s, id));
      expect(stageDuration(s, id, i)).toBeCloseTo(wonderStageDuration(s, id));
    }
  });

  it('fasst Wirkungen zusammen, nennt Bedingungen und Lagergrenzen', () => {
    const s = fresh();
    expect(wonderEffects(s)).toEqual([]);
    s.wonders.world_tree.stage = 5;
    expect(wonderEffects(s).find((e) => e.mod === 'prod.all')?.add).toBeCloseTo(WONDER_MAP.world_tree.stages.flatMap((st) => st.effects).filter((e) => e.mod === 'prod.all').reduce((n, e) => n + e.add, 0));
    expect(siteConditions(s).every((c) => !c.met && c.text.length > 3)).toBe(true);
    expect(storageGaps(s, { stone: 1e9 })[0]).toMatchObject({ res: 'stone' });
    expect(defaultWonder(s)).toBe('lighthouse');
    s.wonders.sky_cathedral.buildLeft = 10;
    expect(defaultWonder(s)).toBe('sky_cathedral');
  });

  it('wählt nur Maßstäbe mit ganzen Gerätepixeln', () => {
    expect(crispScale(250, 165, 3)).toBeCloseTo(4 / 3);
    expect(crispScale(250, 165, 2)).toBe(1.5);
    expect(crispScale(100, 165, 1)).toBe(1);
  });
});

describe('Oberfläche', () => {
  let state: GameState;
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    Element.prototype.scrollIntoView = () => {};
    Element.prototype.scrollTo = () => {};
    HTMLCanvasElement.prototype.getContext = () => null;
    expect((await session.newGame(1, { kingdomName: 'Testreich', rulerName: 'Ada' })).ok).toBe(true);
    state = game.getState();
  });
  afterEach(async () => {
    cleanup();
    await session.exitToMenu();
    vi.unstubAllGlobals();
  });

  it('holt eine Belohnung ab und zeigt die nächste Hauptaufgabe', async () => {
    state.counters['gathered.wood'] = 25;
    render(<QuestsSheet onClose={() => {}} />);
    const main = MAIN_QUESTS[0]!;
    screen.getByText(main.name);
    await flush(async () => { fireEvent.click(screen.getByText('Belohnung einsammeln')); });
    expect(state.quests.done).toEqual([main.id]);
    screen.getByText(MAIN_QUESTS[1]!.name);
    screen.getByText('Erfüllt');
  });

  it('fragt bei vollem Lager nach und lässt die Belohnung bei „Noch warten“ liegen', async () => {
    state.counters['gathered.wood'] = 25;
    state.resources.wood = capacity(state, 'wood');
    render(<QuestsSheet onClose={() => {}} />);
    await flush(async () => { fireEvent.click(screen.getByText('Belohnung einsammeln')); });
    const dialog = ui.get().dialogs[0]!;
    expect(dialog.kind).toBe('confirm');
    expect(state.quests.done).toEqual([]);
  });

  it('verspricht keine neuen Bitten, wenn alle Aufgaben erfüllt sind', () => {
    state.quests.active = [];
    const { unmount } = render(<QuestsSheet onClose={() => {}} />);
    screen.getByText(/^Gerade hat niemand eine Bitte/);
    unmount();
    state.quests.done = QUESTS.filter((q) => q.category === 'main' || q.category === 'side').map((q) => q.id);
    render(<QuestsSheet onClose={() => {}} />);
    screen.getByText('Deine Geschichte ist geschrieben');
    screen.getByText(/^Du hast jede Bitte erfüllt/);
  });

  it('entscheidet ein Ereignis erst nach Bestätigung und zeigt die Folgen', () => {
    const uid = spawnEvent(state, 'new_settlers')!;
    const onClose = vi.fn();
    render(<EventDialog uid={uid} onClose={onClose} />);
    const [first] = screen.getAllByRole('radio');
    fireEvent.click(first!);
    expect(state.events.pending).toHaveLength(1);
    fireEvent.click(screen.getByText('So sei es'));
    expect(state.events.pending).toHaveLength(0);
    screen.getByText('Folgen');
    fireEvent.click(screen.getByText('Weiter'));
    expect(onClose).toHaveBeenCalled();
  });

  it('zeigt einen Pfeil, solange unter dem Rand noch Entscheidungen liegen', () => {
    let report: (list: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof report) { report = cb; } observe() {} disconnect() {} });
    render(<EventDialog uid={spawnEvent(state, 'new_settlers')!} onClose={() => {}} />);
    expect(screen.queryByRole('button', { name: /Weitere Entscheidungen/ })).toBeNull();
    flush(() => report([{ isIntersecting: false }]));
    screen.getByRole('button', { name: /Weitere Entscheidungen/ });
    flush(() => report([{ isIntersecting: true }]));
    expect(screen.queryByRole('button', { name: /Weitere Entscheidungen/ })).toBeNull();
  });

  it('beugt „passt“ nach der Menge, die noch ins Lager geht', () => {
    const uid = spawnEvent(state, 'new_settlers')!;
    state.resources.gold = capacity(state, 'gold') - 1;
    const { unmount } = render(<EventDialog uid={uid} onClose={() => {}} />);
    screen.getByText(/nur 1 passt ins Lager/);
    unmount();
    state.resources.gold = capacity(state, 'gold') - 2;
    render(<EventDialog uid={uid} onClose={() => {}} />);
    screen.getByText(/nur 2 passen ins Lager/);
  });

  it('schließt sich, wenn das Ereignis schon vorüber ist', () => {
    const onClose = vi.fn();
    render(<EventDialog uid={9999} onClose={onClose} />);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('nennt vor der Freischaltung die Bedingungen des Bauplatzes', () => {
    render(<WondersSheet onClose={() => {}} />);
    screen.getByText('Zuerst: der Bauplatz');
    for (const c of siteConditions(state)) screen.getByText(c.text);
    expect(screen.queryByText('Bauplatz wählen')).toBeNull();
  });
});
