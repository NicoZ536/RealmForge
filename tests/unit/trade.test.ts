import { describe, expect, it } from 'vitest';
import { CONTRACTS, MARKET, OFFERS, ROUTES } from '../../src/game/data/balance-trade';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../src/game/data/resources';
import { capacity, costValue } from '../../src/game/engine/resources';
import { touch } from '../../src/game/engine/derived';
import { addEffect } from '../../src/game/engine/effects';
import { createGame } from '../../src/game/engine/state';
import type { AgeIndex, Building, BuildingTypeId, GameState, ResourceId } from '../../src/game/types';
import {
  acceptOffer, buy, contractBlocker, createRoute, dismissContract, equilibrium, fulfillContract, marketDepth, maxBuy, maxSell, offerBlocker,
  previewBuy, previewSell, priceInfo, removeRoute, routeCapacity, routeLimit, routePartners, routePrice, sell, shiftMarket, spreads, tickTrade,
  toggleRoute, travelTime,
} from '../../src/game/systems/trade';

function add(state: GameState, type: BuildingTypeId, level = 1): Building {
  const b: Building = {
    uid: state.nextId++, type, level, x: 0, y: 0, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
    buildSeq: 0, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  state.buildings.push(b);
  touch(state);
  return b;
}

function game(age: AgeIndex = 3, seed = 7): GameState {
  const state = createGame({ kingdomName: 'Test', rulerName: 'Test', seed, now: 0 });
  state.age = age;
  add(state, 'market', 4);
  for (let i = 0; i < 3; i++) add(state, 'warehouse', 7);
  if (age >= 3) {
    add(state, 'tradehouse', 3);
    add(state, 'bank', 5);
  }
  for (const type of ['lumberjack', 'quarry', 'farm', 'sawmill', 'smithy'] as const) add(state, type, 3);
  touch(state);
  for (const id of RESOURCE_IDS) {
    state.resources[id] = capacity(state, id) / 2;
    state.seen[id] = true;
  }
  return state;
}

function run(state: GameState, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds; i++) {
    state.time += 1;
    tickTrade(state, 1);
    each?.();
  }
}

const assertSane = (state: GameState): void => {
  for (const id of RESOURCE_IDS) {
    expect(state.resources[id], id).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(state.resources[id]), id).toBe(true);
  }
  for (const entry of Object.values(state.trade.market)) {
    expect(entry.demand).toBeGreaterThanOrEqual(MARKET.demandMin);
    expect(entry.demand).toBeLessThanOrEqual(MARKET.demandMax);
    expect(entry.history.length).toBeLessThanOrEqual(MARKET.historyPoints);
  }
};

// Ohne eigene Produktion: aggressiver Zwischenhandel über 24 Stunden.
const profit = (hours: number): number => {
  const state = game(3, 11);
  for (const b of state.buildings) b.recipe = null;
  state.kingdoms.aldermark = { ...state.kingdoms.aldermark, discovered: true, treaty: true, relation: 60 };
  state.regions.mountains.status = 'claimed';
  touch(state);
  state.resources.gold = 5000;
  for (const id of RESOURCE_IDS) if (id !== 'gold') state.resources[id] = 0;
  const amount = routeCapacity(state, 'cloth');
  expect(createRoute(state, { partner: 'aldermark', mode: 'sell', res: 'cloth', amount }).ok).toBe(true);
  const worth = () => state.resources.gold + RESOURCE_IDS.reduce((s, id) => (id === 'gold' ? s : s + state.resources[id] * RESOURCE_MAP[id].baseValue * 0.7), 0);
  const start = worth();
  run(state, hours * 3600, () => {
    if (state.time % 300 !== 0) return;
    if (state.resources.gold > capacity(state, 'gold') * 0.6) state.resources.gold = capacity(state, 'gold') * 0.4;
    const need = amount - state.resources.cloth;
    if (need > 0) buy(state, 'cloth', Math.min(need, maxBuy(state, 'cloth')));
    for (const offer of state.trade.offers) if (!offerBlocker(state, offer)) acceptOffer(state, offer.id);
    for (const res of ['silver', 'gems', 'books', 'tools', 'glass'] as ResourceId[]) {
      const n = maxSell(state, res);
      if (n > 0) sell(state, res, n);
    }
  });
  assertSane(state);
  return state.counters['traded.gold'] !== undefined ? worth() - start : 0;
};

