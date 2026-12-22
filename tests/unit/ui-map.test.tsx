// @vitest-environment jsdom
import { act as flush, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KINGDOM_IDS, KINGDOM_MAP } from '../../src/game/data/kingdoms';
import { REGION_IDS } from '../../src/game/data/regions';
import { EXPEDITIONS, TROOP_IDS } from '../../src/game/data/troops';
import { touch } from '../../src/game/engine/derived';
import { createGame } from '../../src/game/engine/state';
import { battlePreview, homeDefense } from '../../src/game/systems/military';
import type { AgeIndex, BattleReport, GameState } from '../../src/game/types';
import { setGame } from '../../src/store/game';
import { session } from '../../src/store/session';
import { ui } from '../../src/store/ui';
import { BattleDialog } from '../../src/ui/dialogs/BattleDialog';
import { cast } from '../../src/ui/map/BattleScene';
import { FIGURE_H, FIGURE_W, trooper } from '../../src/ui/map/figures';
import {
  armyJourney, battleSides, campaigns, defenseOf, exploreNeeds, expeditionOf, lineup, bandTone, BAND_INK, contrast, mapView, markReportRead, regionPhase, squadSize, suggestSquad, viewKey,
} from '../../src/ui/map/queries';
import { AREAS, routeTo, spotOf, terrain } from '../../src/ui/map/worldmap';
import { runPaint } from '../../src/ui/map/paint-jobs';
import { paint } from '../../src/ui/map/painter';
import { MapScreen } from '../../src/ui/screens/MapScreen';
import { KingdomSheet } from '../../src/ui/sheets/KingdomSheet';
import { RegionSheet } from '../../src/ui/sheets/RegionSheet';
import { makeDemo } from '../support/demo';

const fresh = (): GameState => createGame({ kingdomName: 'Falkenau', rulerName: 'Mara', seed: 7, now: 1 });
const demo = (age: AgeIndex): GameState => makeDemo(fresh(), age, 5);
const report = (more: Partial<BattleReport> = {}): BattleReport => ({
  id: 900, at: 0, title: 'Wölfe am Waldrand', victory: true, ourPower: 90, enemyPower: 40, losses: { militia: 1 }, gains: { gold: 60, hides: 0 }, text: 'Geschafft. Beute: 60 Gold.', read: false, ...more,
});
const play = (state: GameState): GameState => { setGame(state); return state; };

const running = session.getState();
beforeEach(() => { vi.spyOn(session, 'getState').mockReturnValue({ ...running, phase: 'playing' }); HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never; Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); setGame(null); ui.set({ screen: 'kingdom', tabs: {}, params: {}, sheets: [], dialogs: [], toasts: [] }); });

describe('Weltkarte', () => {
  it('ordnet jeden Kartenpunkt eines Gebiets seinem Gebiet zu', () => {
    for (const width of [160, 188, 215]) {
      const t = terrain(width);
      for (const [i, area] of AREAS.entries()) {
        const { x, y } = spotOf(area);
        expect(t.owner[Math.floor((y / 100) * t.height) * width + Math.floor((x / 100) * width)], area).toBe(i);
      }
    }
  });
  it('hält Schrift auf jedem Wappenband lesbar', () => {
    for (const id of KINGDOM_IDS) for (const ink of ['#fff8e6', BAND_INK]) expect(contrast(bandTone(KINGDOM_MAP[id].crest.bg), ink), `${id} ${ink}`).toBeGreaterThanOrEqual(4.5);
    // Was schon lesbar ist, behält seine Wappenfarbe.
    expect(bandTone(KINGDOM_MAP.aldermark.crest.bg)).toBe(KINGDOM_MAP.aldermark.crest.bg);
  });
  it('malt ohne Worker einzeln nacheinander und nie im selben Zug', async () => {
    let done = 0;
    const jobs = (['court:sunhold', 'parade'] as const).map((scene) => paint({ kind: 'scene', scene }).then((r) => { done++; return r; }));
    await Promise.resolve();
    expect(done).toBe(0);
    await jobs[0];
    expect(done).toBe(1);
    const [court] = await Promise.all(jobs);
    expect(court!.rgba).toHaveLength(court!.width * court!.height * 4);
  });
  it('liefert zur gemalten Karte das Gebiet je Pixel', () => {
    const map = runPaint({ kind: 'map', width: 160, view: mapView(demo(2)) });
    expect(map.owner).toEqual(new Uint8Array(terrain(160).owner));
    expect(map.rgba).toHaveLength(map.width * map.height * 4);
  });
  it('malt nur bei sichtbaren Änderungen neu', () => {
    const s = demo(2), before = viewKey(mapView(s));
    s.resources.gold += 500; s.time += 60;
    expect(viewKey(mapView(s))).toBe(before);
    s.regions.dark_forest.road++;
    expect(viewKey(mapView(s))).not.toBe(before);
  });
  it('führt Wege nur durch erschlossenes Land', () => {
    expect(routeTo('green_valley', 'northlands', (id) => id !== 'magic_highlands')[0]).toBe('green_valley');
    expect(routeTo('green_valley', 'northlands', () => true).at(-1)).toBe('northlands');
  });
  it('zeigt das Heer auf dem Weg zum Ziel', () => {
    const s = demo(4);
    expect(armyJourney(s)).toBeNull();
    for (const e of EXPEDITIONS) {
      s.military.expedition = { id: e.id, troops: { militia: 5 }, left: 25, total: 100 };
      const j = armyJourney(s)!;
      expect(j.progress).toBeCloseTo(0.75);
      expect(j.path.length, e.id).toBeGreaterThan(5);
    }
  });
  it('nennt am Anfang für jede fremde Region die offenen Bedingungen', () => {
    const s = fresh();
    for (const id of REGION_IDS) {
      if (id === 'green_valley') { expect(regionPhase(s, id)).toBe('home'); continue; }
      expect(regionPhase(s, id)).toBe('locked');
      expect(exploreNeeds(s, id).some((n) => !n.met)).toBe(true);
    }
  });
});

