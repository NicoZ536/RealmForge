import { beforeEach, describe, expect, it } from 'vitest';
import { EQUIPMENT, MILITARY, RAID } from '@/game/data/balance-world';
import { REGION_MAP } from '@/game/data/regions';
import { RESOURCE_IDS, RESOURCE_MAP } from '@/game/data/resources';
import { TECH_MAP } from '@/game/data/techs';
import { EXPEDITION_MAP, EXPEDITIONS, TROOP_IDS, TROOP_MAP, TROOPS } from '@/game/data/troops';
import { touch } from '@/game/engine/derived';
import { getMetric } from '@/game/engine/metrics';
import { computeRates } from '@/game/engine/rates';
import { capacity } from '@/game/engine/resources';
import { simulate } from '@/game/engine/simulate';
import { createGame } from '@/game/engine/state';
import {
  armyPower, battlePreview, cancelTraining, counterBonus, dismiss, equipmentBlocker, equipmentCost, expeditionBlocker, homeDefense, maxRecruits,
  militaryUpkeepPerMinute, raidStrength, recallExpedition, recruit, startExpedition, tickMilitary, troopCapacity, troopCount, troopSupplyPerMinute, upgradeEquipment,
} from '@/game/systems/military';
import { freeCitizens } from '@/game/systems/population';
import type { AgeIndex, BuildingTypeId, GameState } from '@/game/types';

const add = (state: GameState, type: BuildingTypeId, level: number, workers = 0) => {
  state.buildings.push({ ...state.buildings[0]!, uid: state.nextId++, type, level, workers, region: null, queue: [], recipe: null });
  touch(state);
};
function kingdom(age: AgeIndex = 2, seed = 7): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });
  state.age = age;
  add(state, 'barracks', 3, 4);
  for (let i = 0; i < 6; i++) add(state, 'hut', 5);
  for (let i = 0; i < 4; i++) add(state, 'warehouse', 6);
  state.population.total = 80;
  for (const id of ['formation_training', 'archery', 'chivalry', 'battle_magic']) state.research.done.push(id);
  touch(state);
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id);
  return state;
}
const run = (state: GameState, seconds: number) => { for (let i = 0; i < seconds; i++) { state.time++; tickMilitary(state, 1); } };
const valid = (state: GameState) => {
  for (const id of RESOURCE_IDS) {
    expect(state.resources[id], id).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(state.resources[id]), id).toBe(true);
  }
  for (const id of TROOP_IDS) expect(Number.isInteger(state.military.troops[id]) && state.military.troops[id] >= 0).toBe(true);
};

describe('Truppen- und Expeditionsdaten', () => {
  it('verweisen nur auf Vorhandenes', () => {
    const state = createGame({ kingdomName: 'T', rulerName: 'T', seed: 1, now: 0 });
    expect(TROOPS.map((t) => t.id)).toEqual(TROOP_IDS);
    for (const t of TROOPS) {
      for (const r of t.requires ?? []) expect(TECH_MAP[r.metric.replace('tech.', '')], r.metric).toBeDefined();
      for (const r of t.requires ?? []) expect(TECH_MAP[r.metric.replace('tech.', '')]!.age).toBeLessThanOrEqual(t.age);
      for (const res of Object.keys(t.cost)) expect(res in RESOURCE_MAP).toBe(true);
      expect(t.supply).toBeGreaterThanOrEqual(0.3);
      expect(t.supply).toBeLessThanOrEqual(1);
    }
    expect(EXPEDITIONS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(EXPEDITIONS.map((e) => e.id)).size).toBe(EXPEDITIONS.length);
    for (const e of EXPEDITIONS) {
      expect(e.age).toBeGreaterThanOrEqual(REGION_MAP[e.region].age);
      for (const r of e.requires ?? []) expect(() => getMetric(state, r.metric)).not.toThrow();
      for (const res of [...Object.keys(e.supplies), ...Object.keys(e.reward.resources ?? {}), ...(e.reward.minutes ?? []).map((m) => m.res)]) expect(res in RESOURCE_MAP).toBe(true);
    }
    for (const age of [2, 3, 4, 5, 6]) expect(EXPEDITIONS.filter((e) => e.age === age).length).toBeGreaterThanOrEqual(2);
  });

  it('ein solides Heer des Königreichs erreicht rund 1200 Heeresstärke', () => {
    const state = kingdom(4);
    state.military.troops = { militia: 5, spearman: 14, archer: 12, knight: 12, battlemage: 0 };
    state.military.equipment = 5;
    expect(armyPower(state)).toBeGreaterThan(1050);
    expect(armyPower(state)).toBeLessThan(1700);
  });
});

