import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runBot, type RunResult } from '../../scripts/lib/bot';
import { AGES } from '../../src/game/data/ages';
import { REGION } from '../../src/game/data/balance-world';
import { BUILD } from '../../src/game/data/balance';
import { BUILDING_MAP, BUILDINGS } from '../../src/game/data/buildings';
import { MAIN_QUESTS } from '../../src/game/data/quests';
import { REGIONS } from '../../src/game/data/regions';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { TECHS } from '../../src/game/data/techs';
import { WONDERS } from '../../src/game/data/wonders';
import { touch } from '../../src/game/engine/derived';
import { capacity, entries } from '../../src/game/engine/resources';
import { setSignalSink } from '../../src/game/engine/signals';
import { simulate, tick } from '../../src/game/engine/simulate';
import { createGame } from '../../src/game/engine/state';
import { buildingCost, maxCountOf, maxLevelOf } from '../../src/game/systems/buildings';
import { outpostUpgradeCost, roadUpgradeCost } from '../../src/game/systems/regions';
import type { AgeIndex, BuildingTypeId, Cost, GameState } from '../../src/game/types';

const MINUTE = 60, HOUR = 3600;
const copy = (state: GameState): GameState => structuredClone(state);
/** Vollendete Bauten und Ausbauten. Die Summe der Stufen taugt nicht als Maß: Beim Umbau alter Häuser sinkt sie vorübergehend. */
const finished = (state: GameState): number => (state.counters['built'] ?? 0) + (state.counters['upgraded'] ?? 0);

/** Bestände, Bewohner und Zufriedenheit müssen immer endlich und nicht negativ sein. */
function expectSound(state: GameState): void {
  for (const id of RESOURCE_IDS) {
    expect(Number.isFinite(state.resources[id]) && state.resources[id] >= 0, `${id}: ${state.resources[id]}`).toBe(true);
    expect(state.resources[id], id).toBeLessThanOrEqual(capacity(state, id) + 1e-6);
  }
  expect(state.population.total).toBeGreaterThan(0);
  expect(JSON.stringify(state)).not.toMatch(/NaN|Infinity/);
}

/** Reich mit den größten Lagern, die ein Zeitalter zulässt, ohne Boni aus Forschung oder Talenten. */
function biggestStores(age: AgeIndex): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 1, now: 0 });
  const template = state.buildings[0]!;
  state.age = age;
  state.buildings = [];
  for (const type of ['townhall', 'warehouse', 'bank', 'treasury'] as BuildingTypeId[]) {
    if (BUILDING_MAP[type].age > age) continue;
    for (let i = 0; i < maxCountOf(state, type); i++) state.buildings.push({ ...template, uid: state.nextId++, type, level: maxLevelOf(state, type) });
  }
  touch(state);
  return state;
}

function expectFits(state: GameState, cost: Cost, label: string): void {
  for (const [res, n] of entries(cost)) expect(n, `${label}: ${res}`).toBeLessThanOrEqual(capacity(state, res));
}

/** Momentaufnahmen je Zeitalter aus einem durchgespielten Lauf. */
const snapshots = new Map<number, GameState>();
let long: RunResult;

beforeAll(() => {
  setSignalSink(null);
  long = runBot({
    profile: 'aktiv', seed: 1, until: 60 * HOUR, stopAge: 4, offlineStep: 10, sampleEvery: 20 * MINUTE,
    onSample: (state) => void snapshots.set(state.age, copy(state)),
  });
}, 90_000);
afterAll(() => void setSignalSink(null));

describe('Tempo', () => {
  const at = (run: RunResult, age: number): number => run.ages.find((a) => a.age === age)?.wall ?? Infinity;

  for (const seed of [2, 3]) {
    it(`führt mit Seed ${seed} in der vorgesehenen Zeit ins Dorf- und ins Mittelalter`, () => {
      const run = runBot({ profile: 'aktiv', seed, until: 2.5 * HOUR, stopAge: 2 });
      expect(at(run, 1)).toBeGreaterThan(11 * MINUTE);
      expect(at(run, 1)).toBeLessThan(21 * MINUTE);
      expect(at(run, 2)).toBeGreaterThan(55 * MINUTE);
      expect(at(run, 2)).toBeLessThan(130 * MINUTE);
      expect(run.problems).toEqual([]);

      const early = run.actions.filter((a) => a.play < 15 * MINUTE);
      expect(early.find((a) => a.what.startsWith('build'))?.play ?? Infinity).toBeLessThan(MINUTE);
      const gaps = early.map((a, i) => a.play - (early[i - 1]?.play ?? 0));
      expect(Math.max(...gaps)).toBeLessThanOrEqual(60);
      expect((15 * MINUTE) / early.length).toBeLessThan(15);
      expectSound(run.state);
    }, 60_000);
  }

  it('erreicht Handelszeitalter und Königreich ohne Stillstand', () => {
    expect(at(long, 3)).toBeGreaterThan(5 * HOUR);
    expect(at(long, 3)).toBeLessThan(15 * HOUR);
    expect(at(long, 4)).toBeGreaterThan(20 * HOUR);
    expect(at(long, 4)).toBeLessThan(50 * HOUR);
    expect(long.problems).toEqual([]);
    expect(Math.max(0, ...long.idles.map((i) => i.seconds))).toBeLessThan(10 * MINUTE);
  });
});

