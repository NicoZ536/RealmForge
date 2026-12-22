/** Kleine, gezielt gebaute Reiche für Systemtests. Für gewachsene Städte siehe demo.ts. */
import { BUILDING_MAP } from '../../src/game/data/buildings';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { touch } from '../../src/game/engine/derived';
import { tick } from '../../src/game/engine/simulate';
import { capacity } from '../../src/game/engine/resources';
import { createGame } from '../../src/game/engine/state';
import { availableRecipes } from '../../src/game/systems/buildings';
import type { AgeIndex, Building, BuildingTypeId, GameState } from '../../src/game/types';

export const newRealm = (seed = 7): GameState => createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });

/** Reich eines Zeitalters mit geräumigen, vollen Lagern und viel freiem Volk, aber ohne Forschung. */
export function richRealm(age: AgeIndex, seed = 7): GameState {
  const state = newRealm(seed);
  state.age = age;
  for (let i = 0; i < 4; i++) addBuilding(state, 'warehouse', 10);
  for (let i = 0; i < 2; i++) addBuilding(state, 'treasury', 10);
  for (let i = 0; i < 12; i++) addBuilding(state, 'woodhouse', 5);
  state.population.total = 200;
  touch(state);
  fill(state);
  return state;
}

export function fill(state: GameState, share = 1): void {
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) * share;
}

/** Stellt ein fertiges Gebäude ohne Kosten und Platzprüfung auf; Wege und Lage spielen in diesen Tests keine Rolle. */
export function addBuilding(state: GameState, type: BuildingTypeId, level = 1, workers = 0): Building {
  const b: Building = {
    uid: state.nextId++, type, level, x: -50, y: -50, rot: 0, region: BUILDING_MAP[type].region ?? null, workers, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: state.nextId++, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  b.recipe = availableRecipes(state, b)[0] ?? null;
  state.buildings.push(b);
  touch(state);
  return b;
}

/** Lässt die Zeit laufen, bis die Bedingung gilt; gibt die Sekunden zurück oder Infinity. */
export function runUntil(state: GameState, done: () => boolean, limit = 3600): number {
  for (let i = 0; i < limit; i++) {
    if (done()) return i;
    tick(state);
  }
  return done() ? limit : Infinity;
}
