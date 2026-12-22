// @vitest-environment jsdom
import { act as step, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Statt der Zeichenfläche nur ein Protokoll dessen, was der Bildschirm ihr aufträgt. */
const scene = vi.hoisted(() => ({
  selected: null as number | null, quiet: false, mood: {} as Record<string, boolean>, options: {} as Record<string, (...args: unknown[]) => unknown>,
}));
vi.mock('../../src/gfx/scene/KingdomScene', () => ({
  KingdomScene: class {
    constructor(_canvas: unknown, options: typeof scene.options) { scene.options = options; }
    setSelected(uid: number | null) { scene.selected = uid; }
    setQuiet(quiet: boolean) { scene.quiet = quiet; }
    setMood(mood: Record<string, boolean>) { scene.mood = mood; }
    start() {}
    stop() {}
    destroy() {}
    setTimeOfDay() {}
    setInsets() {}
    endPlacement() {}
    focusBuilding() {}
    burst() {}
    screenOf() { return null; }
    getPlacement() { return null; }
  },
}));

import { PRESTIGE } from '../../src/game/data/balance-prestige';
import { EVENTS } from '../../src/game/data/events';
import { QUESTS } from '../../src/game/data/quests';
import { createGame } from '../../src/game/engine/state';
import { inTerritory } from '../../src/game/engine/world';
import { addEffect } from '../../src/game/engine/effects';
import { placeBuilding, tickConstruction } from '../../src/game/systems/buildings';
import { buyablePerks } from '../../src/game/systems/prestige';
import { siteWonder, wondersBeyond } from '../../src/game/systems/wonders';
import type { AgeIndex, EventDef, GameState } from '../../src/game/types';
import { Particles } from '../../src/gfx/particles';
import { MONUMENT_PLACES, MONUMENT_SIZE, monumentsOf } from '../../src/gfx/scene/monuments';
import { MoodLayer } from '../../src/gfx/scene/mood';
import { closeDialog, closeSheet, openScreen, openSheet, session, setTab, settings, toast, ui } from '../../src/store';
import { game, setGame } from '../../src/store/game';
import { presentSignal } from '../../src/store/signals';
import { pushDialog, resetUi } from '../../src/store/ui';
import { createMoodWatch } from '../../src/ui/kingdom/mood';
import { RealmButtons } from '../../src/ui/kingdom/RealmButtons';
import { runningOnBuilding, runningOnResource } from '../../src/ui/kingdom/running';
import { calm, Dialog, followMotion, Sheet, Tabs } from '../../src/ui/kit';
import { saveAndTell } from '../../src/ui/menu/save';
import { KingdomScreen } from '../../src/ui/screens/KingdomScreen';
import { EffectsSheet } from '../../src/ui/sheets/EffectsSheet';
import { PrestigeSheet } from '../../src/ui/sheets/PrestigeSheet';
import { SettingsSheet } from '../../src/ui/sheets/SettingsSheet';
import { Toasts } from '../../src/ui/shell/Toasts';
import { short, tight } from '../../src/utils/format';
import { makeDemo } from '../support/demo';

vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });

const fresh = (age: AgeIndex = 0): GameState => {
  const s = createGame({ kingdomName: 'Falkenau', rulerName: 'Mathilda', seed: 7, now: 1 });
  if (age > 0) makeDemo(s, age);
  return s;
};
const use = (s: GameState): GameState => { setGame(s); return s; };
const texts = () => ui.get().toasts.map((t) => t.text);
const publish = () => step(() => game.publish());

beforeEach(() => { vi.useFakeTimers(); resetUi(); use(fresh()); });
afterEach(() => {
  cleanup();
  resetUi();
  setGame(null);
  vi.useRealTimers();
  document.documentElement.className = '';
});

describe('Vermächtnis nach der Gründung', () => {
  it('bleibt im ersten Zeitalter erreichbar und nennt die Zahl käuflicher Vermächtnisse', () => {
    const s = game.getState();
    const view = render(<RealmButtons />);
    expect(screen.queryByTestId('prestige-button')).toBeNull();
    s.prestige.count = 1;
    s.prestige.points = PRESTIGE.minAge + 5;
    publish();
    const perks = buyablePerks(s);
    expect(perks).toBeGreaterThan(0);
    expect(screen.getByTestId('prestige-button').getAttribute('aria-label')).toContain(String(perks));
    view.unmount();
    render(<PrestigeSheet onClose={() => undefined} />);
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('Vermächtnis');
  });
});

