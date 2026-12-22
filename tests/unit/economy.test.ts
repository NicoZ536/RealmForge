import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/game/data/balance';
import { RECIPE_MAP } from '../../src/game/data/recipes';
import { RESOURCE_IDS } from '../../src/game/data/resources';
import { derived, touch } from '../../src/game/engine/derived';
import { capacity, entries } from '../../src/game/engine/resources';
import { simulate, tick } from '../../src/game/engine/simulate';
import { enqueueOrder, refreshRecipes, setPaused, setRecipe } from '../../src/game/systems/buildings';
import { goldFlow, setTax, taxIncome, tickEconomy, wageBill } from '../../src/game/systems/economy';
import { batchInputs, batchOutputs, buildingSpeed, cheer, tickProduction } from '../../src/game/systems/production';
import { marketDepth, buy, sell, spreads } from '../../src/game/systems/trade';
import type { AgeIndex, BuildingTypeId } from '../../src/game/types';
import { makeDemo } from '../support/demo';
import { addBuilding, fill, newRealm, richRealm, runUntil } from '../support/realm';

describe('Gold', () => {
  it('höhere Steuern bringen mehr, unbekannte Sätze werden abgelehnt', () => {
    const state = richRealm(2);
    const income = ([0, 1, 2, 3, 4] as const).map((t) => taxIncome(state, t));
    expect([...income].sort((a, b) => a - b)).toEqual(income);
    expect(setTax(state, 9 as never).ok).toBe(false);
    expect(setTax(state, 4).ok).toBe(true);
    expect(taxIncome(state)).toBe(income[4]);
  });

  it('Löhne beginnen erst im vorgesehenen Zeitalter und folgen der Besetzung', () => {
    const early = richRealm((ECONOMY.wagesFromAge - 1) as AgeIndex);
    addBuilding(early, 'sawmill', 3, 3);
    expect(wageBill(early)).toBe(0);
    const late = richRealm(ECONOMY.wagesFromAge as AgeIndex);
    const mill = addBuilding(late, 'sawmill', 3, 1);
    const one = wageBill(late);
    mill.workers = 3;
    touch(late);
    expect(wageBill(late)).toBeCloseTo(one * 3);
  });

  it('bucht den ausgewiesenen Nettofluss und merkt sich offene Löhne', () => {
    const state = richRealm(3);
    addBuilding(state, 'smithy', 5, 5);
    state.resources.gold = 1000;
    const { net } = goldFlow(state);
    for (let i = 0; i < 60; i++) tickEconomy(state, 1);
    expect(state.resources.gold).toBeCloseTo(1000 + net, 1);
    for (let i = 0; i < 40; i++) addBuilding(state, 'smithy', 14, 15);
    state.population.total = 700;
    setTax(state, 0);
    touch(state);
    state.resources.gold = 0;
    expect(goldFlow(state).net).toBeLessThan(0);
    for (let i = 0; i < 60; i++) tickEconomy(state, 1);
    expect(state.resources.gold).toBe(0);
    expect(state.economy.unpaid).toBeGreaterThan(0);
  });
});

