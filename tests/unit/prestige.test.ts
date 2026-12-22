import { describe, expect, it } from 'vitest';
import { PRESTIGE } from '../../src/game/data/balance-prestige';
import { HERITAGES, PERK_MAP, PERKS } from '../../src/game/data/prestige';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { TECH_MAP, TECHS } from '../../src/game/data/techs';
import { WONDER_IDS, WONDER_MAP, WONDERS } from '../../src/game/data/wonders';
import { derived, mod, touch } from '../../src/game/engine/derived';
import { getMetric } from '../../src/game/engine/metrics';
import { capacity, exceedsCapacity } from '../../src/game/engine/resources';
import { simulate } from '../../src/game/engine/simulate';
import { createGame } from '../../src/game/engine/state';
import type { AgeIndex, Building, BuildingTypeId, GameState, RegionId } from '../../src/game/types';
import { buyPerk, dynastyBlocker, foundDynasty, heritageChoices, perkCost, prestigePreview } from '../../src/game/systems/prestige';
import {
  activeWonder, buildGlory, gloryCost, startWonderStage, tickWonders, wonderBlocker, wonderProgress, wonderStageCost, wonderStageDuration,
} from '../../src/game/systems/wonders';

function add(state: GameState, type: BuildingTypeId, level: number): void {
  const b: Building = {
    uid: state.nextId++, type, level, x: 0, y: 0, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: 0, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  state.buildings.push(b);
  touch(state);
}

/** Ein typisches Reich beim Erreichen des jeweiligen Zeitalters. */
function realm(age: AgeIndex): GameState {
  const state = createGame({ kingdomName: 'Altreich', rulerName: 'Berta', seed: 9, now: 1234 });
  const stats = { 4: [26, 27, 3, 430, 1.2e6], 5: [36, 42, 5, 1150, 2e7], 6: [45, 56, 7, 2700, 4e8] }[age as 4 | 5 | 6] ?? [5, 3, 0, 40, 1e4];
  const [level = 1, techs = 0, regions = 0, pop = 0, value = 0] = stats;
  state.age = age;
  state.level = level;
  state.research.done = Array.from({ length: techs }, (_, i) => `alt_${i}`);
  (['dark_forest', 'mountains', 'fertile_plains', 'coast', 'desert', 'northlands', 'ruins'] as RegionId[]).slice(0, regions).forEach((id) => {
    state.regions[id].status = 'claimed';
  });
  state.population.total = pop;
  state.counters['produced.wood'] = value;
  state.counters['traded.gold'] = 500;
  state.time = 90000;
  if (age === 6) state.wonders.lighthouse.stage = 3;
  touch(state);
  return state;
}

const options = (state: GameState) => ({ rulerName: 'Konrad', kingdomName: 'Neureich', heritage: heritageChoices(state)[0]?.id ?? '', seed: 77 });

function playNewDynasty(): string {
  const state = realm(4);
  foundDynasty(state, options(state));
  simulate(state, 900);
  return JSON.stringify(state);
}

/** Lagerausbau am Ende des Imperiums bzw. im Goldenen Zeitalter. */
const storageRealm = (age: AgeIndex, warehouse: number, treasury: number): GameState => {
  const state = createGame({ kingdomName: 'A', rulerName: 'B', seed: 1, now: 0 });
  state.age = age;
  for (let i = 0; i < 4; i++) add(state, 'warehouse', warehouse);
  add(state, 'treasury', treasury);
  add(state, 'bank', treasury);
  for (const type of ['wonder', 'cathedral', 'magetower'] as const) add(state, type, 1);
  return state;
};
const fill = (state: GameState): void => {
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id);
};