describe('Erreichbarkeit', () => {
  it('jede Gebäudestufe passt spätestens im letzten Zeitalter in die Lager', () => {
    const state = biggestStores(6);
    for (const b of BUILDINGS) if (b.category !== 'decor') expectFits(state, buildingCost(state, b.id, maxLevelOf(state, b.id), 0), `${b.name} ${maxLevelOf(state, b.id)}`);
  });

  it('Aufstieg, Forschung, Regionen und Wunder passen in die Lager ihres Zeitalters', () => {
    for (const { index } of AGES) {
      const state = biggestStores(index);
      const next = AGES[index + 1];
      if (next) expectFits(state, next.cost, `Aufstieg ${next.name}`);
      for (const t of TECHS) if (t.age === index) expectFits(state, t.cost, t.name);
      for (const r of REGIONS) {
        if (r.age === index) { expectFits(state, r.explore.cost, `${r.name} erkunden`); expectFits(state, r.claim.cost, `${r.name} erschließen`); }
        if (Math.min(6, r.age + 1) !== index) continue;
        expectFits(state, r.challenge.cost, r.challenge.name);
        state.regions[r.id].road = REGION.maxRoad - 1;
        state.regions[r.id].outpost = REGION.maxOutpost - 1;
        expectFits(state, roadUpgradeCost(state, r.id), `${r.name}, Straße`);
        expectFits(state, outpostUpgradeCost(state, r.id), `${r.name}, Außenposten`);
      }
      if (index === 6) for (const w of WONDERS) for (const s of w.stages) expectFits(state, s.cost, s.name);
    }
  });

  it('jede Hauptquest und jeder Aufstieg ist in seinem Zeitalter erfüllbar', () => {
    const check = (metric: string, min: number, age: number, label: string): void => {
      const [area, kind, id] = metric.split('.');
      if (area === 'building' && (kind === 'level' || kind === 'count')) {
        const def = BUILDING_MAP[id as BuildingTypeId];
        expect(def.age, label).toBeLessThanOrEqual(age);
        if (kind === 'level') expect(min, label).toBeLessThanOrEqual(Math.min(def.maxLevel, BUILD.levelCapByAge[age] ?? 0));
        else expect(min, label).toBeLessThanOrEqual(def.maxCount?.[age] ?? Infinity);
      } else if (metric === 'tech.total') expect(min, label).toBeLessThanOrEqual(TECHS.filter((t) => t.age <= age).length);
      else if (area === 'tech' && kind) expect(TECHS.find((t) => t.id === kind)?.age, label).toBeLessThanOrEqual(age);
      else if (metric === 'region.claimed') expect(min, label).toBeLessThanOrEqual(REGIONS.filter((r) => r.age <= age).length);
    };
    let age = 0;
    for (const quest of MAIN_QUESTS) {
      const rise = quest.objectives.find((o) => o.metric === 'age');
      if (rise) { age = rise.target; continue; }
      for (const o of quest.objectives) check(o.metric, o.target, age, quest.name);
    }
    expect(age).toBe(6);
    for (const def of AGES) for (const r of def.requirements) check(r.metric, r.min, def.index - 1, def.name);
  });
});

describe('Keine Sackgassen', () => {
  const ruin: Record<string, (state: GameState) => void> = {
    'ohne Gold': (s) => { s.resources.gold = 0; },
    'ohne Nahrung und Wasser': (s) => { s.resources.food = 0; s.resources.water = 0; },
    'mit leeren Lagern und ohne Arbeiter': (s) => { for (const id of RESOURCE_IDS) s.resources[id] = 0; for (const b of s.buildings) b.workers = 0; },
    'mit vollen Lagern': (s) => { for (const id of RESOURCE_IDS) s.resources[id] = capacity(s, id); },
    'nach verlorenen Überfällen': (s) => {
      for (const id of Object.keys(s.military.troops) as (keyof GameState['military']['troops'])[]) s.military.troops[id] = 0;
      for (const id of ['gold', 'food', 'wood', 'stone', 'grain', 'clay'] as const) s.resources[id] *= 0.5;
      s.population.happiness = 5;
    },
  };
  for (const [name, spoil] of Object.entries(ruin)) {
    it(`erholt sich ${name}`, () => {
      for (const age of [0, 1, 3]) {
        const state = copy(snapshots.get(age)!);
        spoil(state);
        touch(state);
        // Eine Nacht sich selbst überlassen …
        const left = copy(state);
        simulate(left, 8 * HOUR);
        expectSound(left);
        expect(left.resources.gold, `${name}, Zeitalter ${age}`).toBeGreaterThan(0);
        expect(left.population.total).toBeGreaterThanOrEqual(Math.min(3, state.population.total));
        // … und danach geht es beim Spielen wieder aufwärts.
        const before = finished(left);
        const run = runBot({ profile: 'aktiv', seed: 5, until: 20 * MINUTE, state: left });
        expect(finished(run.state), `${name}, Zeitalter ${age}`).toBeGreaterThan(before);
        expect(run.problems).toEqual([]);
        expectSound(run.state);
      }
    }, 60_000);
  }
});

describe('Abwesenheit', () => {
  it('bringt bei gleicher Zeit genau so viel wie offenes Spiel', () => {
    for (const age of [1, 3]) {
      const online = copy(snapshots.get(age)!), offline = copy(online);
      for (let i = 0; i < 2 * HOUR; i++) tick(online);
      simulate(offline, 2 * HOUR);
      expect(offline).toEqual(online);
      expectSound(offline);
    }
  });
});
