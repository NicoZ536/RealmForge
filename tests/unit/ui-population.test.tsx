// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FESTIVAL, PRODUCTION } from '../../src/game/data/balance';
import { derived, touch } from '../../src/game/engine/derived';
import { createGame } from '../../src/game/engine/state';
import { slotsOf } from '../../src/game/engine/staffing';
import { freeCitizens, growthPerMinute, happinessBreakdown, holdFestival, tickPopulation, trainProfession, trainingCost } from '../../src/game/systems/population';
import { capacity, entries } from '../../src/game/engine/resources';
import type { AgeIndex, GameState } from '../../src/game/types';
import { FIGURE_HEIGHT, FIGURE_KINDS, FIGURE_WIDTH, figureRaster, figureStrip } from '../../src/ui/population/figures';
import { bonusSources, composition, crowd, factors, festival, growth, homes, meals, mood, moodAfter, trainingBlocker, trainingPreview, voice } from '../../src/ui/population/insight';
import { leversFor, topLevers } from '../../src/ui/population/levers';
import { chartRange } from '../../src/ui/population/MoodChart';
import { createMoodLog } from '../../src/ui/population/moodlog';
import { byNeed, dismissAll, groups, keepOrder, staffAll, workplaces } from '../../src/ui/population/workplaces';
import { WorkStepper } from '../../src/ui/population/WorkStepper';
import { makeDemo } from '../support/demo';

const fresh = (): GameState => createGame({ kingdomName: 'Eichental', rulerName: 'Alrik', seed: 7, now: 0 });
const realm = (age: AgeIndex): GameState => makeDemo(fresh(), age, 20);
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Figuren', () => {
  it('zeichnet jede Figur vollständig und mit Schrittbildern', () => {
    for (const kind of FIGURE_KINDS) {
      const { rgba } = figureRaster(kind);
      let solid = 0;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i]! > 200) solid++;
      expect(solid, kind).toBeGreaterThan(90);
      expect(figureStrip(kind)).toMatchObject({ width: FIGURE_WIDTH * 4, height: FIGURE_HEIGHT });
      expect(figureRaster(kind, 1).rgba).not.toEqual(rgba);
    }
  });

  it('bildet die Zusammensetzung des Volkes ab', () => {
    const start = crowd(fresh(), 14);
    expect(start).toEqual(['citizen', 'citizen2', 'child']);
    const state = realm(3);
    const figures = crowd(state, 14);
    expect(figures).toHaveLength(14);
    for (const p of workplaces(state)) if (p.workers > 0) expect(figures).toContain(p.profession);
    expect(figures).toContain('troop');
  });
});

describe('Gründe und Kennzahlen', () => {
  it('teilt alle Einwohner restlos auf', () => {
    for (const age of [0, 2, 5] as const) {
      const c = composition(realm(age));
      expect(c.workers + c.troops + c.free).toBe(c.total);
    }
  });

  it('nennt den Grund, warum niemand zuzieht', () => {
    const state = realm(1);
    state.population.total = composition(state).cap;
    touch(state);
    expect(growth(state)).toMatchObject({ perMinute: 0, next: null });
    expect(growth(state).reasons.find((r) => r.id === 'housing')).toMatchObject({ verdict: 'bad' });
    state.population.total = Math.floor(composition(state).cap / 2);
    state.population.happiness = 25;
    touch(state);
    expect(growth(state).reasons.find((r) => r.id === 'mood')?.verdict).toBe('bad');
    state.population.happiness = 70;
    expect(growth(state).perMinute).toBe(growthPerMinute(state));
    expect(growth(state).next).toBeGreaterThan(0);
  });

  it('sagt die Zufriedenheit so voraus, wie die Simulation sie angleicht', () => {
    let value = 40;
    for (let i = 0; i < 120; i++) value += (70 - value) / 90;
    expect(moodAfter(40, 70, 120)).toBeCloseTo(value, 6);
    expect(mood(10).name).toBe('Aufruhr');
    expect(mood(90).verdict).toBe('good');
  });

  it('erklärt den Speiseplan ohne Rest', () => {
    const list = meals(realm(2));
    expect(list.reduce((s, m) => s + (m.share ?? 0), 0)).toBeCloseTo(1);
    expect(meals(fresh()).filter((m) => m.verdict === 'off').map((m) => m.note)).toEqual(['Ab: Mittelalter', 'Ab: Mittelalter']);
  });

  it('zählt den Wohnraum wie die Simulation', () => {
    const state = realm(4);
    const h = homes(state);
    expect(Math.floor(h.base) + h.bonus).toBe(derived(state).popCap);
  });

  it('löst besondere Umstände vollständig in Quellen auf', () => {
    const state = realm(5);
    const part = happinessBreakdown(state).find((p) => p.id === 'bonus');
    expect(bonusSources(state, 'happiness.flat').reduce((s, b) => s + b.value, 0)).toBeCloseTo(part?.value ?? 0);
  });

  it('gibt den Figuren zu jeder Lage etwas zu sagen', () => {
    for (const state of [fresh(), realm(2), realm(6)]) for (let i = 0; i < 20; i++) expect(voice(state, i).length).toBeGreaterThan(8);
  });
});

