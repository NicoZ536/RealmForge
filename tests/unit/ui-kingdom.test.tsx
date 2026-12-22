// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDINGS } from '../../src/game/data/buildings';
import { derived, touch } from '../../src/game/engine/derived';
import { createGame } from '../../src/game/engine/state';
import { checkPlacement, enqueueOrder, placeBuilding, setRecipe } from '../../src/game/systems/buildings';
import type { AgeIndex, Building, BuildingTypeId, GameState } from '../../src/game/types';
import { makeDemo } from '../support/demo';
import { addBuilding, richRealm } from '../support/realm';

const holder = vi.hoisted(() => ({ state: null as unknown as GameState, sheets: [] as unknown[] }));
vi.mock('../../src/store', () => ({
  act: (fn: (s: GameState) => unknown) => fn(holder.state),
  audio: { play: () => undefined },
  game: { getState: () => holder.state, peek: () => holder.state },
  settings: { get: () => ({ reducedMotion: true }) },
  useGame: () => holder.state,
  openSheet: (...args: unknown[]) => holder.sheets.push(args),
  openScreen: () => undefined, goto: () => undefined, toast: () => undefined, beginMove: () => undefined, beginBuild: () => undefined, confirm: async () => true,
}));

Element.prototype.scrollIntoView = () => undefined;
const { advice, blueprint, buildEntry, categoryEntries, diagnose, effectRows, fullSpeed, mainStats, nextDirection, openCategories, questGather, roadLine, suggestSpot, withoutWork } = await import('../../src/ui/kingdom/logic');
const { GatherDock } = await import('../../src/ui/kingdom/GatherDock');
const { BuildingSheet } = await import('../../src/ui/sheets/BuildingSheet');
const { BuildSheet } = await import('../../src/ui/sheets/BuildSheet');
const { GatherSheet } = await import('../../src/ui/sheets/GatherSheet');

const demo = (age: AgeIndex): GameState => { const s = fresh(); makeDemo(s, age); return s; };
const fresh = (): GameState => createGame({ kingdomName: 'Falkenau', rulerName: 'Mathilda', seed: 7, now: 1 });
const own = (s: GameState, type: BuildingTypeId): Building => s.buildings.find((b) => b.type === type)!;

beforeEach(() => { holder.state = fresh(); holder.sheets.length = 0; });
afterEach(cleanup);

describe('Zustand eines Gebäudes', () => {
  it('erklärt fehlende Arbeiter, Rohstoffe und volle Lager', () => {
    const s = demo(2);
    const b = own(s, 'sawmill');
    b.paused = false;
    b.workers = 0;
    touch(s);
    expect(diagnose(s, b).id).toBe('noWorkers');
    b.workers = 1;
    b.status = 'noInput';
    s.resources.wood = 0;
    expect(diagnose(s, b)).toMatchObject({ id: 'noInput', res: 'wood' });
    b.status = 'storageFull';
    expect(diagnose(s, b)).toMatchObject({ id: 'storageFull', res: 'planks' });
    b.paused = true;
    expect(diagnose(s, b).id).toBe('paused');
  });

  it('berechnet das Tempo bei voller Besetzung unabhängig von der jetzigen', () => {
    const s = demo(3);
    const b = own(s, 'sawmill');
    b.workers = 1;
    touch(s);
    const live = fullSpeed(s, b);
    b.workers = 0;
    touch(s);
    expect(derived(s).speed.get(b.uid) ?? 0).toBe(0);
    expect(fullSpeed(s, b)).toBeCloseTo(live, 6);
  });

  it('zeigt Vorher und Nachher eines Ausbaus', () => {
    const s = fresh();
    const rows = effectRows(s, own(s, 'townhall'), true);
    expect(rows.find((r) => r.stat.key === 'storage.basic')?.change?.better).toBe(true);
    expect(effectRows(s, own(s, 'townhall'), false).every((r) => !r.change)).toBe(true);
  });
});

