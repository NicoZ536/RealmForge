// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { touch } from '../../src/game/engine/derived';
import { computeRates } from '../../src/game/engine/rates';
import { capacity } from '../../src/game/engine/resources';
import { createGame } from '../../src/game/engine/state';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { goldFlow, taxIncome } from '../../src/game/systems/economy';
import { maxSell } from '../../src/game/systems/trade';
import type { AgeIndex, Building, BuildingTypeId, GameState } from '../../src/game/types';
import { AmountPicker } from '../../src/ui/economy/AmountPicker';
import { analyse, billLines, forecast, groupShops, issues, stepFor, taxOptions, tradeBlocker, tradeLimit } from '../../src/ui/economy/insight';
import { consumers, flowLines, producers } from '../../src/ui/economy/resourceInfo';
import { makeDemo } from '../support/demo';

const fresh = (seed = 3): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });

function add(state: GameState, type: BuildingTypeId, recipe: string, workers: number, patch: Partial<Building> = {}): Building {
  const b: Building = {
    uid: state.nextId++, type, level: 1, x: 1, y: 1, rot: 0, region: null, workers, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: 0, paid: null, recipe, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0, ...patch,
  };
  state.buildings.push(b);
  state.population.total = 40;
  touch(state);
  return b;
}

/** Mittlere Füllung: weder knapp noch voll. */
function calm(state: GameState): GameState {
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) * 0.5;
  return state;
}

afterEach(cleanup);

describe('Auslastung', () => {
  it('stimmt ohne Engpässe mit den Raten der Simulation überein', () => {
    const state = calm(makeDemo(fresh(), 3, 0));
    for (const b of state.buildings) if (b.status !== 'paused') b.status = 'active';
    const { rates } = analyse(state);
    const exact = computeRates(state);
    for (const id of RESOURCE_IDS) expect(rates[id].net, id).toBeCloseTo(exact[id].net, 4);
  });

  it('verteilt knappe Rohstoffe nach Priorität und nennt die Ursache', () => {
    const state = fresh();
    state.age = 1;
    add(state, 'lumberjack', 'wood', 1);
    const low = add(state, 'sawmill', 'planks', 2);
    const high = add(state, 'sawmill', 'planks', 2, { priority: 2 });
    calm(state).resources.wood = 0;
    const { shops, supply, demand } = analyse(state);
    const find = (b: Building) => shops.find((s) => s.b === b)!;
    expect(demand.wood).toBeGreaterThan(supply.wood);
    expect(find(high).flow).toBeGreaterThan(find(low).flow);
    expect(find(low)).toMatchObject({ state: 'noInput', cause: 'wood' });
  });

  it('drosselt bei vollem Lager auf den Verbrauch', () => {
    const state = fresh();
    state.age = 1;
    const wood = add(state, 'lumberjack', 'wood', 2);
    calm(state).resources.wood = capacity(state, 'wood');
    const alone = analyse(state);
    expect(alone.shops.find((s) => s.b === wood)).toMatchObject({ state: 'storageFull', cause: 'wood', flow: 0 });
    expect(forecast(state, 'wood', alone)).toBeNull();
    add(state, 'sawmill', 'planks', 1);
    const { shops, rates } = analyse(state);
    expect(shops.find((s) => s.b === wood)!.flow).toBeGreaterThan(0);
    expect(rates.wood.net).toBeCloseTo(0, 3);
  });

  it('meldet Pause, fehlende Arbeiter und fasst Gebäudearten zusammen', () => {
    const state = fresh();
    add(state, 'quarry', 'stone', 0);
    add(state, 'quarry', 'stone', 1, { paused: true });
    calm(state);
    const { shops } = analyse(state);
    expect(shops.map((s) => s.state)).toEqual(['noWorkers', 'paused']);
    const [group] = groupShops(shops);
    expect(group).toMatchObject({ type: 'quarry', trouble: true, load: 0 });
  });
});

