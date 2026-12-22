import { describe, expect, it } from 'vitest';
import { EVENT } from '@/game/data/balance-world';
import { BUILDING_MAP } from '@/game/data/buildings';
import { EVENT_MAP, EVENTS } from '@/game/data/events';
import { REGIONS } from '@/game/data/regions';
import { RESOURCE_IDS, RESOURCE_MAP } from '@/game/data/resources';
import { TECH_MAP } from '@/game/data/techs';
import { EXPEDITIONS } from '@/game/data/troops';
import { touch } from '@/game/engine/derived';
import { getMetric, requirementText } from '@/game/engine/metrics';
import { capacity } from '@/game/engine/resources';
import { setSignalSink } from '@/game/engine/signals';
import { simulate } from '@/game/engine/simulate';
import { createGame } from '@/game/engine/state';
import { chooseEvent, choiceCost, eventView, eventWeight, isEligible, resolveEvent, spawnEvent, tickEvents } from '@/game/systems/events';
import { priceInfo } from '@/game/systems/trade';
import type { AgeIndex, Effect, GameSignal, GameState, KingdomId } from '@/game/types';

function realm(age: AgeIndex, seed = 11, fill = 1): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });
  state.age = age;
  for (const type of ['warehouse', 'warehouse', 'manor'] as const) {
    state.buildings.push({ ...state.buildings[0]!, uid: state.nextId++, type, level: age * 2 + 1, workers: 0, queue: [], recipe: null });
  }
  touch(state);
  state.population.total = 40;
  for (const id of RESOURCE_IDS) state.resources[id] = capacity(state, id) * fill;
  return state;
}
const known = /^(prod\.all|prod\.(cat|building|res)\.\w+|input\.all|storage\.\w+(\.\w+)?|pop\.(cap|growth)|happiness\.\w+|security\.flat|tax\.income|wages|upkeep|trade\.(sell|buy|capacity|routes)|research\.(speed|cost|queue)|build\.(speed|cost|slots)|gather\.\w+|worker\.efficiency|profession\.\w+|military\.(attack|defense|upkeep|recruitSpeed)|expedition\.(speed|loot)|diplomacy\.gain|event\.luck|xp\.gain|quest\.reward|legacy\.gain|offline\.cap)$/;
function checkEffects(effects: readonly Effect[], where: string): void {
  for (const e of effects) {
    expect(e.mod, where).toMatch(known);
    const [group, kind, id = ''] = e.mod.split('.');
    if (group === 'prod' && kind === 'building') expect(id in BUILDING_MAP, `${where}: ${e.mod}`).toBe(true);
    if (group === 'prod' && kind === 'res') expect(id in RESOURCE_MAP, `${where}: ${e.mod}`).toBe(true);
    if (group === 'prod' && kind === 'cat') expect(Object.values(BUILDING_MAP).some((b) => b.category === id), `${where}: ${e.mod}`).toBe(true);
  }
}