describe('Rekrutierung und Unterhalt', () => {
  let state: GameState;
  beforeEach(() => { state = kingdom(); });

  it('zieht Rekruten aus den freien Bewohnern und bildet sie nacheinander aus', () => {
    const free = freeCitizens(state), gold = state.resources.gold;
    expect(recruit(state, 'militia', 5)).toEqual({ ok: true, value: undefined });
    expect(freeCitizens(state)).toBe(free - 5);
    expect(troopCount(state)).toBe(5);
    expect(state.resources.gold).toBe(gold - 5 * TROOP_MAP.militia.cost.gold!);
    expect(armyPower(state)).toBe(0);
    run(state, 19);
    expect(state.military.troops.militia).toBeGreaterThan(0);
    run(state, 100);
    expect(state.military.troops.militia).toBe(5);
    expect(state.military.training).toEqual([]);
    expect(troopCount(state)).toBe(5);
    expect(armyPower(state)).toBeGreaterThan(0);
  });

  it('beachtet Kaserne, Plätze, Technologie und Kosten', () => {
    expect(troopCapacity(state)).toBe(MILITARY.capacityBase + 2 * MILITARY.capacityPerLevel);
    expect(recruit(state, 'militia', troopCapacity(state) + 1).ok).toBe(false);
    expect(recruit(state, 'militia', 0).ok).toBe(false);
    expect(recruit(state, 'militia', 1.5).ok).toBe(false);
    expect(recruit(state, 'battlemage', 1).ok).toBe(false);
    state.research.done = [];
    touch(state);
    expect(recruit(state, 'spearman', 1).ok).toBe(false);
    state.resources.gold = 0;
    expect(recruit(state, 'militia', 1)).toEqual({ ok: false, error: 'Es fehlt: Gold' });
    expect(maxRecruits(state, 'militia')).toBe(0);
    state.buildings = state.buildings.filter((b) => b.type !== 'barracks');
    touch(state);
    expect(recruit(state, 'militia', 1)).toEqual({ ok: false, error: 'Benötigt eine Kaserne' });
  });

  it('erstattet abgebrochene Ausbildung und entlässt ins Zivilleben', () => {
    state.resources.gold = 1000;
    recruit(state, 'spearman', 3);
    expect(cancelTraining(state, 0).ok).toBe(true);
    expect(state.resources.gold).toBe(1000);
    expect(troopCount(state)).toBe(0);
    state.military.troops.archer = 4;
    expect(dismiss(state, 'archer', 5).ok).toBe(false);
    expect(dismiss(state, 'archer', 4).ok).toBe(true);
    expect(troopCount(state)).toBe(0);
  });

  it('Truppen verbrauchen Nahrung; ohne Proviant sinkt ihre Stärke', () => {
    state.military.troops.spearman = 20;
    expect(troopSupplyPerMinute(state)).toBeCloseTo(9);
    expect(militaryUpkeepPerMinute(state)).toBeGreaterThan(0);
    const food = state.resources.food;
    run(state, 60);
    expect(food - state.resources.food).toBeCloseTo(9, 1);
    expect(computeRates(state).food.sinks.some((s) => s.label === 'Truppen')).toBe(true);
    const strong = armyPower(state);
    state.resources.food = 0;
    run(state, 2);
    expect(armyPower(state)).toBeLessThan(strong * 0.85);
    expect(state.effects.length).toBe(1);
  });

  it('Ausrüstung verstärkt und ist je Zeitalter begrenzt', () => {
    state.military.troops.militia = 10;
    const before = armyPower(state);
    expect(upgradeEquipment(state).ok).toBe(true);
    expect(armyPower(state)).toBeCloseTo(before * (1 + EQUIPMENT.bonus));
    expect(upgradeEquipment(state).ok).toBe(true);
    expect(equipmentBlocker(state)).toContain('Zeitalter');
    expect(equipmentCost(state).weapons).toBeGreaterThan(0);
  });
});

