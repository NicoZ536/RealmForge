import { describe, expect, it } from 'vitest';
import { CONFLICT, DIPLOMACY, GIFT, KINGDOM_MOOD, MISSIONS } from '../../src/game/data/balance-diplomacy';
import { KINGDOM_IDS, KINGDOMS } from '../../src/game/data/kingdoms';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../src/game/data/resources';
import { mod, touch } from '../../src/game/engine/derived';
import { capacity, exceedsCapacity } from '../../src/game/engine/resources';
import { createGame } from '../../src/game/engine/state';
import type { Building, BuildingTypeId, GameState } from '../../src/game/types';
import {
  activeConflict, allianceCost, changeRelation, conflictForecast, discoveryHints, formAlliance, giftSizes, missionBlocker, payDemand, previewGift,
  refuseDemand, relationLabel, sendGift, signTreaty, startMission, tickDiplomacy, treatyBlocker, treatyCost,
} from '../../src/game/systems/diplomacy';

function add(state: GameState, type: BuildingTypeId, level: number): void {
  const b: Building = {
    uid: state.nextId++, type, level, x: 0, y: 0, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: 0, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  state.buildings.push(b);
  touch(state);
}

function game(seed = 3): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });
  state.age = 3;
  // Hohes Level, damit Aufstiegsgold die Buchungsprüfungen nicht verfälscht.
  state.level = 60;
  add(state, 'embassy', 4);
  add(state, 'bank', 7);
  for (let i = 0; i < 3; i++) add(state, 'warehouse', 8);
  touch(state);
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) / 2;
  return state;
}

function run(state: GameState, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds; i++) {
    state.time += 1;
    tickDiplomacy(state, 1);
    each?.();
  }
}

function withConflict(power: number): GameState {
  const state = game();
  Object.assign(state.kingdoms.thornwall, { discovered: true, relation: -30, conflict: { demand: { gold: 500, ale: 20 }, deadline: state.time + 7200, power } });
  return state;
}

function playFiveHours(): string {
  const state = game(42);
  Object.assign(state.kingdoms.thornwall, { discovered: true, relation: -70 });
  run(state, 3600 * 5);
  return JSON.stringify(state);
}

describe('Königreiche', () => {
  it('haben vollständige, widerspruchsfreie Daten', () => {
    expect(KINGDOMS.map((k) => k.id)).toEqual(KINGDOM_IDS);
    for (const k of KINGDOMS) {
      expect(k.buys.filter((r) => k.sells.includes(r))).toEqual([]);
      for (const r of [...k.buys, ...k.sells, ...k.likes]) expect(RESOURCE_MAP[r].tradable).toBe(true);
      expect(k.treatyEffects.length).toBeGreaterThan(0);
      expect(k.allianceEffects.length).toBeGreaterThan(0);
      expect(discoveryHints(game(), k.id)).toBeInstanceOf(Array);
    }
  });

  it('melden sich erst ab dem Handelszeitalter mit Botschaft', () => {
    const early = game();
    early.age = 2;
    run(early, 120);
    expect(early.kingdoms.aldermark.discovered).toBe(false);
    const state = game();
    run(state, 60);
    expect(state.kingdoms.aldermark.discovered).toBe(true);
    expect(state.kingdoms.veyra.discovered).toBe(false);
    state.counters['traded.gold'] = 6000;
    run(state, 60);
    expect(state.kingdoms.veyra.discovered).toBe(true);
  });

  it('Beziehungen treiben langsam zum Ruhewert und Abkommen bleiben offline bestehen', () => {
    const state = game();
    Object.assign(state.kingdoms.thornwall, { discovered: true, relation: 75, treaty: true, alliance: true });
    touch(state);
    run(state, 3600);
    expect(state.kingdoms.thornwall.relation).toBeCloseTo(75 - DIPLOMACY.driftPerHour, 3);
    run(state, 3600 * 30);
    expect(state.kingdoms.thornwall.relation).toBeCloseTo(DIPLOMACY.allianceFloor, 5);
    expect(state.kingdoms.thornwall.alliance).toBe(true);
    changeRelation(state, 'thornwall', -45);
    expect(state.kingdoms.thornwall).toMatchObject({ alliance: false, treaty: true });
    expect(mod(state, 'military.attack')).toBe(0);
    changeRelation(state, 'thornwall', -500);
    expect(state.kingdoms.thornwall).toMatchObject({ treaty: false, relation: -100 });
    expect(relationLabel(-100)).toBe('Feindselig');
  });
});