describe('Sperrgründe stimmen mit den Aktionen überein', () => {
  it('Ausbildung', () => {
    expect(trainingBlocker(realm(1), 'miner')).toMatch(/Mittelalter/);
    const state = realm(3);
    for (const [res, amount] of entries(trainingCost(state, 'miner'))) state.resources[res] = amount;
    expect(trainingBlocker(state, 'miner')).toBeNull();
    const before = trainingPreview(state, 'miner');
    expect(before.speed).toBe(PRODUCTION.trainingBonus);
    expect(before.wages).toBeGreaterThan(0);
    expect(state.population.training.miner).toBe(0);
    expect(trainProfession(state, 'miner').ok).toBe(true);
    expect(trainingBlocker(state, 'miner')).not.toBeNull();
    state.population.training.miner = PRODUCTION.maxTraining;
    expect(trainingBlocker(state, 'miner')).toBe('Meisterstufe erreicht');
  });

  it('Volksfest', () => {
    expect(festival(realm(0)).blocker).toMatch(/Dorfzeitalter/);
    const state = realm(2);
    for (const [res, amount] of entries(festival(state).cost)) state.resources[res] = Math.min(capacity(state, res), amount + 1);
    expect(festival(state).blocker).toBeNull();
    expect(holdFestival(state).ok).toBe(true);
    expect(festival(state)).toMatchObject({ active: FESTIVAL.duration, cooldown: FESTIVAL.cooldown });
    state.time += FESTIVAL.duration;
    expect(festival(state)).toMatchObject({ active: 0 });
    expect(festival(state).blocker).toMatch(/Nächstes Fest/);
  });
});

describe('Hebel', () => {
  it('verspricht nie mehr, als der Faktor noch hergibt', () => {
    for (const age of [0, 1, 2, 4, 6] as const) {
      const state = realm(age);
      for (const f of factors(state)) for (const l of leversFor(state, f)) {
        if (l.gain !== undefined) expect(l.gain, `${age} ${f.id} ${l.id}`).toBeLessThanOrEqual(f.max - f.value + 1e-6);
      }
      expect(topLevers(state, factors(state), 3).every((l) => l.action !== null)).toBe(true);
    }
  });

  it('rät bei leeren Tellern zuerst zur Versorgung', () => {
    const state = realm(2);
    state.population.foodSupply = 0.3;
    expect(topLevers(state, factors(state), 3)[0]?.factor).toBe('food');
  });

  it('sagt den Gewinn durch volle Besetzung richtig voraus', () => {
    const state = realm(2);
    const healer = state.buildings.find((b) => b.type === 'healer')!;
    healer.workers = 1;
    touch(state);
    const before = factors(state).find((f) => f.id === 'health')!;
    const lever = leversFor(state, before).find((l) => l.id === 'staff')!;
    healer.workers = slotsOf(healer);
    touch(state);
    expect(factors(state).find((f) => f.id === 'health')!.value - before.value).toBeCloseTo(lever.gain!, 5);
  });
});

describe('Wohnraum-Hebel', () => {
  it('sagt den Gewinn eines neuen Hauses samt Boni voraus', () => {
    const state = realm(2);
    state.population.total = derived(state).popCap;
    touch(state);
    const before = factors(state).find((f) => f.id === 'housing')!;
    const lever = leversFor(state, before).find((l) => l.id === 'build')!;
    const type = lever.icon.slice('building:'.length);
    const sample = state.buildings.find((b) => b.type === type)!;
    state.buildings.push({ ...sample, uid: state.nextId++, level: 1 });
    touch(state);
    expect(factors(state).find((f) => f.id === 'housing')!.value - before.value).toBeCloseTo(lever.gain!, 0);
  });
});