describe('Schlachten', () => {
  let state: GameState;
  beforeEach(() => { state = kingdom(); });

  it('Konter wirken in beide Richtungen', () => {
    expect(counterBonus({ spearman: 10 }, { knight: 10 })).toBeCloseTo(0.5);
    expect(counterBonus({ knight: 10 }, { spearman: 10 })).toBe(0);
    expect(counterBonus({ archer: 5, knight: 0 }, { spearman: 1 })).toBeCloseTo(0.5);
    expect(counterBonus({ militia: 5 }, { battlemage: 1 })).toBeCloseTo(0.5);
  });

  it('die Vorschau ist rein und nachvollziehbar', () => {
    state.military.troops.militia = 15;
    const snapshot = JSON.stringify(state);
    const small = battlePreview(state, 'wolf_hunt', { militia: 1 });
    const large = battlePreview(state, 'wolf_hunt', { militia: 15 });
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(small.chance).toBe(0);
    expect(large.chance).toBe(1);
    expect(large.ratio).toBeCloseTo(large.ourPower / large.enemyPower);
    expect(large.factors[0]).toEqual({ label: 'Grundstärke', value: 105, kind: 'flat', side: 'us' });
    const ours = large.factors.filter((f) => f.side === 'us');
    expect(ours.slice(1).reduce((p, f) => p * (1 + f.value), ours[0]!.value)).toBeCloseTo(large.ourPower, 0);
  });

  it('Sieg bringt Beute, Zähler und Bericht', () => {
    state.military.troops.spearman = 20;
    state.resources.hides = 0;
    expect(startExpedition(state, 'wolf_hunt', { spearman: 20 }).ok).toBe(true);
    expect(troopCount(state)).toBe(20);
    expect(armyPower(state)).toBeGreaterThan(0);
    expect(startExpedition(state, 'wolf_hunt', { spearman: 1 }).ok).toBe(false);
    run(state, EXPEDITION_MAP.wolf_hunt!.duration + 1);
    expect(state.military.expedition).toBeNull();
    expect(state.counters.victories).toBe(1);
    expect(state.counters.expeditions).toBe(1);
    expect(state.military.reports[0]!.victory).toBe(true);
    expect(state.resources.hides).toBeGreaterThan(0);
    expect(state.military.troops.spearman).toBeGreaterThanOrEqual(19);
  });

  it('eine Niederlage vernichtet nie das ganze Heer und keine Einwohner', () => {
    state.regions.dark_forest.status = 'discovered';
    for (const n of [1, 2, 5]) {
      state.military.troops.militia = n;
      const people = state.population.total;
      expect(startExpedition(state, 'bandit_camp', { militia: n }).ok).toBe(true);
      run(state, 600);
      expect(state.military.reports[0]!.victory).toBe(false);
      expect(state.military.troops.militia).toBeGreaterThanOrEqual(1);
      expect(state.population.total).toBe(people);
    }
    expect(state.counters.victories ?? 0).toBe(0);
  });

  it('prüft Auswahl, Region, Proviant und Einmaligkeit', () => {
    state.military.troops.militia = 5;
    expect(expeditionBlocker(state, 'wolf_hunt', {})).toContain('mindestens');
    expect(expeditionBlocker(state, 'wolf_hunt', { militia: 6 })).toContain('Nicht genug');
    expect(expeditionBlocker(state, 'wolf_hunt', { militia: -1 })).toContain('Ungültig');
    expect(expeditionBlocker(state, 'bandit_camp', { militia: 5 })).toContain('Dunkler Wald');
    expect(expeditionBlocker(state, 'ice_dragon', { militia: 5 })).toContain('Königreich');
    state.regions.mountains.status = 'claimed';
    state.military.expeditionsDone.false_toll = 1;
    expect(expeditionBlocker(state, 'false_toll', { militia: 5 })).toContain('Bereits');
    state.resources.food = 0;
    expect(expeditionBlocker(state, 'wolf_hunt', { militia: 5 })).toContain('Nahrung');
    expect(battlePreview(state, 'wolf_hunt', { militia: 5 }).supplyOk).toBe(false);
    state.resources.food = 500;
    startExpedition(state, 'wolf_hunt', { militia: 5 });
    expect(recallExpedition(state).ok).toBe(true);
    expect(state.military.troops.militia).toBe(5);
  });

  it('hält höchstens 20 Berichte', () => {
    for (let i = 0; i < 25; i++) {
      state.military.nextRaidIn = 1;
      run(state, 1);
    }
    expect(state.military.reports).toHaveLength(MILITARY.reportLimit);
  });
});