describe('Ereignisdaten', () => {
  it('sind vollständig, eindeutig und auflösbar', () => {
    const state = createGame({ kingdomName: 'T', rulerName: 'T', seed: 1, now: 0 });
    expect(EVENTS.length).toBeGreaterThanOrEqual(48);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    expect(new Set(EVENTS.map((e) => e.name)).size).toBe(EVENTS.length);
    expect(EVENTS.filter((e) => e.region).length).toBeGreaterThanOrEqual(8);
    for (const def of EVENTS) {
      expect(def.choices.length, def.id).toBeGreaterThanOrEqual(2);
      expect(def.choices.length, def.id).toBeLessThanOrEqual(3);
      expect(def.choices.some((c) => !c.cost && !c.requires), `${def.id}: freie Wahl`).toBe(true);
      for (const r of [...(def.requires ?? []), ...def.choices.flatMap((c) => c.requires ?? [])]) {
        expect(() => getMetric(state, r.metric), `${def.id}: ${r.metric}`).not.toThrow();
        if (r.metric.startsWith('tech.')) expect(TECH_MAP[r.metric.slice(5)]).toBeDefined();
        expect(requirementText(r)).not.toContain('undefined');
      }
      for (const c of def.choices) {
        expect(c.outcomes.length, `${def.id}: ${c.label}`).toBeGreaterThan(0);
        if (c.chance !== undefined) expect(c.failResult, `${def.id}: ${c.label}`).toBeTruthy();
        for (const res of Object.keys(c.cost ?? {})) {
          expect(res in RESOURCE_MAP).toBe(true);
          expect(RESOURCE_MAP[res as keyof typeof RESOURCE_MAP].age, `${def.id}: ${res}`).toBeLessThanOrEqual(def.age);
        }
        for (const o of [...c.outcomes, ...(c.failOutcomes ?? [])]) {
          if (o.kind === 'resource' || o.kind === 'marketShift') expect(o.res in RESOURCE_MAP).toBe(true);
          if (o.kind === 'effect') checkEffects(o.effects, def.id);
        }
      }
    }
  });

  /** Regressionstest: „Der Preis des Salzes“ hob nur den Lederpreis, weil gleichnamige Wirkungen einander ersetzen. */
  it('jede versprochene Marktwirkung einer Wahl kommt an', () => {
    let pairs = 0;
    for (const def of EVENTS) def.choices.forEach((choice, index) => {
      const shifts = choice.outcomes.flatMap((o) => (o.kind === 'marketShift' ? [o] : []));
      if (shifts.length === 0 || choice.chance !== undefined) return;
      if (shifts.length > 1) pairs++;
      const state = realm(6);
      const before = Object.fromEntries(shifts.map((o) => [o.res, priceInfo(state, o.res).sell]));
      expect(resolveEvent(state, spawnEvent(state, def.id)!, index).ok, def.id).toBe(true);
      for (const o of shifts) {
        const now = priceInfo(state, o.res).sell;
        if (o.demand > 1) expect(now, `${def.name}: ${o.res}`).toBeGreaterThan(before[o.res]!); else expect(now, `${def.name}: ${o.res}`).toBeLessThan(before[o.res]!);
      }
    });
    expect(pairs).toBeGreaterThan(0);
  });

  it('auch Regionen und Expeditionen nutzen nur gültige Modifikatoren', () => {
    for (const r of REGIONS) checkEffects([...r.effects, ...r.challenge.effects], r.id);
    for (const e of EXPEDITIONS) checkEffects(e.reward.effects?.effects ?? [], e.id);
  });

  it('jedes Zeitalter bietet Abwechslung', () => {
    for (const age of [0, 1, 2, 3, 4, 5, 6]) expect(EVENTS.filter((e) => e.age <= age && (e.maxAge ?? 6) >= age && !e.region).length).toBeGreaterThanOrEqual(10);
  });
});

/** Löst Ereignisse sofort über die freie Wahl auf und liefert ihre Reihenfolge. */
function sequence(seed: number): string[] {
  const state = realm(2, seed), ids: string[] = [];
  while (ids.length < 40) {
    tickEvents(state, 1);
    const next = state.events.pending[0];
    if (!next) continue;
    ids.push(next.event);
    expect(resolveEvent(state, next.uid, EVENT_MAP[next.event]!.choices.findIndex((c) => !c.cost && !c.requires)).ok).toBe(true);
  }
  return ids;
}

describe('Zeitplanung', () => {
  it('erstes Ereignis nach mindestens 5 Minuten, höchstens 3 offen, Zeitgeber pausiert', () => {
    const state = realm(1);
    const signals: GameSignal[] = [];
    setSignalSink((s) => signals.push(s));
    for (let i = 0; i < 300; i++) tickEvents(state, 1);
    expect(state.events.pending).toHaveLength(0);
    for (let i = 0; i < 4000; i++) tickEvents(state, 1);
    setSignalSink(null);
    expect(state.events.pending).toHaveLength(EVENT.maxPending);
    expect(signals.filter((s) => s.type === 'event')).toHaveLength(EVENT.maxPending);
    const { nextIn } = state.events;
    tickEvents(state, 1);
    expect(state.events.nextIn).toBe(nextIn);
  });

  it('wiederholt sich nicht unmittelbar und ist deterministisch', () => {
    const ids = sequence(3);
    expect(sequence(3)).toEqual(ids);
    expect(sequence(4)).not.toEqual(ids);
    for (let i = 1; i < ids.length; i++) expect(ids.slice(Math.max(0, i - 6), i)).not.toContain(ids[i]);
  });

  it('beachtet Region, Zeitalter und bekannte Reiche; Glück bevorzugt Gutes', () => {
    const state = realm(3);
    const ship = EVENT_MAP.stranded_ship!;
    expect(isEligible(state, ship)).toBe(false);
    state.regions.coast.status = 'claimed';
    expect(isEligible(state, ship)).toBe(false);
    state.kingdoms.veyra.discovered = true;
    expect(isEligible(state, ship)).toBe(true);
    expect(isEligible(state, EVENT_MAP.fox_in_henhouse!)).toBe(false);
    const good = eventWeight(state, ship), bad = eventWeight(state, EVENT_MAP.summer_storm!);
    state.effects.push({ id: 1, name: 'Glück', effects: [{ mod: 'event.luck', add: 0.5 }], until: 1e9 });
    touch(state);
    expect(eventWeight(state, ship)).toBeGreaterThan(good);
    expect(eventWeight(state, EVENT_MAP.summer_storm!)).toBeLessThan(bad);
    expect(chooseEvent(state)).not.toBeNull();
  });
});