describe('Meldungen', () => {
  it('warten hinter einem Dialog, ohne abzulaufen; nur dringende erscheinen sofort', () => {
    render(<Toasts />);
    const id = pushDialog({ kind: 'levelUp', level: 2, from: 1 });
    step(() => { toast('Sägewerk ist fertig'); toast('Zu wenig Holz', { urgent: true }); });
    expect(screen.getByRole('status').textContent).toBe('Zu wenig Holz ');
    step(() => { vi.advanceTimersByTime(20_000); });
    expect(texts()).toEqual(['Sägewerk ist fertig']);
    step(() => closeDialog(id));
    expect(screen.getByRole('status').textContent).toContain('Sägewerk ist fertig');
    step(() => { vi.advanceTimersByTime(20_000); });
    expect(texts()).toEqual([]);
  });

  it('zeigen über Blättern nur die neueste und fangen ohne Ziel keine Tipps ab', () => {
    render(<Toasts />);
    step(() => { toast('Eins'); toast('Zwei'); });
    expect(screen.getByRole('status').children).toHaveLength(2);
    step(() => openSheet('log', {}));
    expect(screen.getByRole('status').children).toHaveLength(1);
    expect(screen.getByRole('status').dataset.place).toBe('sheet');
    expect(screen.queryByRole('button')).toBeNull();
    step(() => { closeSheet(); toast('Drei', { goto: 'quests' }); });
    expect(screen.getByRole('button').textContent).toContain('Drei');
  });

  it('fassen Bau und dadurch erfüllte Aufgabe zusammen', () => {
    const s = game.getState();
    const { uid } = s.buildings[0]!, quest = QUESTS[0]!;
    presentSignal({ type: 'buildDone', uid });
    presentSignal({ type: 'questReady', quest: quest.id });
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain(`ist fertig. Aufgabe erfüllt: ${quest.name}`);
    expect(ui.get().toasts[0]!.goto).toBe('quests');
    s.time += 60;
    presentSignal({ type: 'questReady', quest: quest.id });
    expect(texts()).toHaveLength(2);
  });
});

describe('Überlagerungen', () => {
  it('Escape schließt nur die oberste; darunter ist nichts erreichbar', () => {
    const sheet = vi.fn(), dialog = vi.fn();
    const tree = (open: boolean) => (
      <div className="stage">
        <main>Dorf</main>
        <Sheet title="Blatt" onClose={sheet}>Inhalt</Sheet>
        {open && <Dialog title="Frage" onClose={dialog}>Sicher?</Dialog>}
      </div>
    );
    const view = render(tree(true));
    const under = view.container.querySelector<HTMLElement>('.k-sheet')!;
    expect(under.inert).toBe(true);
    expect(view.container.querySelector('main')!.inert).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect([dialog.mock.calls.length, sheet.mock.calls.length]).toEqual([1, 0]);
    view.rerender(tree(false));
    expect(under.inert).toBe(false);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sheet).toHaveBeenCalledTimes(1);
    view.unmount();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it('eine Pflichtentscheidung reicht Escape nicht an das Blatt darunter weiter', () => {
    const sheet = vi.fn();
    render(<div className="stage"><Sheet title="Blatt" onClose={sheet}>Inhalt</Sheet><Dialog title="Ereignis">Wähle</Dialog></div>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sheet).not.toHaveBeenCalled();
  });
});

describe('Sprungziele', () => {
  it('ein Reiterwechsel von Hand erledigt das Ziel des letzten Sprungs', () => {
    openScreen('population', 'overview', { focus: 'festival' });
    setTab('population', 'overview');
    expect(ui.get().params).toEqual({ focus: 'festival' });
    setTab('population', 'workers');
    expect(ui.get().params).toEqual({});
  });
});

describe('Breite der Anzeige', () => {
  it('Reiter rollen nur ihre eigene Leiste, nie die Bühne', () => {
    const roll = vi.fn();
    Element.prototype.scrollIntoView = roll;
    render(<Tabs value="b" onChange={() => undefined} items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} />);
    expect(roll).not.toHaveBeenCalled();
  });
  it('kürzt in der Kopfleiste ab 10.000, auch wenn sonst ausgeschrieben wird', () => {
    settings.set({ numberFormat: 'full' });
    expect(short(48_250)).toBe('48.250');
    expect(tight(48_250)).toBe('48,2K');
    expect(tight(9_876)).toBe('9.876');
    settings.set({ numberFormat: 'short' });
  });
});

describe('Weniger Bewegung', () => {
  it('folgt der Einstellung und dem Gerät, auch bei einem Wechsel im laufenden Spiel', () => {
    let listener = () => undefined as void;
    const query = { matches: false, addEventListener: (_: string, f: () => void) => { listener = f; }, removeEventListener: () => { listener = () => undefined; } };
    vi.stubGlobal('matchMedia', () => query);
    const stop = followMotion(false);
    expect(calm()).toBe(false);
    query.matches = true;
    listener();
    expect(calm()).toBe(true);
    expect(document.documentElement.classList.contains('reduced-motion')).toBe(true);
    query.matches = false;
    listener();
    expect(calm()).toBe(false);
    stop();
    followMotion(true)();
    expect(calm()).toBe(true);
    vi.stubGlobal('matchMedia', undefined);
  });
});

