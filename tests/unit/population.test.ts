import { describe, expect, it } from 'vitest';
import { POPULATION, PRODUCTION } from '../../src/game/data/balance';
import { derived, touch } from '../../src/game/engine/derived';
import { simulate } from '../../src/game/engine/simulate';
import {
  assignFree, changePopulation, diet, festivalCost, freeCitizens, growthPerMinute, happinessBreakdown, happinessTarget, holdFestival, optimizeWorkers, popCap, setAutoAssign, setWorkers,
  tickPopulation, trainProfession, workersByProfession,
} from '../../src/game/systems/population';
import { buildingSpeed } from '../../src/game/systems/production';
import { addBuilding, fill, newRealm, richRealm } from '../support/realm';

describe('Wachstum', () => {
  it('füllt den Wohnraum und niemals mehr', () => {
    const state = newRealm();
    addBuilding(state, 'hut', 2);
    for (let i = 0; i < 1800; i++) { fill(state); tickPopulation(state, 1); expect(state.population.total).toBeLessThanOrEqual(popCap(state)); }
    expect(state.population.total).toBe(popCap(state));
    expect(growthPerMinute(state)).toBe(0);
  });

  it('Hunger lässt Bewohner fortziehen, aber nie unter die Grenze', () => {
    const state = richRealm(1);
    state.population.total = popCap(state);
    touch(state);
    for (let i = 0; i < 6 * 3600; i++) { fill(state, 0); tickPopulation(state, 1); }
    const floor = Math.max(POPULATION.minimum, Math.floor(popCap(state) * POPULATION.floorShare));
    expect(state.population.total).toBeLessThan(popCap(state));
    expect(state.population.total).toBeGreaterThanOrEqual(floor);
    expect(state.population.foodSupply).toBeLessThan(0.1);
  });

  it('verbraucht mit doppelt so vielen Bewohnern doppelt so viel', () => {
    const state = richRealm(1);
    state.population.total = 50;
    const small = diet(state).water!;
    state.population.total = 100;
    expect(diet(state).water).toBeCloseTo(small * 2);
  });

  it('wer fortzieht, verlässt zuerst die unwichtigsten Betriebe', () => {
    const state = richRealm(1);
    const low = addBuilding(state, 'lumberjack', 3, 2), high = addBuilding(state, 'farm', 3, 2);
    low.priority = 0;
    high.priority = 2;
    state.population.total = 4;
    touch(state);
    changePopulation(state, -1);
    expect([low.workers, high.workers]).toEqual([1, 2]);
    expect(freeCitizens(state)).toBe(0);
  });
});

describe('Arbeit', () => {
  it('Zuteilung achtet auf freie Bewohner und Stellen', () => {
    const state = richRealm(1), camp = addBuilding(state, 'lumberjack', 1);
    state.population.total = 1;
    touch(state);
    expect(setWorkers(state, camp.uid, 2).ok).toBe(false);
    expect(setWorkers(state, camp.uid, 1).ok).toBe(true);
    state.population.total = 100;
    touch(state);
    expect(setWorkers(state, camp.uid, 999).ok).toBe(true);
    expect(camp.workers).toBe(workersByProfession(state).woodcutter.slots);
  });

  it('verteilt automatisch und lässt ruhende Betriebe aus', () => {
    const state = richRealm(1), farm = addBuilding(state, 'farm', 2), camp = addBuilding(state, 'lumberjack', 2), rest = addBuilding(state, 'quarry', 2);
    rest.paused = true;
    state.population.total = 3;
    touch(state);
    expect(assignFree(state)).toBe(3);
    expect(rest.workers).toBe(0);
    expect(farm.workers).toBeGreaterThanOrEqual(camp.workers);
    state.population.total = 40;
    touch(state);
    expect(optimizeWorkers(state).ok).toBe(true);
    expect(derived(state).assigned).toBe(farm.workers + camp.workers);
    expect(rest.workers).toBe(0);
    expect(setAutoAssign(state, true).ok).toBe(false);
  });

  it('Ausbildung macht den ganzen Beruf schneller', () => {
    const early = richRealm(1);
    expect(trainProfession(early, 'woodcutter').ok).toBe(false);
    const state = richRealm(3), camp = addBuilding(state, 'lumberjack', 2, 3), before = buildingSpeed(state, camp);
    fill(state);
    expect(trainProfession(state, 'woodcutter').ok).toBe(true);
    expect(buildingSpeed(state, camp)).toBeGreaterThan(before);
    state.population.training.woodcutter = PRODUCTION.maxTraining;
    expect(trainProfession(state, 'woodcutter').ok).toBe(false);
  });
});

describe('Zufriedenheit', () => {
  it('ist die Summe ihrer ausgewiesenen Teile und pendelt sich dort ein', () => {
    const state = richRealm(2);
    const sum = happinessBreakdown(state).reduce((s, p) => s + p.value, 0);
    expect(happinessTarget(state)).toBeCloseTo(Math.min(100, Math.max(0, sum)));
    state.economy.tax = 4;
    const strict = happinessTarget(state);
    state.economy.tax = 0;
    expect(happinessTarget(state)).toBeGreaterThan(strict);
  });

  it('ein Volksfest hebt die Stimmung und kostet Vorräte', () => {
    const state = richRealm(3);
    addBuilding(state, 'tavern', 2, 2);
    fill(state);
    const before = happinessTarget(state), cost = festivalCost(state), stock = { ...state.resources };
    expect(holdFestival(state)).toMatchObject({ ok: true });
    for (const [res, n] of Object.entries(cost)) expect(state.resources[res as 'gold']).toBeCloseTo(stock[res as 'gold'] - n!);
    expect(happinessTarget(state)).toBeGreaterThan(before);
    expect(holdFestival(state).ok).toBe(false);
  });

  it('bleibt über Stunden in gültigen Grenzen', () => {
    const state = richRealm(2);
    simulate(state, 3 * 3600);
    expect(state.population.happiness).toBeGreaterThanOrEqual(0);
    expect(state.population.happiness).toBeLessThanOrEqual(100);
    expect(Number.isInteger(state.population.total)).toBe(true);
  });
});
