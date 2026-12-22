import { describe, expect, it } from 'vitest';
import { AGES } from '../../src/game/data/ages';
import { derived, touch } from '../../src/game/engine/derived';
import { computeRates } from '../../src/game/engine/rates';
import { tick } from '../../src/game/engine/simulate';
import { findSpot, isUnlocked, placeBuilding, upgradeBlocker, upgradeBuilding } from '../../src/game/systems/buildings';
import { gather } from '../../src/game/systems/gathering';
import { advanceAge } from '../../src/game/systems/progression';
import { setWorkers } from '../../src/game/systems/population';
import type { BuildingTypeId, GameState } from '../../src/game/types';
import { makeDemo } from '../support/demo';
import { newRealm, runUntil } from '../support/realm';

const get = (state: GameState, uid: number) => derived(state).byUid.get(uid)!;

/** Sammelt von Hand, bis die Aktion gelingt; genau so beginnt jedes Spiel. */
function earn(state: GameState, attempt: () => boolean, what: string): void {
  for (let i = 0; i < 4000; i++) {
    if (attempt()) return;
    for (const id of ['wood', 'stone', 'food'] as const) gather(state, id);
    if (i % 3 === 0) tick(state);
  }
  throw new Error(`${what} nicht erreicht`);
}
function build(state: GameState, type: BuildingTypeId): number {
  let uid = 0;
  earn(state, () => {
    const spot = findSpot(state, type, 22, 22);
    const placed = spot ? placeBuilding(state, type, spot.x, spot.y) : null;
    if (placed?.ok) uid = placed.value;
    return placed?.ok === true;
  }, type);
  expect(runUntil(state, () => get(state, uid).level > 0)).toBeLessThan(3600);
  return uid;
}

describe('Bauen, Ausbauen, Holz zu Brettern', () => {
  it('führt vom ersten Handgriff bis zum ersten Brett', () => {
    const state = newRealm();

    // Bauen: Das Lager entsteht, wird besetzt und liefert ohne weiteres Zutun Holz.
    const camp = build(state, 'lumberjack');
    expect(get(state, camp).workers).toBeGreaterThan(0);
    state.resources.wood = 0;
    for (let i = 0; i < 60; i++) tick(state);
    expect(state.resources.wood).toBeGreaterThan(0);
    const slow = computeRates(state).wood.produced;

    // Ausbauen: Eine Stufe mehr heißt mehr Holz.
    for (const type of ['well', 'farm', 'tent', 'tent'] as const) build(state, type);
    earn(state, () => upgradeBuilding(state, camp).ok, upgradeBlocker(state, get(state, camp)) ?? 'Ausbau');
    expect(runUntil(state, () => get(state, camp).level === 2)).toBeLessThan(3600);
    setWorkers(state, camp, 99);
    expect(computeRates(state).wood.produced).toBeGreaterThan(slow);

    // Kette: Im Dorfzeitalter wird aus dem Holz des Lagers Brett um Brett.
    expect(isUnlocked(state, 'sawmill')).toBe(false);
    expect(advanceAge(state).ok).toBe(false);
    state.age = 1;
    state.resources.gold = 200;
    const mill = build(state, 'sawmill');
    expect(get(state, mill).recipe).toBe('planks');
    setWorkers(state, mill, 1);
    state.resources.wood = 0;
    state.resources.planks = 0;
    expect(runUntil(state, () => state.resources.planks >= 5)).toBeLessThan(3600);
    expect(state.counters['consumed.wood']).toBeGreaterThan(0);
    expect(state.counters['produced.planks']).toBeGreaterThanOrEqual(5);
    // Ohne Holz steht die Säge und sagt, warum.
    get(state, camp).paused = true;
    state.resources.wood = 0;
    expect(runUntil(state, () => get(state, mill).status === 'noInput', 600)).toBeLessThan(600);
  });

  it('hält den Aufstieg in ein neues Zeitalter in der Chronik fest', () => {
    const state = makeDemo(newRealm(), 1, 5);
    get(state, state.buildings.find((b) => b.type === 'townhall')!.uid).level = 5;
    state.population.total = 90;
    Object.assign(state.resources, AGES[2]!.cost);
    touch(state);
    expect(advanceAge(state)).toEqual({ ok: true, value: 2 });
    expect(state.log.map((l) => l.text)).toContain('Ein neues Zeitalter beginnt: Mittelalter.');
  });
});
