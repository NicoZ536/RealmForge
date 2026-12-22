import { beforeEach, describe, expect, it } from 'vitest';
import { REGION } from '@/game/data/balance-world';
import { BUILDING_MAP, BUILDINGS } from '@/game/data/buildings';
import { REGION_IDS, REGION_MAP, REGIONS } from '@/game/data/regions';
import { RESOURCE_IDS, RESOURCE_MAP } from '@/game/data/resources';
import { TECH_MAP } from '@/game/data/techs';
import { mod, touch } from '@/game/engine/derived';
import { getMetric, requirementText } from '@/game/engine/metrics';
import { setSignalSink } from '@/game/engine/signals';
import { createGame } from '@/game/engine/state';
import {
  challengeBlocker, claimBlocker, claimRegion, completeChallenge, currentExploration, exploreBlocker, exploreDuration, exploreRegion, outpostBlocker,
  outpostLevels, outpostUpgradeCost, regionProductionBonus, roadBlocker, roadUpgradeCost, tickRegions, upgradeOutpost, upgradeRoad,
} from '@/game/systems/regions';
import type { AgeIndex, GameSignal, GameState, RegionId } from '@/game/types';

function rich(age: AgeIndex): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed: 5, now: 0 });
  state.age = age;
  for (const id of RESOURCE_IDS) state.resources[id] = 1e9;
  state.military.troops.battlemage = 1000;
  for (const id of ['cartography', 'seafaring', 'desert_survival', 'runology']) state.research.done.push(id);
  touch(state);
  return state;
}
const finish = (state: GameState) => { for (let i = 0; i < 20000 && currentExploration(state); i++) tickRegions(state, 1); };
const take = (state: GameState, id: RegionId) => {
  expect(exploreRegion(state, id)).toEqual({ ok: true, value: undefined });
  finish(state);
  expect(claimRegion(state, id)).toEqual({ ok: true, value: undefined });
};

describe('Regionsdaten', () => {
  it('sind vollständig und verweisen nur auf Vorhandenes', () => {
    const state = createGame({ kingdomName: 'T', rulerName: 'T', seed: 1, now: 0 });
    expect(REGIONS.map((r) => r.id).sort()).toEqual([...REGION_IDS].sort());
    for (const def of REGIONS) {
      const reqs = [...def.requires, ...def.challenge.requirements];
      for (const r of reqs) {
        expect(() => getMetric(state, r.metric), `${def.id}: ${r.metric}`).not.toThrow();
        expect(requirementText(r)).not.toContain('undefined');
        if (r.metric.startsWith('tech.')) expect(TECH_MAP[r.metric.slice(5)], r.metric).toBeDefined();
      }
      for (const cost of [def.explore.cost, def.claim.cost, def.roadCost, def.outpostCost, def.challenge.cost]) {
        for (const [res, n] of Object.entries(cost)) {
          expect(RESOURCE_MAP[res as keyof typeof RESOURCE_MAP], res).toBeDefined();
          expect(n).toBeGreaterThan(0);
        }
      }
      expect(def.buildings).toEqual(BUILDINGS.filter((b) => b.region === def.id).map((b) => b.id));
      for (const b of def.buildings) expect(BUILDING_MAP[b].age).toBeGreaterThanOrEqual(def.age);
      for (const link of def.links) expect(REGION_MAP[link].links, `${def.id} ↔ ${link}`).toContain(def.id);
      expect(def.effects.length).toBeGreaterThan(0);
      expect(def.challenge.effects.length).toBeGreaterThan(0);
    }
  });

  it('verteilt die Karte ohne Überlappung', () => {
    for (const a of REGIONS) {
      expect(a.map.x).toBeGreaterThanOrEqual(12);
      expect(a.map.x).toBeLessThanOrEqual(88);
      expect(a.map.y).toBeGreaterThanOrEqual(8);
      expect(a.map.y).toBeLessThanOrEqual(92);
      for (const b of REGIONS) if (a.id < b.id) expect(Math.abs(a.map.x - b.map.x) >= 24 || Math.abs(a.map.y - b.map.y) >= 10, `${a.id}/${b.id}`).toBe(true);
    }
  });

  it('bietet je Zeitalter genug Regionen für den Aufstieg', () => {
    for (const [age, min] of [[2, 2], [3, 4], [4, 6], [5, 8]] as const) {
      expect(REGIONS.filter((r) => r.id !== 'green_valley' && r.age <= age).length).toBeGreaterThanOrEqual(min);
    }
  });
});