const ceiling = (hours: number): number => {
  // Obergrenze: volle Routenladungen plus beste Händlerangebote in dieser Zeit.
  const state = game(3, 11);
  const runs = (hours * 3600) / travelTime(state, 'aldermark');
  const offers = (hours * 3600) / OFFERS.interval[0];
  const cargo = routeCapacity(state, 'cloth') * RESOURCE_MAP.cloth.baseValue;
  return runs * cargo * 0.6 + offers * marketDepth(state) * OFFERS.size[1] * 0.4;
};

const ready = (): GameState => {
  const state = game(3);
  Object.assign(state.kingdoms.aldermark, { discovered: true, relation: 40 });
  return state;
};

const play = (): string => {
  const state = game(4, 99);
  Object.assign(state.kingdoms.veyra, { discovered: true, treaty: true });
  touch(state);
  createRoute(state, { partner: 'veyra', mode: 'sell', res: 'leather', amount: 8 });
  run(state, 7000, () => {
    if (state.time % 700 === 0) sell(state, 'planks', 25);
    const offer = state.trade.offers[0];
    if (offer) acceptOffer(state, offer.id);
  });
  return JSON.stringify(state);
};

describe('Marktpreise', () => {
  it('verlangt einen Marktplatz und ändert bei Fehlern nichts', () => {
    const state = createGame({ kingdomName: 'A', rulerName: 'B', seed: 1, now: 0 });
    const before = JSON.stringify(state);
    expect(sell(state, 'wood', 5).ok).toBe(false);
    expect(buy(state, 'wood', 5).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
    const open = game();
    const snapshot = JSON.stringify(open);
    for (const n of [0, -3, NaN, Infinity, 1e9]) {
      expect(sell(open, 'wood', n).ok).toBe(false);
      expect(buy(open, 'wood', n).ok).toBe(false);
    }
    expect(sell(open, 'gold', 5).ok).toBe(false);
    expect(buy(open, 'crystals', 1).ok).toBe(false);
    expect(JSON.stringify(open)).toBe(snapshot);
  });

  it('senkt die Nachfrage beim Verkauf, hebt sie beim Kauf und erholt sich', () => {
    const state = game();
    const start = priceInfo(state, 'planks');
    expect(sell(state, 'planks', 300).ok).toBe(true);
    const low = priceInfo(state, 'planks');
    expect(low.sell).toBeLessThan(start.sell);
    expect(low.trend).toBe('up');
    expect(low.reasons.some((r) => r.label === 'Volle Händlerlager' && r.percent < 0)).toBe(true);
    run(state, MARKET.recovery * 5);
    expect(priceInfo(state, 'planks').sell).toBeCloseTo(start.sell, 1);
    expect(buy(state, 'planks', 200).ok).toBe(true);
    expect(priceInfo(state, 'planks').trend).toBe('down');
  });

  it('macht geteilte und gebündelte Geschäfte gleich teuer', () => {
    for (const amount of [10, 300, 2000]) {
      const whole = game(), split = game();
      whole.resources.gold = split.resources.gold = 0;
      whole.resources.planks = split.resources.planks = 2000;
      sell(whole, 'planks', amount);
      for (let i = 0; i < 10; i++) sell(split, 'planks', amount / 10);
      expect(split.resources.gold).toBeCloseTo(whole.resources.gold, 4);
      expect(split.trade.market.planks?.demand).toBeCloseTo(whole.trade.market.planks?.demand ?? 0, 8);
    }
    const whole = game(), split = game();
    const start = whole.resources.gold;
    buy(whole, 'iron', 60);
    for (let i = 0; i < 6; i++) buy(split, 'iron', 10);
    expect(start - split.resources.gold).toBeCloseTo(start - whole.resources.gold, 4);
  });

  it('nennt Gründe für Verschiebungen des Gleichgewichts', () => {
    const state = game();
    const base = equilibrium(state, 'iron_ore');
    state.kingdoms.thornwall.discovered = state.kingdoms.thornwall.treaty = true;
    state.regions.mountains.status = 'claimed';
    touch(state);
    expect(equilibrium(state, 'iron_ore')).toBeLessThan(base);
    expect(priceInfo(state, 'iron_ore').reasons.length).toBeGreaterThanOrEqual(2);
    expect(equilibrium(state, 'weapons')).toBeGreaterThan(1);
    shiftMarket(state, 'cloth', 1.5, 'Königliche Hochzeit');
    const cloth = priceInfo(state, 'cloth');
    expect(cloth.demand).toBeGreaterThan(1.4);
    expect(cloth.reasons).toContainEqual({ label: 'Königliche Hochzeit', percent: 50 });
  });

  it('drückt den Preis bei eigener Überproduktion', () => {
    const state = game();
    const mill = state.buildings.find((b) => b.type === 'lumberjack') as Building;
    Object.assign(mill, { level: 9, workers: 40, recipe: 'wood', status: 'active' });
    touch(state);
    expect(priceInfo(state, 'wood').reasons.some((r) => r.label === 'Eigene Überproduktion' && r.percent < 0)).toBe(true);
  });

  it('berechnet die größten möglichen Mengen', () => {
    const state = game();
    state.resources.gold = 500;
    const n = maxBuy(state, 'tools');
    expect(previewBuy(state, 'tools', n).gold).toBeLessThanOrEqual(500);
    expect(previewBuy(state, 'tools', n + 1).gold).toBeGreaterThan(500);
    expect(buy(state, 'tools', n).ok).toBe(true);
    state.resources.gold = capacity(state, 'gold') - 100;
    const m = maxSell(state, 'tools');
    expect(m).toBeGreaterThan(0);
    expect(sell(state, 'tools', m + 5).ok).toBe(false);
    expect(sell(state, 'tools', m).ok).toBe(true);
    assertSane(state);
  });

  it('führt 24 Verlaufspunkte und Zähler', () => {
    const state = game();
    run(state, MARKET.historyInterval * 30);
    expect(state.trade.market.wood?.history).toHaveLength(MARKET.historyPoints);
    const deal = previewSell(state, 'wood', 50);
    const before = state.counters['traded.gold'] ?? 0;
    sell(state, 'wood', 50);
    expect(state.counters['sold.wood']).toBe(50);
    expect((state.counters['traded.gold'] ?? 0) - before).toBeCloseTo(deal.gold, 6);
  });
});

describe('Keine Geldmaschinen', () => {
  const boosts = [0, 0.3, 1, 3];

  it('macht jeden Rundhandel zum Verlust, egal wie hoch die Boni sind', () => {
    for (const bonus of boosts) for (const demand of [0.15, 0.5, 1, 2, 3]) for (const amount of [1, 40, 900]) {
      const state = game(5);
      addEffect(state, 'Test', [{ mod: 'trade.sell', add: bonus }, { mod: 'trade.buy', add: bonus }], 1e9);
      expect(spreads(state).buy).toBeGreaterThan(spreads(state).sell);
      state.resources.gold = capacity(state, 'gold') / 2;
      state.trade.market.planks = { demand, history: [] };
      state.resources.planks = 1000;
      const gold = state.resources.gold;
      if (buy(state, 'planks', amount).ok) {
        expect(sell(state, 'planks', amount).ok).toBe(true);
        expect(state.resources.gold).toBeLessThan(gold);
      }
      const middle = state.resources.gold;
      expect(sell(state, 'planks', amount).ok).toBe(true);
      expect(buy(state, 'planks', amount).ok).toBe(true);
      expect(state.resources.gold).toBeLessThan(middle);
    }
  });

  it('verliert auch mit Wartezeit zwischen Kauf und Verkauf', () => {
    const state = game();
    const start = state.resources.gold;
    const deal = 100;
    for (let i = 0; i < 20; i++) {
      expect(buy(state, 'planks', deal).ok).toBe(true);
      run(state, 900);
      expect(sell(state, 'planks', deal).ok).toBe(true);
      run(state, 900);
    }
    expect(state.resources.gold).toBeLessThan(start);
  });

  it('verkauft beim selben Partner nie billiger, als er ankauft', () => {
    const state = game(6);
    for (const k of Object.values(state.kingdoms)) Object.assign(k, { discovered: true, treaty: true, relation: 100 });
    for (const r of Object.values(state.regions)) r.status = 'claimed';
    addEffect(state, 'Test', [{ mod: 'trade.sell', add: 1.5 }, { mod: 'trade.buy', add: 1.5 }], 1e9);
    for (const partner of routePartners(state)) for (const id of RESOURCE_IDS) {
      expect(routePrice(state, partner.id, 'buy', id)).toBeGreaterThan(routePrice(state, partner.id, 'sell', id));
    }
  });

  it('begrenzt reinen Zwischenhandel über Markt, Angebote und Routen', () => {
    const six = profit(6), day = profit(24);
    expect(six).toBeLessThan(ceiling(6));
    expect(day).toBeLessThan(ceiling(24));
    // Kein Zinseszins: Der Gewinn wächst höchstens linear mit der Zeit.
    expect(day).toBeLessThan(Math.max(six, 2000) * 6);
  });
});

describe('Händler und Aufträge', () => {
  it('erzeugt faire Angebote, die ablaufen und annehmbar sind', () => {
    let seenOffers = 0, accepted = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const state = game((1 + (seed % 6)) as AgeIndex, seed);
      const known = new Set<number>();
      run(state, 6000, () => {
        for (const o of state.trade.offers) {
          if (known.has(o.id)) continue;
          known.add(o.id);
          seenOffers++;
          const ratio = (o.get.amount * RESOURCE_MAP[o.get.res].baseValue) / (o.give.amount * RESOURCE_MAP[o.give.res].baseValue);
          expect(ratio).toBeLessThanOrEqual(OFFERS.barter[1] + 1e-9);
          expect(ratio).toBeGreaterThanOrEqual(0.85);
          expect(o.give.res).not.toBe(o.get.res);
          expect(Number.isInteger(o.give.amount) && Number.isInteger(o.get.amount)).toBe(true);
          if (offerBlocker(state, o) === null && acceptOffer(state, o.id).ok) accepted++;
        }
      });
      expect(state.trade.offers.length).toBeLessThanOrEqual(OFFERS.max);
      expect(state.counters.merchantDeals ?? 0).toBeLessThanOrEqual(known.size);
      assertSane(state);
    }
    expect(seenOffers).toBeGreaterThan(40);
    expect(accepted).toBeGreaterThan(20);
  });

  it('stellt nur lösbare Aufträge und zahlt Aufschlag', () => {
    const state = game(3, 5);
    run(state, 4000);
    expect(state.trade.contracts.length).toBe(CONTRACTS.max);
    for (const c of state.trade.contracts) {
      expect(c.rewardGold).toBeGreaterThanOrEqual(costValue(c.wants) * 1.19);
      for (const [res, amount] of Object.entries(c.wants)) {
        expect(['wood', 'stone', 'food', 'grain', 'planks', 'tools']).toContain(res);
        expect(amount).toBeLessThanOrEqual(capacity(state, res as ResourceId));
        state.resources[res as ResourceId] = amount;
      }
      state.resources.gold = 0;
      expect(contractBlocker(state, c)).toBeNull();
      const xp = state.xp + state.level * 1e6;
      expect(fulfillContract(state, c.id).ok).toBe(true);
      expect(state.resources.gold).toBeGreaterThanOrEqual(c.rewardGold);
      expect(state.xp + state.level * 1e6).toBeGreaterThan(xp);
      expect(fulfillContract(state, c.id).ok).toBe(false);
    }
    expect(state.counters.contracts).toBe(CONTRACTS.max);
    assertSane(state);
    run(state, 2000);
    const next = state.trade.contracts[0];
    expect(next && dismissContract(state, next.id).ok).toBe(true);
  });
});