describe('Baumenü', () => {
  it('nennt für jeden Bau in jedem Zeitalter Wirkung und Sperrgrund ohne Fehlwerte', () => {
    for (const age of [0, 2, 6] as AgeIndex[]) {
      const s = age ? demo(age) : fresh();
      for (const def of BUILDINGS) {
        const text = mainStats(s, def.id).map((x) => `${x.text} ${x.label} ${x.icon}`).join('|');
        expect(text).not.toMatch(/NaN|undefined|Infinity/);
        const entry = buildEntry(s, def);
        expect(entry.rank === 0).toBe(entry.reason === null);
      }
      for (const c of openCategories(s)) expect(categoryEntries(s, c).entries.length).toBeGreaterThan(0);
    }
  });

  it('empfiehlt zuerst, was die Aufgabe verlangt', () => {
    const s = fresh();
    expect(questGather(s)).toBe('wood');
    s.quests.active = [{ id: 'm_lumberjack', start: [0], targets: [] } as never];
    expect(advice(s)[0]?.type).toBe('lumberjack');
    expect(questGather(s)).toBeNull();
  });

  it('rät bei vielen Arbeitslosen zu einem Betrieb für die fehlende Ware statt zu noch mehr Wohnraum', () => {
    const s = fresh();
    for (const [i, type] of (['tent', 'tent', 'tent', 'lumberjack'] as BuildingTypeId[]).entries()) {
      s.buildings.push({ ...own(s, 'townhall'), uid: 900 + i, type, level: 1, x: 2 + i * 3, y: 2, workers: 0 });
    }
    touch(s);
    const lumberjack = own(s, 'lumberjack');
    lumberjack.workers = derived(s).slots;
    s.population.total = derived(s).popCap;
    s.quests.active = [{ id: 'm_farm', start: [0], targets: [] } as never];
    Object.assign(s.resources, { wood: 0, stone: 500, food: 80, water: 80 });
    touch(s);
    const idle = withoutWork(s);
    expect(idle).toBe(s.population.total - derived(s).assigned);
    const tips = advice(s, 4);
    expect(tips.find((t) => t.type === 'lumberjack')?.reason).toBe(`${idle} Bewohner suchen Arbeit. Gefragt: Holz`);
    expect(tips.some((t) => t.reason === 'Der Wohnraum wird eng')).toBe(false);
    // Wartet schon genug Arbeit auf der Baustelle oder ist jeder beschäftigt, zählt wieder der Wohnraum.
    s.population.total = 6;
    touch(s);
    expect(withoutWork(s)).toBe(0);
    s.population.total = derived(s).popCap;
    for (let i = 0; i < 6; i++) s.buildings.push({ ...lumberjack, uid: 950 + i, level: 0, buildLeft: 30, workers: 0 });
    touch(s);
    expect(withoutWork(s)).toBe(0);
    expect(advice(s, 6).some((t) => t.reason === 'Der Wohnraum wird eng')).toBe(true);
  });

  it('schlägt einen gültigen Bauplatz vor', () => {
    for (const s of [fresh(), demo(2)]) {
      for (const type of ['lumberjack', 'farm', 'hut'] as BuildingTypeId[]) {
        const at = suggestSpot(s, type);
        expect(checkPlacement(s, type, at.x, at.y, 0).ok).toBe(true);
      }
    }
  });
});

describe('Wege', () => {
  it('erkennt Laufrichtung und gerade Strecken', () => {
    const s = fresh();
    expect(nextDirection({ x: 3, y: 3 }, { x: 3, y: 5 }, { x: 1, y: 0 })).toEqual({ x: 0, y: 1 });
    expect(nextDirection({ x: 3, y: 3 }, { x: 5, y: 5 }, { x: 1, y: 0 })).toEqual({ x: 1, y: 0 });
    expect(roadLine(s, null, { x: 1, y: 1 })).toBeNull();
    expect(roadLine(s, { x: 18, y: 18 }, { x: 19, y: 19 })).toBeNull();
    // Quer durch das Rathaus führt kein Weg.
    const hall = own(s, 'townhall');
    expect(roadLine(s, { x: hall.x - 1, y: hall.y }, { x: hall.x + 5, y: hall.y })).toBeNull();
  });
});

describe('Warenwechsel', () => {
  it('erstattet den angefangenen Durchlauf, statt ihn als andere Ware auszugeben', () => {
    const s = demo(3);
    const b = own(s, 'smelter');
    setRecipe(s, b.uid, 'iron');
    Object.assign(b, { running: true, progress: 0.9, queue: [] });
    const ore = (s.resources.iron_ore = 10);
    expect(setRecipe(s, b.uid, 'iron').ok).toBe(true);
    expect(b.running).toBe(true);
    const other = BUILDINGS.find((d) => d.id === 'smelter')!.recipes!.find((id) => id !== 'iron' && enqueueOrder(s, b.uid, id, 5).ok);
    expect(other).toBeDefined();
    expect(b.running).toBe(false);
    expect(b.progress).toBe(0);
    expect(s.resources.iron_ore).toBeGreaterThan(ore);
  });
});