describe('Truppen', () => {
  it('stellt Figuren im Verhältnis auf und lässt keine Gattung aus', () => {
    expect(lineup({ militia: 2, knight: 1 }, 6)).toEqual(['militia', 'militia', 'knight']);
    const big = lineup({ militia: 90, archer: 9, knight: 1 }, 6);
    expect(big).toHaveLength(6);
    expect(new Set(big)).toEqual(new Set(['militia', 'archer', 'knight']));
    expect(big.filter((t) => t === 'militia').length).toBeGreaterThan(3);
  });
  it('schlägt die kleinste sichere Auswahl vor, sonst das ganze Heer', () => {
    const s = demo(5), easy = suggestSquad(s, 'wolf_hunt');
    expect(battlePreview(s, 'wolf_hunt', easy).chance).toBe(1);
    expect(squadSize(easy)).toBeLessThan(squadSize(s.military.troops));
    s.military.troops = { militia: 2, spearman: 0, archer: 0, knight: 0, battlemage: 0 };
    expect(suggestSquad(s, 'black_fleet')).toEqual({ militia: 2 });
  });
  it('rechnet den Abzug der Heimatverteidigung wie das Spiel', () => {
    const s = demo(4);
    expect(defenseOf(s, s.military.troops)).toBeCloseTo(homeDefense(s).troops, 5);
  });
  it('sortiert Feldzüge nach offen, gesperrt und vollbracht', () => {
    const s = demo(5);
    s.military.expeditionsDone.false_toll = 1;
    const { open, locked, done } = campaigns(s);
    expect(open.length + locked.length + done.length).toBe(EXPEDITIONS.length);
    expect(done.map((c) => c.def.id)).toEqual(['false_toll']);
    expect(locked.every((c) => c.lock !== null)).toBe(true);
  });
  it('zeichnet jede Figur in jeder Haltung vollständig auf ihre Fläche', () => {
    for (const id of TROOP_IDS) for (const team of ['us', 'foe'] as const) for (const pose of ['stand', 'step', 'strike', 'down'] as const) {
      const p = trooper(id, team, pose);
      let cut = 0;
      for (let y = 0; y < FIGURE_H; y++) cut += Number(p.alpha(0, y) > 200) + Number(p.alpha(FIGURE_W - 1, y) > 200);
      expect(cut, `${id}/${team}/${pose}`).toBe(0);
    }
  });
});