describe('Dynastien', () => {
  it('bringt früh 10–20 und spät 60–120 Punkte', () => {
    expect(prestigePreview(realm(3))).toMatchObject({ available: false, points: 0 });
    const early = prestigePreview(realm(4)), empire = prestigePreview(realm(5)), late = prestigePreview(realm(6));
    expect(early.points).toBeGreaterThanOrEqual(10);
    expect(early.points).toBeLessThanOrEqual(20);
    expect(empire.points).toBeGreaterThan(early.points * 1.5);
    expect(late.points).toBeGreaterThanOrEqual(60);
    expect(late.points).toBeLessThanOrEqual(120);
    const full = realm(6);
    for (const id of WONDER_IDS) full.wonders[id].stage = 5;
    full.gloryLevel = 5;
    touch(full);
    expect(prestigePreview(full).points).toBeLessThanOrEqual(130);
    const sum = late.breakdown.reduce((s, p) => s + p.points, 0);
    expect(Math.abs(sum - late.points)).toBeLessThan(1.6);
  });

  it('bietet drei feste, wechselnde Erbschaften', () => {
    const state = realm(4);
    const rng = state.rng;
    const ids = heritageChoices(state).map((h) => h.id);
    expect(new Set(ids).size).toBe(PRESTIGE.heritageOffers);
    expect(heritageChoices(state).map((h) => h.id)).toEqual(ids);
    expect(state.rng).toBe(rng);
    expect(HERITAGES).toHaveLength(8);
  });

  it('prüft alle Eingaben, ohne etwas zu verändern', () => {
    const state = realm(4);
    const before = JSON.stringify(state);
    const good = options(state);
    const other = HERITAGES.find((h) => !heritageChoices(state).includes(h))?.id ?? '';
    for (const bad of [{ ...good, rulerName: '  ' }, { ...good, kingdomName: '' }, { ...good, heritage: other }, { ...good, seed: NaN }, { ...good, rulerName: 'x'.repeat(99) }]) {
      expect(foundDynasty(state, bad).ok).toBe(false);
    }
    expect(foundDynasty(realm(3), good).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
    expect(dynastyBlocker(state, good)).toBeNull();
  });

  it('setzt den Lauf im selben Objekt zurück und bewahrt das Vermächtnis', () => {
    const state = realm(6);
    state.lifetime['produced.wood'] = 10;
    state.quests.achievements = { builder: 2 };
    state.tutorialSeen = ['intro'];
    state.lastSeen = 999999;
    state.prestige.perks = { full_coffers: 5, handed_down: 2, loyal_families: 2, gibts_nicht: 1 };
    const same = state;
    const { points } = prestigePreview(state);
    const choice = options(state);
    derived(state);
    expect(foundDynasty(state, choice)).toEqual({ ok: true, value: points });
    expect(state).toBe(same);
    expect(state).toMatchObject({ age: 0, level: 1, time: 0, createdAt: 1234, lastSeen: 999999, kingdomName: 'Neureich', rulerName: 'Konrad', gloryLevel: 0, counters: {}, tutorialSeen: ['intro'] });
    expect(state.quests.achievements).toEqual({ builder: 2 });
    expect(state.lifetime['produced.wood']).toBe(4e8 + 10);
    expect(state.lifetime.playtime).toBe(90000);
    expect(state.prestige).toMatchObject({ count: 1, points, totalPoints: points, heritage: choice.heritage });
    expect(state.prestige.chronicle).toEqual([{ ruler: 'Berta', kingdom: 'Altreich', age: 6, level: 45, points, playtime: 90000 }]);
    expect(getMetric(state, 'wonder.stages')).toBe(0);
    // Startvorteile, begrenzt durch Lager und Wohnraum.
    expect(state.resources.wood).toBe(capacity(state, 'wood'));
    expect(state.resources.planks).toBe(200);
    expect(state.research.done).toEqual(['flax', 'charcoal'].filter((t) => TECH_MAP[t]));
    expect(state.population.total).toBeGreaterThan(3);
    expect(state.population.total).toBeLessThanOrEqual(derived(state).popCap);
    for (const id of RESOURCE_IDS) expect(state.resources[id]).toBeLessThanOrEqual(capacity(state, id));
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    simulate(state, 600);
    for (const id of RESOURCE_IDS) expect(state.resources[id]).toBeGreaterThanOrEqual(0);
  });

  it('ist deterministisch', () => {
    expect(playNewDynasty()).toBe(playNewDynasty());
  });
});

describe('Vermächtnisse', () => {
  it('haben gültige Daten', () => {
    expect(PERKS.length).toBeGreaterThanOrEqual(16);
    for (const p of PERKS) {
      if (p.requires) expect(PERK_MAP[p.requires]).toBeDefined();
      expect(p.effectsPerRank.length > 0 || p.start).toBeTruthy();
      if (TECHS.length > 0) for (const t of p.start?.techs ?? []) expect(TECH_MAP[t], t).toBeDefined();
      for (let r = 1; r < p.maxRank; r++) expect(perkCost(p, r)).toBeGreaterThanOrEqual(perkCost(p, r - 1));
    }
  });

  it('lassen sich mit Punkten kaufen und wirken sofort', () => {
    const state = realm(4);
    expect(buyPerk(state, 'heir_labour').ok).toBe(false);
    state.prestige.points = 30;
    const base = mod(state, 'prod.all');
    expect(buyPerk(state, 'heir_labour')).toEqual({ ok: true, value: 1 });
    expect(mod(state, 'prod.all')).toBeCloseTo(base + 0.2);
    expect(state.prestige.points).toBe(28);
    expect(buyPerk(state, 'handed_down').ok).toBe(false);
    expect(buyPerk(state, 'gibts_nicht').ok).toBe(false);
    const wood = state.resources.wood;
    expect(buyPerk(state, 'full_coffers').ok).toBe(true);
    expect(state.resources.wood).toBe(wood + 120);
    expect(buyPerk(state, 'stewards_oath').ok).toBe(true);
    expect(buyPerk(state, 'stewards_oath').ok).toBe(false);
  });

  it('kosten insgesamt mehrere Dynastien', () => {
    const total = PERKS.reduce((s, p) => s + Array.from({ length: p.maxRank }, (_, r) => perkCost(p, r)).reduce((a, b) => a + b, 0), 0);
    expect(total).toBeGreaterThan(500);
    expect(total).toBeLessThan(2500);
  });
});

describe('Weltwunder', () => {
  it('passen in die Lager ihres Zeitalters', () => {
    const empire = storageRealm(5, 11, 8), golden = storageRealm(6, 15, 11);
    expect(WONDERS.map((w) => w.id)).toEqual(WONDER_IDS);
    for (const w of WONDERS) {
      expect(w.stages).toHaveLength(5);
      w.stages.forEach((s, i) => expect(exceedsCapacity(i < 3 ? empire : golden, s.cost), `${w.id} ${i + 1}`).toEqual([]));
    }
  });

  it('wachsen Etappe für Etappe, immer nur eines zugleich', () => {
    const state = storageRealm(5, 11, 8);
    const bare = storageRealm(5, 11, 8);
    bare.buildings = bare.buildings.filter((b) => b.type !== 'wonder');
    touch(bare);
    fill(bare);
    expect(startWonderStage(bare, 'lighthouse').ok).toBe(false);
    expect(wonderBlocker(state, 'lighthouse')).toContain('Es fehlt');
    fill(state);
    const cost = wonderStageCost(state, 'lighthouse');
    const stone = state.resources.stone;
    expect(startWonderStage(state, 'lighthouse').ok).toBe(true);
    expect(state.resources.stone).toBeCloseTo(stone - (cost?.stone ?? 0));
    expect(activeWonder(state)).toBe('lighthouse');
    fill(state);
    expect(startWonderStage(state, 'lighthouse').ok).toBe(false);
    expect(startWonderStage(state, 'world_tree').ok).toBe(false);
    const seconds = Math.ceil(wonderStageDuration(state, 'lighthouse'));
    const before = mod(state, 'trade.capacity');
    for (let i = 0; i < seconds - 1; i++) tickWonders(state, 1);
    expect(state.wonders.lighthouse.stage).toBe(0);
    expect(wonderProgress(state, 'lighthouse')?.fraction).toBeGreaterThan(0.99);
    tickWonders(state, 1);
    tickWonders(state, 1);
    expect(state.wonders.lighthouse).toEqual({ stage: 1, buildLeft: 0 });
    expect(mod(state, 'trade.capacity')).toBeCloseTo(before + 0.2);
    expect(state.counters.wonderStages).toBe(1);
    state.wonders.lighthouse.stage = WONDER_MAP.lighthouse.stages.length;
    expect(startWonderStage(state, 'lighthouse').ok).toBe(false);
    for (const id of RESOURCE_IDS) expect(state.resources[id]).toBeGreaterThanOrEqual(0);
  });

  it('Ruhmesprojekte werden teurer und bleiben endlos bezahlbar', () => {
    const state = storageRealm(6, 15, 12);
    state.age = 5;
    fill(state);
    expect(buildGlory(state).ok).toBe(false);
    state.age = 6;
    touch(state);
    let last = 0;
    for (let i = 0; i < 40; i++) {
      fill(state);
      const gold = gloryCost(state).gold ?? 0;
      expect(gold).toBeGreaterThanOrEqual(last);
      last = gold;
      expect(buildGlory(state)).toEqual({ ok: true, value: i + 1 });
    }
    expect(mod(state, 'prod.all')).toBeGreaterThan(0.8);
  });
});