describe('Oberfläche', () => {
  it('sammelt beim Aufsetzen des Fingers und nicht doppelt beim Klick', () => {
    const { rerender } = render(<GatherDock />);
    const key = screen.getByTestId('gather-wood');
    const before = holder.state.resources.wood;
    fireEvent.pointerDown(key, { button: 0 });
    fireEvent.click(key, { detail: 1 });
    expect(holder.state.counters.taps).toBe(1);
    expect(holder.state.resources.wood).toBeGreaterThan(before);
    fireEvent.click(key, { detail: 0 });
    expect(holder.state.counters.taps).toBe(2);
    rerender(<GatherDock />);
    expect(screen.queryByTestId('gather-fiber')).toBeNull();
  });

  it('zeigt alle Gebäudearten jedes Zeitalters ohne Fehler', () => {
    for (const age of [0, 3, 6] as AgeIndex[]) {
      holder.state = age ? demo(age) : fresh();
      const seen = new Set<string>();
      for (const b of holder.state.buildings) {
        if (seen.has(b.type)) continue;
        seen.add(b.type);
        const view = render(<BuildingSheet uid={b.uid} onClose={() => undefined} />);
        expect(view.container.textContent).not.toMatch(/NaN|undefined|Infinity/);
        view.unmount();
      }
    }
  });

  /** Regressionstest: Ein Tippen auf Bibliothek oder Heilerhaus ohne passende Technologie ließ das Spiel abstürzen. */
  it('zeigt jedes Gebäude sofort nach der Fertigstellung, auch wenn noch jede Technologie fehlt', () => {
    for (const def of BUILDINGS) {
      const s = holder.state = richRealm(6);
      const b = addBuilding(s, def.id, 1, 0);
      if (def.region) s.regions[def.region].status = 'claimed';
      for (const workers of [0, 1]) for (const paused of [false, true]) {
        Object.assign(b, { workers: def.workers ? workers : 0, paused });
        touch(s);
        const view = render(<BuildingSheet uid={b.uid} onClose={() => undefined} />);
        expect(view.container.textContent, def.name).toContain(def.name);
        expect(view.container.textContent, def.name).not.toMatch(/NaN|undefined|Infinity/);
        view.unmount();
      }
    }
    // Statt einer leeren Stelle steht dort, welche Forschung die Ware freigibt.
    const s = holder.state = richRealm(3), healer = addBuilding(s, 'healer', 1, 1);
    render(<BuildingSheet uid={healer.uid} onClose={() => undefined} />);
    expect(screen.getByTestId('recipes-locked').textContent).toContain('Forschung „Heilkräuterkunde“');
    expect(diagnose(s, healer).id).not.toBe('noInput');
  });

  it('nennt den Sammelertrag mit einer Nachkommastelle', () => {
    const s = holder.state;
    s.gather.tools.gold = 1;
    render(<GatherDock />);
    expect(screen.getByTestId('gather-gold').textContent).toContain('+2,1');
  });

  it('zeigt Baustelle, Baumenü und Werkzeuge', () => {
    const s = holder.state;
    Object.assign(s.resources, { wood: 200, stone: 200 });
    const at = suggestSpot(s, 'lumberjack');
    const placed = placeBuilding(s, 'lumberjack', at.x, at.y);
    if (!placed.ok) throw new Error(placed.error);
    const site = render(<BuildingSheet uid={placed.value} onClose={() => undefined} />);
    const left = own(s, 'lumberjack').buildLeft;
    fireEvent.pointerDown(screen.getByTestId('help'), { button: 0 });
    expect(own(s, 'lumberjack').buildLeft).toBe(left - 1);
    site.unmount();
    const menu = render(<BuildSheet category="production" onClose={() => undefined} />);
    expect(screen.getByTestId('build-lumberjack')).toBeTruthy();
    menu.unmount();
    render(<GatherSheet onClose={() => undefined} />);
    fireEvent.click(screen.getByTestId('improve-wood'));
    expect(s.gather.tools.wood).toBe(1);
    expect(blueprint(s, 'sawmill').level).toBe(1);
  });
});