describe('Schlachtbericht', () => {
  it('findet den Einsatz zum Bericht und erkennt Überfälle', () => {
    const s = demo(3);
    expect(expeditionOf(report())?.id).toBe('wolf_hunt');
    expect(battleSides(s, report()).raid).toBe(false);
    const raid = battleSides(s, report({ title: 'Überfall abgewehrt' }));
    expect(raid).toMatchObject({ raid: true, region: 'green_valley' });
  });
  it('lässt auf der Siegerseite immer jemanden stehen', () => {
    const actors = cast({ region: 'coast', us: ['militia', 'archer'], foe: ['knight', 'knight', 'knight'], fallen: 5, victory: true });
    expect(actors.filter((a) => a.team === 'us' && a.falls === null)).toHaveLength(1);
    expect(actors.filter((a) => a.team === 'foe' && a.falls !== null)).toHaveLength(2);
  });
  it('markiert nur den gezeigten Bericht als gelesen und nennt Ergebnis und Beute', () => {
    const s = play(demo(3));
    s.military.reports = [report(), report({ id: 901 })];
    render(<BattleDialog report={900} onClose={() => {}} />);
    expect(s.military.reports.map((r) => r.read)).toEqual([true, false]);
    expect(screen.getByText('Sieg')).toBeTruthy();
    expect(screen.getByText('Geschafft.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeTruthy();
    markReportRead(s, 901);
    expect(s.military.reports[1]!.read).toBe(true);
  });
  it('schließt sich, wenn der Bericht nicht mehr vorliegt', () => {
    play(demo(3));
    const close = vi.fn();
    render(<BattleDialog report={4711} onClose={close} />);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('Ansichten', () => {
  const tabs = ['regions', 'diplomacy', 'military'] as const;
  it('zeigt alle Reiter in jedem Zeitalter', () => {
    for (const age of [0, 1, 2, 3, 4, 5, 6] as const) {
      play(age === 0 ? fresh() : demo(age));
      for (const tab of tabs) {
        ui.set({ tabs: { map: tab } });
        const view = render(<MapScreen />);
        expect(view.container.textContent, `${age}/${tab}`).not.toMatch(/undefined|NaN|\[object/);
        view.unmount();
      }
    }
  });
  it('öffnet zu jedem Reich und jeder Region ein Blatt', () => {
    for (const age of [0, 3, 6] as const) {
      play(age === 0 ? fresh() : demo(age));
      for (const id of REGION_IDS) { const v = render(<RegionSheet region={id} onClose={() => {}} />); expect(v.container.textContent).not.toMatch(/undefined|NaN/); v.unmount(); }
      for (const id of KINGDOM_IDS) { const v = render(<KingdomSheet kingdom={id} onClose={() => {}} />); expect(v.container.textContent).not.toMatch(/undefined|NaN/); v.unmount(); }
    }
  });
  it('baut die Straße einer erschlossenen Region aus', () => {
    const s = play(demo(3));
    s.regions.dark_forest.road = 1;
    for (const res of ['stone', 'planks', 'gold'] as const) s.resources[res] = 1e6;
    touch(s);
    render(<RegionSheet region="dark_forest" onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Straße ausbauen' }));
    expect(s.regions.dark_forest.road).toBe(2);
  });
  it('überreicht das gewählte Geschenk und sperrt dann bis zur nächsten Gelegenheit', () => {
    const s = play(demo(4)), before = s.kingdoms.aldermark.relation;
    s.kingdoms.aldermark.discovered = true;
    render(<KingdomSheet kingdom="aldermark" onClose={() => {}} />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Ware wählen' })).getByRole('button', { name: /^Gold/ }));
    const give = screen.getByRole('button', { name: 'Geschenk überreichen' }) as HTMLButtonElement;
    fireEvent.click(give);
    expect(s.kingdoms.aldermark.relation).toBeGreaterThan(before);
    expect(give.disabled).toBe(true);
  });
  it('bietet während einer Vermittlung weder Zahlen noch Ablehnen an', () => {
    const s = play(demo(4));
    Object.assign(s.kingdoms.thornwall, { discovered: true, relation: -30, conflict: { demand: { gold: 50 }, deadline: s.time + 7200, power: 10 } });
    const view = render(<KingdomSheet kingdom="thornwall" onClose={() => {}} />);
    screen.getByRole('button', { name: 'Zahlen' });
    screen.getByRole('button', { name: 'Ablehnen' });
    view.unmount();
    s.kingdoms.thornwall.mission = { type: 'mediation', left: 600 };
    render(<KingdomSheet kingdom="thornwall" onClose={() => {}} />);
    screen.getByText('Ultimatum ruht');
    expect(screen.queryByRole('button', { name: 'Zahlen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ablehnen' })).toBeNull();
  });
  it('springt aus einem Regionenblatt direkt in die Planung eines Feldzugs', () => {
    const s = play(demo(3));
    s.military.expedition = null;
    ui.set({ tabs: { map: 'military' }, params: { view: 'campaigns', expedition: 'bandit_camp' } });
    render(<MapScreen />);
    const sheet = screen.getByRole('dialog', { name: 'Räuberlager am Hohlweg' });
    fireEvent.click(within(sheet).getByRole('button', { name: /aufbrechen$/ }));
    expect(s.military.expedition).toMatchObject({ id: 'bandit_camp' });
    flush(() => {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