describe('Erkundung und Erschließung', () => {
  let state: GameState;
  let signals: GameSignal[];
  beforeEach(() => {
    state = rich(5);
    signals = [];
    setSignalSink((s) => signals.push(s));
  });

  it('die Heimat ist von Beginn an erschlossen', () => {
    const fresh = createGame({ kingdomName: 'T', rulerName: 'T', seed: 1, now: 0 });
    expect(fresh.regions.green_valley.status).toBe('claimed');
    expect(getMetric(fresh, 'region.claimed')).toBe(0);
    expect(exploreBlocker(fresh, 'green_valley')).toBeTruthy();
    expect(roadBlocker(fresh, 'green_valley')).toBeTruthy();
    expect(outpostBlocker(fresh, 'green_valley')).toBeTruthy();
  });

  it('erkundet, meldet und erschließt', () => {
    const wood = mod(state, 'prod.res.wood');
    expect(exploreRegion(state, 'dark_forest').ok).toBe(true);
    expect(exploreBlocker(state, 'mountains')).toContain('Kundschafter');
    expect(claimBlocker(state, 'dark_forest')).toContain('erkundet');
    finish(state);
    expect(state.regions.dark_forest.status).toBe('discovered');
    expect(state.counters.explored).toBe(1);
    expect(signals).toContainEqual({ type: 'regionDiscovered', region: 'dark_forest' });
    expect(claimRegion(state, 'dark_forest').ok).toBe(true);
    expect(getMetric(state, 'region.claimed')).toBe(1);
    expect(mod(state, 'prod.res.wood')).toBeCloseTo(wood + 0.1);
    expect(claimRegion(state, 'dark_forest').ok).toBe(false);
  });

  it('expedition.speed verkürzt die Erkundung', () => {
    const before = exploreDuration(state, 'mountains');
    state.effects.push({ id: 1, name: 'x', effects: [{ mod: 'expedition.speed', add: 1 }], until: 1e9 });
    touch(state);
    expect(exploreDuration(state, 'mountains')).toBeLessThan(before);
    exploreRegion(state, 'mountains');
    const seconds = Math.ceil(exploreDuration(state, 'mountains'));
    for (let i = 0; i < seconds - 2; i++) tickRegions(state, 1);
    expect(state.regions.mountains.status).toBe('exploring');
    for (let i = 0; i < 3; i++) tickRegions(state, 1);
    expect(state.regions.mountains.status).toBe('discovered');
  });

  it('prüft Zeitalter, Technologie, Nachbarschaft, Stärke und Kosten, ohne etwas zu ändern', () => {
    expect(exploreBlocker(rich(2), 'coast')).toContain('Handelszeitalter');
    expect(exploreBlocker(state, 'ruins')).toContain('Nachbarregion');
    const untrained = rich(3);
    untrained.research.done = [];
    touch(untrained);
    expect(exploreBlocker(untrained, 'coast')).toContain('Forschung');
    take(state, 'dark_forest');
    expect(exploreBlocker(state, 'ruins')).toBeNull();
    exploreRegion(state, 'fertile_plains');
    finish(state);
    state.military.troops.battlemage = 0;
    expect(claimBlocker(state, 'fertile_plains')).toContain('Heeresstärke');
    state.military.troops.battlemage = 1000;
    state.resources.cloth = 0;
    const snapshot = JSON.stringify(state);
    expect(claimRegion(state, 'fertile_plains')).toEqual({ ok: false, error: 'Es fehlt: Stoff' });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('baut Straßen und Außenposten bis zur Höchststufe', () => {
    take(state, 'dark_forest');
    const first = roadUpgradeCost(state, 'dark_forest').stone ?? 0;
    for (let i = 0; i < REGION.maxRoad; i++) expect(upgradeRoad(state, 'dark_forest').ok).toBe(true);
    expect(upgradeRoad(state, 'dark_forest').ok).toBe(false);
    state.regions.dark_forest.road = 1;
    expect(roadUpgradeCost(state, 'dark_forest').stone).toBeGreaterThan(first * 2);
    const post = outpostUpgradeCost(state, 'dark_forest').planks ?? 0;
    for (let i = 0; i < REGION.maxOutpost; i++) expect(upgradeOutpost(state, 'dark_forest').ok).toBe(true);
    expect(upgradeOutpost(state, 'dark_forest').ok).toBe(false);
    expect(post).toBeGreaterThan(0);
    expect(outpostLevels(state)).toBe(5);
    expect(regionProductionBonus(state, 'dark_forest')).toBeCloseTo(0.5);
  });

  it('Herausforderungen wirken dauerhaft und nur einmal', () => {
    take(state, 'fertile_plains');
    expect(challengeBlocker(state, 'fertile_plains')).toContain('Außenposten');
    state.regions.fertile_plains.outpost = 2;
    state.buildings.push({ ...state.buildings[0]!, uid: 900, type: 'livestock', level: 1, workers: 0 });
    state.population.happiness = 80;
    touch(state);
    expect(completeChallenge(state, 'fertile_plains')).toEqual({ ok: true, value: undefined });
    expect(getMetric(state, 'region.challenge.fertile_plains')).toBe(1);
    expect(mod(state, 'prod.building.livestock')).toBeGreaterThanOrEqual(0.2);
    expect(completeChallenge(state, 'fertile_plains').ok).toBe(false);
  });

  it('alle acht Regionen sind der Reihe nach erreichbar', () => {
    for (const id of ['dark_forest', 'mountains', 'fertile_plains', 'coast', 'desert', 'northlands', 'ruins', 'magic_highlands'] as const) take(state, id);
    expect(getMetric(state, 'region.claimed')).toBe(8);
  });
});