describe('Geschenke und Abkommen', () => {
  it('bevorzugte Waren zählen mehr und es gibt eine Abklingzeit', () => {
    const state = game();
    state.kingdoms.aldermark.discovered = true;
    const bread = previewGift(state, 'aldermark', 'bread', 70), flour = previewGift(state, 'aldermark', 'flour', (70 * 7) / 3);
    expect(bread.value).toBeCloseTo(flour.value, 6);
    expect(bread.gain).toBeGreaterThan(flour.gain * 1.5);
    expect(sendGift(state, 'aldermark', 'bread', 0.01).ok).toBe(false);
    expect(sendGift(state, 'aldermark', 'bread', 1e9).ok).toBe(false);
    const stock = state.resources.bread;
    expect(sendGift(state, 'aldermark', 'bread', 70).ok).toBe(true);
    expect(state.resources.bread).toBeCloseTo(stock - 70);
    expect(state.kingdoms.aldermark.relation).toBeCloseTo(bread.gain);
    expect(sendGift(state, 'aldermark', 'bread', 70).ok).toBe(false);
    run(state, GIFT.cooldown);
    expect(sendGift(state, 'aldermark', 'bread', 70).ok).toBe(true);
    expect(state.counters.gifts).toBe(2);
    expect(giftSizes(state, 'gold')).toHaveLength(3);
  });

  it('Vertrag ab 30, Bündnis ab 70, jeweils mit Wirkung', () => {
    const state = game();
    const k = state.kingdoms.aldermark;
    Object.assign(k, { discovered: true, relation: 29 });
    expect(treatyBlocker(state, 'aldermark')).toContain('30');
    expect(signTreaty(state, 'aldermark').ok).toBe(false);
    k.relation = 30;
    const gold = state.resources.gold, before = mod(state, 'trade.sell');
    expect(signTreaty(state, 'aldermark').ok).toBe(true);
    expect(state.resources.gold).toBeCloseTo(gold - (treatyCost(state, 'aldermark').gold ?? 0));
    expect(mod(state, 'trade.sell')).toBeCloseTo(before + 0.05);
    expect(formAlliance(state, 'aldermark').ok).toBe(false);
    k.relation = 70;
    for (const [res, n] of Object.entries(allianceCost(state, 'aldermark'))) state.resources[res as 'gold'] = n;
    expect(exceedsCapacity(state, allianceCost(state, 'aldermark'))).toEqual([]);
    expect(formAlliance(state, 'aldermark').ok).toBe(true);
    expect(k.alliance).toBe(true);
  });

  it('Missionen dauern, kosten und verbessern die Beziehung', () => {
    const state = game();
    Object.assign(state.kingdoms.aldermark, { discovered: true, relation: 15 });
    expect(missionBlocker(state, 'aldermark', 'mediation')).toBeTruthy();
    expect(startMission(state, 'aldermark', 'envoy').ok).toBe(true);
    expect(startMission(state, 'aldermark', 'festival').ok).toBe(false);
    run(state, MISSIONS[0]?.duration ?? 0);
    expect(state.kingdoms.aldermark.mission).toBeNull();
    expect(state.kingdoms.aldermark.relation).toBeGreaterThanOrEqual(22);
    expect(state.counters.missions).toBe(1);
  });
});