describe('Herstellung', () => {
  it('verbraucht Zutaten zu Beginn, liefert am Ende und zählt mit', () => {
    const state = richRealm(1);
    const mill = addBuilding(state, 'sawmill', 1, 2);
    fill(state, 0.5);
    const recipe = RECIPE_MAP[mill.recipe!]!, needs = batchInputs(state, mill, recipe).wood!, makes = batchOutputs(state, mill, recipe).planks!;
    const { wood, planks } = state.resources;
    tickProduction(state, 1);
    expect(mill.status).toBe('active');
    expect(state.resources.wood).toBeCloseTo(wood - needs);
    expect(state.resources.planks).toBe(planks);
    tickProduction(state, recipe.duration / buildingSpeed(state, mill) - 1);
    expect(state.resources.planks).toBeCloseTo(planks + makes);
    expect(state.counters['produced.planks']).toBeCloseTo(makes);
  });

  it('nennt den Grund, wenn ein Betrieb steht', () => {
    const state = richRealm(1), mill = addBuilding(state, 'sawmill', 1, 2);
    state.resources.planks = 0;
    state.resources.wood = 0;
    tickProduction(state, 1);
    expect(mill.status).toBe('noInput');
    state.resources.wood = 100;
    state.resources.planks = capacity(state, 'planks');
    tickProduction(state, 1);
    expect(mill.status).toBe('storageFull');
    mill.workers = 0;
    touch(state);
    tickProduction(state, 1);
    expect(mill.status).toBe('noWorkers');
    setPaused(state, mill.uid, true);
    tickProduction(state, 1);
    expect(mill.status).toBe('paused');
  });

  it('Anfeuern beschleunigt und verlangt danach eine Pause', () => {
    const state = richRealm(1), mill = addBuilding(state, 'sawmill', 1, 2);
    const normal = buildingSpeed(state, mill);
    expect(cheer(state, mill.uid).ok).toBe(true);
    expect(buildingSpeed(state, mill)).toBeGreaterThan(normal);
    expect(cheer(state, mill.uid).ok).toBe(false);
  });

  /** Regressionstest: Bibliothek und Heilerhaus stellten Bücher und Heiltränke her, bevor die Technologie erforscht war. */
  it.each([['library', 'bookbinding', 'books'], ['healer', 'herbal_medicine', 'medicine']] as const)('%s stellt ohne „%s“ nichts her und meldet keine fehlenden Rohstoffe', (type, tech, ware) => {
    for (const stocked of [true, false]) {
      const state = richRealm(3);
      const b = addBuilding(state, type, 3, 4);
      fill(state, stocked ? 0.5 : 0);
      expect(b.recipe).toBeNull();
      for (let i = 0; i < 300; i++) { tickProduction(state, 1); expect(b.status).toBe('active'); }
      expect(state.counters[`produced.${ware}`] ?? 0).toBe(0);
      fill(state, 0.5);
      state.research.done.push(tech);
      touch(state);
      refreshRecipes(state);
      expect(b.recipe).toBe(ware);
      for (let i = 0; i < 300; i++) tickProduction(state, 1);
      expect(state.counters[`produced.${ware}`]).toBeGreaterThan(0);
    }
  });

  /** Regressionstest: Nach einem Ausbau erstattete der Warenwechsel die Zutaten der neuen, größeren Stufe. */
  it('ein Warenwechsel erstattet genau das Bezahlte, auch nach einem Ausbau', () => {
    const state = richRealm(5);
    state.research.done.push('goldsmithing');
    touch(state);
    const smithy = addBuilding(state, 'smithy', 3, 4);
    fill(state, 0.5);
    const before = { ...state.resources };
    tickProduction(state, 1);
    expect(smithy.running).toBe(true);
    const first = smithy.recipe!;
    const paid = entries(RECIPE_MAP[first]!.inputs).map(([res]) => before[res] - state.resources[res]);
    expect(Math.max(...paid)).toBeGreaterThan(0);
    smithy.level = 9;
    touch(state);
    const other = Object.keys(RECIPE_MAP).find((id) => RECIPE_MAP[id as never] && id !== first && setRecipe(state, smithy.uid, id as never).ok);
    expect(other).toBeDefined();
    for (const res of RESOURCE_IDS) expect(state.resources[res], res).toBeCloseTo(before[res], 6);
    // Wiederholtes Hin und Her schöpft ebenfalls nichts.
    for (let i = 0; i < 6; i++) { setRecipe(state, smithy.uid, i % 2 ? other as never : first); tickProduction(state, 0.01); smithy.level++; touch(state); }
    setRecipe(state, smithy.uid, first);
    setRecipe(state, smithy.uid, other as never);
    for (const res of RESOURCE_IDS) expect(state.resources[res], res).toBeLessThanOrEqual(before[res] + 1e-6);
  });

  it('ein vorgezogener Auftrag läuft zuerst und endet nach der bestellten Zahl', () => {
    const state = richRealm(3), smithy = addBuilding(state, 'smithy', 2, 3);
    state.research.done.push('weaponsmithing');
    touch(state);
    fill(state, 0.5);
    const order = 'weapons' as const;
    expect(enqueueOrder(state, smithy.uid, order, 2).ok).toBe(true);
    const standard = smithy.recipe;
    expect(runUntil(state, () => smithy.queue.length === 0)).toBeLessThan(3600);
    expect(state.counters['produced.weapons']).toBeGreaterThan(0);
    expect(smithy.recipe).toBe(standard);
  });
});