describe('Hinweise', () => {
  it('stellt Hunger und ausbleibende Löhne vor alles andere', () => {
    const state = calm(makeDemo(fresh(), 2, 60));
    state.economy.unpaid = 0.4;
    state.population.foodSupply = 0.5;
    const list = issues(state, analyse(state));
    expect(list.slice(0, 2).map((i) => i.id)).toEqual(['unpaid', 'food']);
    expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
  });

  it('bleibt in einem neuen Reich ohne Fehlalarm', () => {
    const state = fresh();
    expect(issues(state, analyse(state)).filter((i) => i.tone === 'bad' && i.id !== 'food' && i.id !== 'water')).toEqual([]);
  });
});

describe('Finanzen und Handel', () => {
  it.each([1, 3, 5] as AgeIndex[])('Aufschlüsselungen ergeben im Zeitalter %i den gebuchten Posten', (age) => {
    const state = makeDemo(fresh(), age, 30);
    for (const part of goldFlow(state).parts) {
      const sum = billLines(state, part.id).reduce((n, l) => n + l.perMinute, 0);
      // Kleinstposten unter einem halben Hundertstel werden nicht aufgeführt.
      expect(Math.abs(sum - Math.abs(part.perMinute)), part.id).toBeLessThan(0.1);
    }
  });

  it('zeigt Steuerstufen mit Folgen für Gold und Zufriedenheit', () => {
    const state = makeDemo(fresh(), 2, 30);
    const options = taxOptions(state, (level) => taxIncome(state, level));
    expect(options.map((o) => o.income)).toEqual(options.map((o) => o.income).sort((a, b) => a - b));
    expect(options[0]!.target).toBeGreaterThan(options[4]!.target);
  });

  it('begründet, warum nicht gehandelt werden kann', () => {
    const state = calm(makeDemo(fresh(), 2, 0));
    expect(tradeLimit(state, 'sell', 'planks')).toBe(maxSell(state, 'planks'));
    expect(tradeBlocker(state, 'sell', 'planks', 100, 50)).toBeNull();
    expect(tradeBlocker(state, 'sell', 'planks', 100, 0)).toMatch(/Menge/);
    state.resources.planks = 0;
    expect(tradeBlocker(state, 'sell', 'planks', 0, 0)).toBe('Nichts auf Lager: Bretter');
    expect(tradeBlocker(state, 'buy', 'gems', 0, 0)).toMatch(/noch kein Händler/);
    expect(tradeBlocker(fresh(), 'sell', 'wood', 1, 1)).toMatch(/Marktplatz/);
  });

  it('findet Herkunft und Verwendung einer Ware', () => {
    const state = makeDemo(fresh(), 2, 30);
    expect(producers(state, 'planks').map((w) => w.recipe.id)).toEqual(['planks']);
    expect(consumers(state, 'planks').map((w) => w.recipe.id)).toContain('tools');
    const lines = flowLines(state, 'food', analyse(state).rates, 'sinks');
    expect(lines.map((l) => l.label)).toContain('Bevölkerung');
  });
});

describe('Mengenwahl', () => {
  it('nutzt glatte Schritte', () => {
    expect([10, 100, 1000, 24_000].map(stepFor)).toEqual([1, 5, 50, 1000]);
  });

  it('setzt Schnellmengen und sperrt bei leerem Vorrat', () => {
    const picked: number[] = [];
    const { rerender } = render(<AmountPicker label="Menge" value={1} max={200} onChange={(n) => picked.push(n)} />);
    fireEvent.click(screen.getByText('25 %'));
    fireEvent.click(screen.getByText('Alles'));
    expect(picked).toEqual([50, 200]);
    rerender(<AmountPicker label="Menge" value={0} max={0} onChange={(n) => picked.push(n)} />);
    expect((screen.getByText('Alles') as HTMLButtonElement).disabled).toBe(true);
  });
});