describe('Dorfbildschirm', () => {
  const site = () => {
    const s = game.getState();
    for (const res of Object.keys(s.resources) as (keyof typeof s.resources)[]) s.resources[res] = 100_000;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const result = placeBuilding(s, 'tent', x, y, 0);
      if (result.ok) return s.buildings.at(-1)!;
    }
    throw new Error('kein Platz');
  };

  it('löst die Markierung einer Baustelle, sobald sie fertig ist', () => {
    render(<KingdomScreen active />);
    const b = site();
    publish();
    step(() => { scene.options.onTapConstruction!(b.uid); });
    expect(scene.selected).toBe(b.uid);
    publish();
    expect(scene.selected).toBe(b.uid);
    tickConstruction(game.getState(), 100_000);
    publish();
    expect(scene.selected).toBeNull();
  });

  it('löst auch die über „Auf der Karte zeigen“ gesetzte Markierung einer Baustelle', () => {
    render(<KingdomScreen active />);
    const b = site();
    step(() => openScreen('kingdom', undefined, { focus: b.uid }));
    publish();
    expect(scene.selected).toBe(b.uid);
    tickConstruction(game.getState(), 100_000);
    publish();
    expect(scene.selected).toBeNull();
  });

  it('„Auf der Karte zeigen“ endet mit einem Tipp ins Leere', () => {
    render(<KingdomScreen active />);
    const { uid } = game.getState().buildings[0]!;
    step(() => openScreen('kingdom', undefined, { focus: uid }));
    expect(scene.selected).toBe(uid);
    step(() => { scene.options.onTapEmpty!({ x: 0, y: 0 }); });
    expect(scene.selected).toBeNull();
  });

  it('schont hinter Blättern und Dialogen die Szene', () => {
    render(<KingdomScreen active />);
    expect(scene.quiet).toBe(false);
    step(() => openSheet('log', {}));
    expect(scene.quiet).toBe(true);
    step(() => closeSheet());
    expect(scene.quiet).toBe(false);
    step(() => { pushDialog({ kind: 'levelUp', level: 2, from: 1 }); });
    expect(scene.quiet).toBe(true);
  });
});

describe('Weltwunder auf der Karte', () => {
  it('Vollendete bleiben stehen, wenn das nächste den Bauplatz übernimmt', () => {
    const s = game.getState();
    expect(siteWonder(s)).toBeNull();
    s.wonders.lighthouse.stage = 5;
    // Ohne Bauplatz ist alles Errichtete Kulisse.
    expect([siteWonder(s), wondersBeyond(s)]).toEqual([null, ['lighthouse']]);
    s.buildings.push({ ...s.buildings[0]!, uid: 900, type: 'wonder', level: 1 });
    expect([siteWonder(s), wondersBeyond(s)]).toEqual(['lighthouse', []]);
    s.wonders.world_tree.buildLeft = 60;
    expect([siteWonder(s), wondersBeyond(s)]).toEqual(['world_tree', ['lighthouse']]);
    expect(monumentsOf(s)).toMatchObject([{ id: 'lighthouse', stage: 5 }]);
  });
  it('steht in keinem Zeitalter auf bebaubarem Grund und nie übereinander', () => {
    const tiles = MONUMENT_PLACES.flatMap(([x, y]) => Array.from({ length: MONUMENT_SIZE ** 2 }, (_, i) => [x + (i % MONUMENT_SIZE), y + Math.floor(i / MONUMENT_SIZE)] as const));
    for (let age = 0; age <= 6; age++) expect(tiles.filter(([x, y]) => inTerritory({ age: age as AgeIndex }, x, y))).toEqual([]);
    expect(new Set(tiles.map(String)).size).toBe(tiles.length);
  });
});