describe('Markt ohne Hintertür', () => {
  /** Regressionstest: Ruhende Handelshäuser machten den Markt flach; dann kaufte man teuer beeinflusst ein und verkaufte tief. */
  it('Kaufen, Betriebe umschalten und Verkaufen bringt zur selben Zeit nie Gewinn', () => {
    for (const age of [1, 2, 3, 4, 5, 6] as const) {
      const base = makeDemo(newRealm(), age, 60);
      const switches: BuildingTypeId[] = ['market', 'tradehouse', 'harbor', 'guildhall', 'bank'].filter((t) => base.buildings.some((b) => b.type === t)) as BuildingTypeId[];
      expect(switches.length).toBeGreaterThan(0);
      for (const res of RESOURCE_IDS) {
        if (res === 'gold') continue;
        for (const first of [true, false]) for (const share of [0.02, 0.4]) for (const staff of [false, true]) {
          const state = structuredClone(base);
          touch(state);
          const toggle = (rest: boolean) => {
            for (const b of state.buildings) if (switches.includes(b.type) && (b.type !== 'market' || staff)) { if (staff) b.workers = rest ? 0 : 1; else setPaused(state, b.uid, rest); }
            touch(state);
          };
          state.resources[res] = 0;
          state.resources.gold = capacity(state, 'gold') / 2;
          toggle(first);
          const gold = state.resources.gold, amount = Math.floor(capacity(state, res) * share);
          if (amount < 1 || !buy(state, res, amount).ok) continue;
          toggle(!first);
          sell(state, res, amount);
          expect(state.resources.gold, `${res}, Zeitalter ${age}`).toBeLessThanOrEqual(gold + 1e-6);
        }
      }
    }
  });

  it('die Markttiefe folgt der Stufe, nicht der Besetzung', () => {
    const state = richRealm(4);
    addBuilding(state, 'market', 5, 2);
    const flat = marketDepth(state);
    const house = addBuilding(state, 'tradehouse', 5, 3);
    const deep = marketDepth(state);
    expect(deep).toBeGreaterThan(flat);
    setPaused(state, house.uid, true);
    expect(marketDepth(state)).toBeCloseTo(deep);
    house.workers = 0;
    setPaused(state, house.uid, false);
    expect(marketDepth(state)).toBeCloseTo(deep);
    house.level = 6;
    touch(state);
    expect(marketDepth(state)).toBeGreaterThan(deep);
    const { sell: s, buy: b } = spreads(state);
    expect(b).toBeGreaterThan(s);
  });
});

describe('Goldenes Zeitalter', () => {
  it('Goldbrokat und Reichsinsignien laufen als Kette durch Weberei und Hofmanufaktur', () => {
    const state = richRealm(6);
    state.research.done.push('goldsmithing', 'manufactory');
    touch(state);
    const loom = addBuilding(state, 'weaver', 8, 12), court = addBuilding(state, 'courtworks', 3, 16);
    fill(state, 0.5);
    state.resources.brocade = state.resources.regalia = 0;
    expect(setRecipe(state, loom.uid, 'brocade').ok).toBe(true);
    expect(court.recipe).toBe('regalia');
    tick(state);
    expect(court.status).toBe('noInput');
    simulate(state, 1800);
    expect(state.counters['produced.brocade']).toBeGreaterThan(0);
    expect(state.counters['produced.regalia']).toBeGreaterThan(0);
    expect(derived(state).byUid.get(court.uid)!.status).toBe('active');
  });

  it('gibt es vor dem Goldenen Zeitalter nicht', () => {
    const state = richRealm(5), loom = addBuilding(state, 'weaver', 8, 12);
    expect(setRecipe(state, loom.uid, 'brocade').ok).toBe(false);
  });
});