describe('Handelsrouten', () => {
  it('prüft Partner, Menge und Anzahl', () => {
    const state = ready();
    const route = { partner: 'aldermark', mode: 'sell', res: 'cloth', amount: 5 } as const;
    expect(createRoute(state, route).ok).toBe(false);
    state.kingdoms.aldermark.treaty = true;
    touch(state);
    expect(createRoute(state, { ...route, amount: routeCapacity(state, 'cloth') + 1 }).ok).toBe(false);
    expect(createRoute(state, { ...route, partner: 'green_valley' }).ok).toBe(false);
    expect(createRoute(state, { ...route, mode: 'buy' }).ok).toBe(false);
    expect(createRoute(state, route).ok).toBe(true);
    expect(routeLimit(state)).toBe(1);
    expect(createRoute(state, route).ok).toBe(false);
  });

  it('fährt regelmäßig, zahlt besser als der Markt und lässt sich steuern', () => {
    const state = ready();
    state.kingdoms.aldermark.treaty = true;
    touch(state);
    expect(routePrice(state, 'aldermark', 'sell', 'cloth')).toBeGreaterThan(priceInfo(state, 'cloth').sell);
    const made = createRoute(state, { partner: 'aldermark', mode: 'sell', res: 'cloth', amount: 10 });
    if (!made.ok) throw new Error(made.error);
    const cloth = state.resources.cloth, travel = travelTime(state, 'aldermark');
    run(state, travel * 2 + 1);
    expect(state.counters.routesRun).toBe(2);
    expect(state.resources.cloth).toBeCloseTo(cloth - 20);
    expect(toggleRoute(state, made.value)).toEqual({ ok: true, value: false });
    run(state, travel * 2);
    expect(state.counters.routesRun).toBe(2);
    expect(removeRoute(state, made.value).ok).toBe(true);
    expect(state.trade.routes).toHaveLength(0);
  });

  it('meldet leere Lager, fehlendes Gold und volle Lager, ohne Verluste', () => {
    const state = ready();
    state.kingdoms.aldermark.treaty = true;
    touch(state);
    const sale = createRoute(state, { partner: 'aldermark', mode: 'sell', res: 'food', amount: 20 });
    expect(sale.ok).toBe(true);
    state.resources.food = capacity(state, 'food') * (ROUTES.reserve.food ?? 0);
    const food = state.resources.food;
    run(state, 800);
    expect(state.trade.routes[0]?.lastResult).toBe('noGoods');
    expect(state.resources.food).toBe(food);
    state.trade.routes = [];
    expect(createRoute(state, { partner: 'aldermark', mode: 'buy', res: 'meat', amount: 20 }).ok).toBe(true);
    state.resources.gold = 0;
    run(state, 800);
    expect(state.trade.routes[0]?.lastResult).toBe('noGold');
    state.resources.gold = 5000;
    state.resources.meat = capacity(state, 'meat');
    run(state, 100);
    expect(state.trade.routes[0]?.lastResult).toBe('storageFull');
    expect(state.resources.gold).toBe(5000);
    state.resources.meat = 0;
    run(state, 100);
    expect(state.trade.routes[0]?.lastResult).toBe('ok');
    expect(state.resources.meat).toBe(20);
  });

  it('verkürzt Wege durch Straßen', () => {
    const state = game();
    state.regions.mountains.status = 'claimed';
    const slow = travelTime(state, 'mountains');
    state.regions.mountains.road = 3;
    expect(travelTime(state, 'mountains')).toBeLessThan(slow * 0.7);
  });
});

it('Handel ist deterministisch', () => {
  expect(play()).toBe(play());
});
