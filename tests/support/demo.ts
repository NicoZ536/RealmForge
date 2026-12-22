/**
 * Baut für Tests und Bildschirmfotos ein plausibles Reich eines Zeitalters auf.
 * Im Vite-Entwicklungsserver aus der Seite heraus nutzbar:
 *   const { game } = await import('/src/store/index.ts');
 *   const { makeDemo } = await import('/tests/support/demo.ts');
 *   makeDemo(game.getState(), 3); game.publish();
 */
import { BUILDINGS } from '../../src/game/data/buildings';
import { KINGDOMS } from '../../src/game/data/kingdoms';
import { REGIONS } from '../../src/game/data/regions';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { TECHS } from '../../src/game/data/techs';
import { derived, touch } from '../../src/game/engine/derived';
import { simulate } from '../../src/game/engine/simulate';
import type { AgeIndex, BuildingTypeId, GameState } from '../../src/game/types';
import { availableRecipes, checkPlacement, findSpot, isUnlocked, maxCountOf, maxLevelOf } from '../../src/game/systems/buildings';
import { assignFree } from '../../src/game/systems/population';

/** Wie viele Exemplare je Gebäudeart die Stadt anstrebt. */
const COPIES: Partial<Record<BuildingTypeId, number>> = {
  lumberjack: 2, quarry: 2, farm: 4, well: 3, mine: 3, sawmill: 2, stonemason: 2, smelter: 2, livestock: 2, watchtower: 2,
};

function push(state: GameState, type: BuildingTypeId, x: number, y: number, level: number): void {
  const def = BUILDINGS.find((b) => b.id === type)!;
  const uid = state.nextId++;
  state.buildings.push({
    uid, type, level, x, y, rot: 0, region: def.region ?? null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: state.nextId++, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  });
  const b = state.buildings[state.buildings.length - 1]!;
  const recipes = availableRecipes(state, b);
  const same = state.buildings.filter((o) => o.type === type).length - 1;
  b.recipe = recipes[same % Math.max(1, recipes.length)] ?? null;
  touch(state);
}

export function makeDemo(state: GameState, age: AgeIndex, seconds = 180): GameState {
  state.age = age;
  state.level = 1 + age * 6;
  state.talentPoints = 3;
  state.research.done = TECHS.filter((t) => t.age < age || (t.age === age && t.row <= 2)).map((t) => t.id);
  if (age >= 2) {
    REGIONS.filter((r) => r.age < age || (r.age === age && age === 2)).forEach((r, i) => {
      state.regions[r.id] = { status: i === 3 ? 'discovered' : 'claimed', exploreLeft: 0, road: Math.min(3, age - 1), outpost: Math.min(5, age - 1), challengeDone: false };
    });
  }
  if (age >= 3) for (const k of KINGDOMS) if (k.age <= age) Object.assign(state.kingdoms[k.id], { discovered: true, relation: 25 + k.age * 8 });
  touch(state);

  for (const b of state.buildings) b.level = Math.max(1, maxLevelOf(state, b.type) - 1);
  // Hauptstraße als Achse, damit die Stadt gewachsen aussieht.
  for (let i = -4 - age; i <= 5 + age; i++) {
    for (const [x, y] of [[20 + i, 21], [22, 21 + i]] as const) if (checkPlacement(state, 'road', x, y, 0).ok) push(state, 'road', x, y, 1);
  }
  const spread = [[20, 23], [24, 20], [18, 24], [25, 24], [16, 20], [21, 27], [27, 21], [15, 24]] as const;
  let n = 0;
  const homes = BUILDINGS.filter((b) => b.category === 'housing' && b.age <= age && b.age >= age - 2);
  const order = BUILDINGS.filter((b) => b.category !== 'housing' && b.category !== 'decor' && b.category !== 'regional' && b.id !== 'townhall');
  for (const def of order) {
    if (!isUnlocked(state, def.id)) continue;
    const copies = Math.min(maxCountOf(state, def.id), COPIES[def.id] ?? 1);
    for (let c = 0; c < copies; c++) {
      const near = spread[n++ % spread.length]!;
      const spot = findSpot(state, def.id, near[0], near[1]);
      if (spot) push(state, def.id, spot.x, spot.y, Math.max(1, maxLevelOf(state, def.id) - 1 - (n % 2)));
    }
  }
  for (let i = 0; i < 6 + age * 4; i++) {
    const def = homes[i % homes.length]!;
    const near = spread[n++ % spread.length]!;
    const spot = findSpot(state, def.id, near[0], near[1]);
    if (spot) push(state, def.id, spot.x, spot.y, 1 + (i % def.maxLevel));
  }
  for (const def of BUILDINGS) {
    if (def.region && state.regions[def.region].status === 'claimed' && isUnlocked(state, def.id)) push(state, def.id, -1, -1, Math.max(1, age));
  }
  for (const id of RESOURCE_IDS) state.resources[id] = Math.floor(derived(state).capacity[id] * 0.6);
  for (const id of RESOURCE_IDS) if (state.resources[id] > 0) state.seen[id] = true;
  state.population.total = Math.floor(derived(state).popCap * 0.95);
  if (age >= 2) Object.assign(state.military.troops, { militia: 6 + age * 2, spearman: age * 4, archer: age * 4, knight: age >= 4 ? 10 : 0 });
  touch(state);
  assignFree(state);
  simulate(state, seconds);
  return state;
}