describe('Konflikte', () => {
  it('Weigerung entscheidet allein die Heeresstärke, Verluste bleiben mild', () => {
    const weak = withConflict(500);
    const forecast = conflictForecast(weak, 'thornwall');
    expect(forecast?.wins).toBe(false);
    const before = { ...weak.resources };
    expect(refuseDemand(weak, 'thornwall').ok).toBe(true);
    for (const id of RESOURCE_IDS) expect(weak.resources[id]).toBeGreaterThanOrEqual(before[id] * (1 - CONFLICT.lossShare) - 1e-6);
    expect(weak.resources.gold).toBeLessThan(before.gold);
    expect(weak.kingdoms.thornwall.conflict).toBeNull();
    expect(weak.kingdoms.thornwall.relation).toBeLessThan(-30);

    const strong = withConflict(0);
    const gold = strong.resources.gold;
    expect(conflictForecast(strong, 'thornwall')?.wins).toBe(true);
    refuseDemand(strong, 'thornwall');
    expect(strong.resources.gold).toBe(gold);
    expect(strong.kingdoms.thornwall.relation).toBeGreaterThan(-30);
  });

  it('lässt sich bezahlen oder vermitteln; Vermittlung hält das Ultimatum an', () => {
    const paid = withConflict(500);
    const gold = paid.resources.gold;
    expect(payDemand(paid, 'thornwall').ok).toBe(true);
    expect(paid.resources.gold).toBeCloseTo(gold - 500);
    expect(payDemand(paid, 'thornwall').ok).toBe(false);

    const state = withConflict(500);
    if (state.kingdoms.thornwall.conflict) state.kingdoms.thornwall.conflict.deadline = state.time + 10;
    expect(startMission(state, 'thornwall', 'mediation').ok).toBe(true);
    expect(refuseDemand(state, 'thornwall').ok).toBe(false);
    const stock = state.resources.gold;
    run(state, 1800);
    expect(state.kingdoms.thornwall.conflict).toBeNull();
    expect(state.kingdoms.thornwall.relation).toBeGreaterThan(-30);
    expect(state.resources.gold).toBe(stock);
  });

  it('abgelaufene Fristen zählen als Weigerung', () => {
    const state = withConflict(500);
    run(state, 7200);
    expect(state.kingdoms.thornwall.conflict).toBeNull();
    expect(state.counters['conflicts.lost']).toBe(1);
  });

  it('kommen selten, einzeln, mit langer Frist und nie von Vertragspartnern', () => {
    let total = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const state = game(seed);
      for (const id of KINGDOM_IDS) Object.assign(state.kingdoms[id], { discovered: true, relation: -60, treaty: false });
      Object.assign(state.kingdoms.frostgard, { treaty: true, relation: 25 });
      let last: string | null = null;
      run(state, 3600 * 8, () => {
        const open = KINGDOM_IDS.filter((id) => state.kingdoms[id].conflict);
        expect(open.length).toBeLessThanOrEqual(1);
        const now = activeConflict(state);
        if (now && now !== last) {
          total++;
          expect(now).not.toBe('frostgard');
          expect(KINGDOM_MOOD[now].aggression).toBeGreaterThan(0);
          const conflict = state.kingdoms[now].conflict;
          expect((conflict?.deadline ?? 0) - state.time).toBeGreaterThanOrEqual(1800);
          expect(exceedsCapacity(state, conflict?.demand ?? {})).toEqual([]);
        }
        last = now;
      });
      expect(state.counters.conflicts ?? 0).toBeLessThanOrEqual(3);
      for (const id of RESOURCE_IDS) expect(state.resources[id]).toBeGreaterThanOrEqual(0);
    }
    expect(total).toBeGreaterThan(2);
  });

  it('Diplomatie ist deterministisch', () => {
    expect(playFiveHours()).toBe(playFiveHours());
  });
});