describe('Überfälle', () => {
  it('beginnen frühestens nach 30 Minuten im Mittelalter', () => {
    const young = kingdom(1);
    run(young, 5000);
    expect(young.military.reports).toHaveLength(0);
    young.age = 2;
    touch(young);
    run(young, 1800);
    expect(young.military.reports).toHaveLength(0);
    run(young, RAID.firstDelay);
    expect(young.military.reports).toHaveLength(1);
  });

  it('ungeschützte Reiche verlieren höchstens 6 % einzelner Vorräte, nie Gebäude oder Menschen', () => {
    const state = kingdom(4);
    state.buildings = state.buildings.filter((b) => b.type !== 'barracks');
    touch(state);
    const before = { ...state.resources }, people = state.population.total, houses = state.buildings.length;
    state.military.nextRaidIn = 1;
    run(state, 1);
    expect(state.military.reports[0]!.victory).toBe(false);
    const hit = RESOURCE_IDS.filter((id) => state.resources[id] < before[id]);
    expect(hit.length).toBeGreaterThan(0);
    expect(hit.length).toBeLessThanOrEqual(RAID.stolenKinds);
    for (const id of hit) expect(state.resources[id]).toBeGreaterThanOrEqual(before[id] * 0.94 - 1e-6);
    expect([state.population.total, state.buildings.length]).toEqual([people, houses]);
  });

  it('starke Verteidigung wehrt ab und wird belohnt', () => {
    const state = kingdom(2);
    state.military.troops.spearman = 20;
    state.resources.gold = 100;
    expect(homeDefense(state).total).toBeGreaterThan(raidStrength(state) * 1.2);
    state.military.nextRaidIn = 1;
    run(state, 1);
    expect(state.counters.raidsRepelled).toBe(1);
    expect(state.resources.gold).toBeGreaterThan(100);
    expect(state.military.nextRaidIn).toBeGreaterThanOrEqual(RAID.interval[0]);
  });

  it('größere Vorräte locken stärkere Angreifer', () => {
    const state = kingdom(3);
    const full = raidStrength(state);
    for (const id of RESOURCE_IDS) state.resources[id] = 0;
    expect(raidStrength(state)).toBeLessThan(full);
  });
});

/** Acht Stunden Abwesenheit mit Heer, laufender Expedition und Ausbildung. */
function play(): GameState {
  const state = kingdom(3, 42);
  state.military.troops = { militia: 4, spearman: 6, archer: 4, knight: 0, battlemage: 0 };
  state.regions.dark_forest.status = 'discovered';
  add(state, 'farm', 6, 8);
  add(state, 'well', 6, 3);
  recruit(state, 'militia', 3);
  startExpedition(state, 'bandit_camp', { spearman: 6, archer: 2 });
  simulate(state, 8 * 3600);
  return state;
}

describe('Offline-Simulation', () => {
  it('8 Stunden mit Heer, Überfällen und Ereignissen bleiben gültig und deterministisch', () => {
    const a = play();
    valid(a);
    expect(a.time).toBe(28800);
    expect(a.military.reports.length).toBeGreaterThan(3);
    expect(a.events.pending.length).toBeLessThanOrEqual(3);
    expect(a.military.expedition).toBeNull();
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(JSON.stringify(play())).toBe(JSON.stringify(a));
  }, 60_000);
});