describe('Laufende Wirkungen', () => {
  it('sind über einen Knopf mit Wirkung und Restzeit zu finden', () => {
    const s = game.getState();
    const view = render(<RealmButtons />);
    expect(screen.queryByTestId('effects-button')).toBeNull();
    addEffect(s, 'Rückenwind', [{ mod: 'prod.res.wood', add: 0.2 }], 300);
    addEffect(s, 'Missernte', [{ mod: 'prod.building.farm', add: -0.3 }], 120);
    publish();
    fireEvent.click(screen.getByTestId('effects-button'));
    expect(ui.get().sheets.at(-1)?.name).toBe('effects');
    expect(screen.getByTestId('effects-button').getAttribute('aria-label')).toBe('Laufende Wirkungen: 2, darunter Nachteile');
    view.unmount();
    const { container } = render(<EffectsSheet onClose={() => undefined} />);
    const rows = [...container.querySelectorAll('[data-tone] > b')].map((b) => [b.textContent, b.parentElement!.dataset.tone, b.parentElement!.textContent]);
    expect(rows.map((r) => r.slice(0, 2))).toEqual([['Missernte', 'bad'], ['Rückenwind', 'good']]);
    expect(rows[0]![2]).toContain('2:00 min');
    expect(rows[1]![2]).toContain('+20 % Holz');
  });
  it('erscheinen nur bei den Waren und Gebäuden, die sie betreffen', () => {
    const s = use(fresh(2));
    s.effects = [];
    addEffect(s, 'Rückenwind', [{ mod: 'prod.res.wood', add: 0.2 }, { mod: 'happiness.flat', add: 3 }], 300);
    addEffect(s, 'Missernte', [{ mod: 'prod.building.farm', add: -0.3 }], 120);
    expect(runningOnResource(s, 'wood').map((e) => [e.name, e.effects.length])).toEqual([['Rückenwind', 1]]);
    expect(runningOnResource(s, 'stone')).toEqual([]);
    const farm = s.buildings.find((b) => b.type === 'farm')!, lumber = s.buildings.find((b) => b.type === 'lumberjack')!;
    expect(runningOnBuilding(s, farm).map((e) => e.name)).toEqual(['Missernte']);
    expect(runningOnBuilding(s, lumber).map((e) => e.name)).toEqual(['Rückenwind']);
    s.time += 1000;
    expect(runningOnResource(s, 'wood')).toEqual([]);
  });
});

describe('Stimmung über dem Dorf', () => {
  const byPicture = (picture: EventDef['illustration']) => EVENTS.find((e) => e.illustration === picture)!;
  it('zeigt offene Ereignisse, klingt nach und endet', () => {
    const s = game.getState(), mood = createMoodWatch();
    expect(mood(s)).toEqual({});
    s.events.pending = [{ uid: 1, event: byPicture('storm').id } as GameState['events']['pending'][number]];
    expect(mood(s)).toEqual({ storm: true });
    s.events.pending = [];
    s.time += 30;
    expect(mood(s)).toEqual({ storm: true });
    s.time += 60;
    expect(mood(s)).toEqual({});
  });
  it('folgt Nachwirkungen, dem Volksfest und dem drohenden Überfall', () => {
    const s = use(fresh(3)), mood = createMoodWatch();
    s.effects = [];
    s.events.pending = [];
    s.festivalReadyAt = 0;
    s.military.nextRaidIn = 1e6;
    expect(mood(s)).toEqual({});
    const effect = EVENTS.filter((e) => e.illustration === 'drought').flatMap((e) => e.choices.flatMap((c) => c.outcomes)).find((o) => o.kind === 'effect')!;
    if (effect.kind !== 'effect') throw new Error('unerwartet');
    addEffect(s, effect.name, effect.effects, 100);
    expect(mood(s)).toEqual({ drought: true });
    s.effects = [];
    s.festivalReadyAt = s.time + 1700;
    s.military.nextRaidIn = 5;
    expect(mood(s)).toEqual({ festival: true, raid: true });
    s.festivalReadyAt = s.time + 600;
    expect(mood(s)).toEqual({ raid: true });
  });
  it('blendet weich über und bleibt bei „Weniger Bewegung“ reines Licht', () => {
    const particles = new Particles(), layer = new MoodLayer(particles), bounds = { left: 0, right: 100, top: 0, bottom: 100 };
    layer.set({ storm: true });
    layer.update(0.5, false, 0, [], null, bounds);
    expect(layer.strength('storm')).toBeGreaterThan(0);
    expect(layer.strength('storm')).toBeLessThan(0.5);
    const quiet = new MoodLayer(particles);
    quiet.set({ storm: true, festival: true });
    for (let i = 0; i < 20; i++) quiet.update(0.1, true, 0, [], { wx: 0, wy: 0, w: 3, d: 3 }, bounds);
    expect(quiet.strength('storm')).toBe(1);
    expect(quiet.tint()).not.toBeNull();
    expect(particles.active).toBe(false);
  });
});

describe('Ohne dauerhaften Speicher', () => {
  it('verspricht das Sichern nichts Falsches und verweist auf den Export', async () => {
    vi.useRealTimers();
    await session.boot();
    expect(session.getState().persistent).toBe(false);
    expect((await session.newGame(1, { kingdomName: 'Falkenau', rulerName: 'Mathilda' })).ok).toBe(true);
    render(<SettingsSheet onClose={() => undefined} />);
    expect(screen.getByText(/hält nur, bis du die Seite schließt/)).toBeTruthy();
    expect(await saveAndTell()).toBe(true);
    expect(texts().some((t) => t.includes('Exportiere dein Reich'))).toBe(true);
    expect(texts()).not.toContain('Dein Reich ist gesichert');
    await session.exitToMenu();
  });
});