describe('Entscheidungen', () => {
  it('jede Wahl jedes Ereignisses hält Bestände und Bevölkerung gültig', () => {
    for (const def of EVENTS) {
      def.choices.forEach((choice, index) => {
        for (const [seed, fill] of [[1, 1], [2, 0.6], [99, 1]] as const) {
          for (const age of new Set([def.age, Math.min(6, def.maxAge ?? 6) as AgeIndex])) {
            const state = realm(age, seed, fill);
            for (const k of Object.keys(state.kingdoms) as KingdomId[]) state.kingdoms[k].discovered = true;
            state.military.troops.battlemage = 200;
            const uid = spawnEvent(state, def.id)!;
            const view = eventView(state, uid)!;
            const blocker = view.choices[index]!.blocker;
            const before = { ...state.resources };
            const result = resolveEvent(state, uid, index);
            expect(result.ok, `${def.id}/${choice.label}/${age}: ${blocker}`).toBe(blocker === null);
            if (!result.ok) {
              expect(choice.requires, `${def.id}/${choice.label}/${age}: ${result.error}`).toBeDefined();
              expect(state.resources).toEqual(before);
              continue;
            }
            expect(result.value.text.length).toBeGreaterThan(20);
            for (const g of result.value.gains) expect(g.text).not.toMatch(/NaN|undefined/);
            for (const id of RESOURCE_IDS) {
              expect(state.resources[id]).toBeGreaterThanOrEqual(0);
              expect(state.resources[id]).toBeLessThanOrEqual(capacity(state, id) + 1e-6);
            }
            expect(state.population.total).toBeGreaterThanOrEqual(3);
            expect(state.counters.events).toBe(1);
            expect(state.events.pending).toHaveLength(0);
          }
        }
      });
    }
  });

  it('Kosten wachsen mit dem Zeitalter, bleiben aber lagerbar', () => {
    const def = EVENT_MAP.solstice_fire!, choice = def.choices[0]!;
    const early = choiceCost(realm(0), def, choice).wood ?? 0, state = realm(4);
    const late = choiceCost(state, def, choice).wood ?? 0;
    expect(early).toBe(70);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(capacity(state, 'wood') * EVENT.costCapacityShare);
  });

  it('weist Unmögliches ohne Nebenwirkung ab', () => {
    const state = realm(0, 1, 0);
    const uid = spawnEvent(state, 'solstice_fire')!;
    const view = eventView(state, uid)!;
    expect(view.choices[0]!.affordable).toBe(false);
    expect(view.choices[0]!.blocker).toContain('Holz');
    const snapshot = JSON.stringify(state);
    expect(resolveEvent(state, uid, 0).ok).toBe(false);
    expect(resolveEvent(state, uid, 9).ok).toBe(false);
    expect(resolveEvent(state, 12345, 0).ok).toBe(false);
    expect(eventView(state, 12345)).toBeNull();
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(resolveEvent(state, uid, 2).ok).toBe(true);
    expect(resolveEvent(state, uid, 2).ok).toBe(false);
  });

  it('schlechte Ereignisse kosten höchstens einen kleinen Teil der Vorräte', () => {
    for (const def of EVENTS.filter((e) => e.tone === 'bad')) {
      def.choices.forEach((choice, index) => {
        if (choice.cost) return;
        for (let seed = 1; seed < 6; seed++) {
          const state = realm(def.age, seed);
          for (const k of Object.keys(state.kingdoms) as KingdomId[]) state.kingdoms[k].discovered = true;
          const before = { ...state.resources };
          const result = resolveEvent(state, spawnEvent(state, def.id)!, index);
          if (!result.ok) continue;
          for (const id of RESOURCE_IDS) expect(state.resources[id], `${def.id}/${id}`).toBeGreaterThanOrEqual(before[id] * (1 - EVENT.maxLossShare) - 1);
        }
      });
    }
  });

  it('offene Ereignisse schaden auch nach 8 Stunden nicht', () => {
    const state = createGame({ kingdomName: 'T', rulerName: 'T', seed: 8, now: 0 });
    simulate(state, 8 * 3600);
    expect(state.events.pending).toHaveLength(3);
    expect(state.counters.events ?? 0).toBe(0);
    for (const p of state.events.pending) expect(eventView(state, p.uid)).not.toBeNull();
    for (const id of RESOURCE_IDS) expect(state.resources[id]).toBeGreaterThanOrEqual(0);
  });
});