describe('Arbeitsplätze', () => {
  it('gruppiert ohne Verlust und stellt leere Stellen voran', () => {
    const state = realm(4);
    const list = workplaces(state);
    const slots = list.reduce((s, p) => s + p.slots, 0);
    expect(slots).toBe(derived(state).slots);
    for (const by of ['profession', 'category'] as const) expect(groups(list, by).reduce((s, g) => s + g.slots, 0)).toBe(slots);
    dismissAll(state, [list[3]!.uid]);
    expect([...workplaces(state)].sort(byNeed)[0]!.uid).toBe(list[3]!.uid);
  });

  it('hält die Reihenfolge fest und hängt Neues an', () => {
    expect(keepOrder([{ uid: 1 }, { uid: 2 }, { uid: 3 }, { uid: 9 }], [3, 7, 1]).map((p) => p.uid)).toEqual([3, 1, 2, 9]);
  });

  it('besetzt und räumt Gruppen, ohne Bürger zu erfinden', () => {
    const state = realm(2);
    const uids = workplaces(state).filter((p) => p.profession === 'farmer').map((p) => p.uid);
    const removed = dismissAll(state, uids);
    expect(removed.ok && removed.value).toBeGreaterThan(0);
    const free = freeCitizens(state);
    const placed = staffAll(state, uids);
    expect(placed.ok && placed.value).toBe(free - freeCitizens(state));
    const c = composition(state);
    expect(c.workers + c.troops + c.free).toBe(c.total);
  });
});

describe('Stimmungsverlauf', () => {
  it('misst in Abständen und beginnt nach einem Sprung neu', () => {
    const log = createMoodLog();
    const state = { time: 0, population: { happiness: 50 } };
    for (let t = 0; t <= 60; t++) { state.time = t; log.record(state); }
    expect(log.read()).toHaveLength(13);
    state.time = 9000;
    log.record(state);
    expect(log.read()).toEqual([{ time: 9000, value: 50 }]);
    state.time = 3;
    log.record(state);
    expect(log.read()).toHaveLength(1);
  });

  it('wählt einen lesbaren Achsenbereich', () => {
    expect(chartRange([62, 63])).toEqual([50, 70]);
    expect(chartRange([99, 100])).toEqual([80, 100]);
    expect(chartRange([2])).toEqual([0, 20]);
  });

  it('nähert sich in der Simulation dem Ziel', () => {
    const state = realm(2);
    state.population.happiness = 10;
    for (let i = 0; i < 60; i++) { state.time++; tickPopulation(state, 1); }
    expect(state.population.happiness).toBeGreaterThan(30);
  });
});

describe('WorkStepper', () => {
  const setup = (props: Partial<Parameters<typeof WorkStepper>[0]> = {}) => {
    const onChange = vi.fn();
    render(<WorkStepper uid={4} value={2} max={5} canAdd label="Farm" onChange={onChange} {...props} />);
    return { onChange, plus: screen.getByLabelText(/zuteilen/), minus: screen.getByLabelText(/abziehen/) };
  };
  it('zählt einen Tipp genau einmal', () => {
    const { onChange, plus } = setup();
    fireEvent.pointerDown(plus, { button: 0 });
    fireEvent.pointerUp(plus);
    fireEvent.click(plus);
    expect(onChange.mock.calls).toEqual([[4, 3]]);
  });
  it('ändert beim Scrollen nichts', () => {
    vi.useFakeTimers();
    const { onChange, plus } = setup();
    fireEvent.pointerDown(plus, { button: 0 });
    fireEvent.pointerCancel(plus);
    vi.advanceTimersByTime(2000);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('wiederholt beim Halten und schluckt den abschließenden Tipp', () => {
    vi.useFakeTimers();
    const { onChange, minus } = setup();
    fireEvent.pointerDown(minus, { button: 0 });
    vi.advanceTimersByTime(600);
    const calls = onChange.mock.calls.length;
    expect(calls).toBeGreaterThan(1);
    fireEvent.pointerUp(minus);
    fireEvent.click(minus);
    expect(onChange).toHaveBeenCalledTimes(calls);
  });
  it('sperrt Plus ohne freie Bürger', () => {
    const { plus } = setup({ canAdd: false });
    expect((plus as HTMLButtonElement).disabled).toBe(true);
  });
});
