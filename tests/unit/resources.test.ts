import { describe, expect, it } from 'vitest';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../src/game/data/resources';
import { touch } from '../../src/game/engine/derived';
import {
  canAfford, capacity, costValue, drain, exceedsCapacity, freeSpace, gain, gainAll, missing, missingText, niceCeil, scaleCost, spend, storageLimit,
} from '../../src/game/engine/resources';
import { GATHERS } from '../../src/game/data/gathering';
import { TALENTS } from '../../src/game/data/talents';
import { gather, gatherPower } from '../../src/game/systems/gathering';
import { addBuilding, newRealm } from '../support/realm';

describe('Buchungen', () => {
  it('zahlt ganz oder gar nicht', () => {
    const state = newRealm();
    Object.assign(state.resources, { wood: 50, stone: 10 });
    expect(spend(state, { wood: 40, stone: 11 })).toBe(false);
    expect(state.resources).toMatchObject({ wood: 50, stone: 10 });
    expect(spend(state, { wood: 40, stone: 10 })).toBe(true);
    expect(state.resources).toMatchObject({ wood: 10, stone: 0 });
  });

  it('lagert nie über die Kapazität und meldet, was wirklich ankam', () => {
    const state = newRealm(), cap = capacity(state, 'wood');
    state.resources.wood = cap - 5;
    expect(gain(state, 'wood', 20)).toBe(5);
    expect(state.resources.wood).toBe(cap);
    expect(freeSpace(state, 'wood')).toBe(0);
    expect(gain(state, 'wood', 1)).toBe(0);
    state.resources.stone = 0;
    expect(gainAll(state, { wood: 3, stone: 4 })).toEqual({ wood: 0, stone: 4 });
  });

  it('entnimmt höchstens den Bestand', () => {
    const state = newRealm();
    state.resources.wood = 7;
    expect(drain(state, 'wood', 10)).toBe(7);
    expect(state.resources.wood).toBe(0);
  });

  it('nennt Fehlmengen und unterscheidet zu wenig Ware von zu wenig Platz', () => {
    const state = newRealm();
    state.resources.wood = 4;
    expect(canAfford(state, { wood: 4 })).toBe(true);
    expect(missing(state, { wood: 10 })).toEqual([['wood', 6]]);
    expect(missingText(state, { wood: 10 })).toMatch(/^Es fehlt/);
    const tooMuch = { wood: capacity(state, 'wood') + 1 };
    expect(exceedsCapacity(state, tooMuch)).toEqual(['wood']);
    expect(storageLimit(state, tooMuch)).toBe('wood');
    expect(missingText(state, tooMuch)).toContain('Lager fasst nur');
  });

  it('rundet Kosten auf lesbare Werte und nie ab', () => {
    for (const n of [0.2, 3.1, 19.5, 101, 1234, 98_765, 1_234_567]) {
      expect(niceCeil(n)).toBeGreaterThanOrEqual(n);
      expect(niceCeil(n)).toBeLessThanOrEqual(n * 1.06 + 1);
    }
    expect(scaleCost({ wood: 10, gold: 3 }, 2)).toEqual({ wood: 20, gold: 6 });
    expect(costValue({ wood: 2, gold: 3 })).toBe(2 * RESOURCE_MAP.wood.baseValue + 3);
  });

  it('ein Lagerhaus schafft Platz für jede Lagerware', () => {
    const state = newRealm(), before = RESOURCE_IDS.map((id) => capacity(state, id));
    addBuilding(state, 'warehouse', 3);
    RESOURCE_IDS.forEach((id, i) => expect(capacity(state, id), id).toBeGreaterThanOrEqual(before[i]!));
    expect(capacity(state, 'wood')).toBeGreaterThan(before[RESOURCE_IDS.indexOf('wood')]!);
  });
});

describe('Sammeln', () => {
  /** Mittlerer Ertrag vieler Handgriffe ohne Glückstreffer und ohne Fleißrausch. */
  const average = (setup: (s: ReturnType<typeof newRealm>) => void, id: (typeof GATHERS)[number]['id']): number => {
    const state = newRealm();
    setup(state);
    touch(state);
    let sum = 0;
    for (let i = 0; i < 400; i++) {
      state.resources[GATHERS.find((g) => g.id === id)!.resource] = 0;
      state.gather.zeal = 0;
      state.gather.rushUntil = 0;
      const done = gather(state, id);
      if (!done.ok) throw new Error(done.error);
      expect(Number.isInteger(done.value.amount)).toBe(true);
      expect(done.value.amount).toBeGreaterThan(0);
      if (!done.value.crit) sum += done.value.amount;
    }
    return sum;
  };

  it('schon die erste Werkzeugstufe bringt bei jeder Ware mehr', () => {
    for (const g of GATHERS) {
      if (g.age > 0) continue;
      const state = newRealm();
      expect(gatherPower(state, g.id, 1), g.tool).toBeGreaterThan(gatherPower(state, g.id, 0));
      // Gleicher Seed, also gleiche Glückstreffer: Der Unterschied stammt allein vom Werkzeug.
      expect(average((s) => { s.gather.tools[g.id] = 1; }, g.id), g.tool).toBeGreaterThan(average(() => undefined, g.id) * 1.1);
    }
  });

  it('jeder erste Rang eines Sammeltalents wirkt messbar', () => {
    const talents = TALENTS.filter((t) => t.effectsPerRank.some((e) => /^gather\.(all|wood|stone|food|gold)$/.test(e.mod)));
    expect(talents.map((t) => t.name)).toContain('Kräftige Hände');
    for (const t of talents) {
      const id = t.effectsPerRank.map((e) => e.mod.split('.')[1]).find((m) => m !== 'all' && GATHERS.some((g) => g.id === m)) ?? 'wood';
      expect(average((s) => { s.talents[t.id] = 1; }, id as 'wood'), t.name).toBeGreaterThan(average(() => undefined, id as 'wood'));
    }
  });

  it('verliert keine Bruchteile', () => {
    const state = newRealm();
    state.gather.tools.gold = 1;
    let whole = 0, expected = 0;
    for (let i = 0; i < 200; i++) {
      state.resources.gold = 0;
      state.gather.zeal = 0;
      state.gather.rushUntil = 0;
      const power = gatherPower(state, 'gold');
      const done = gather(state, 'gold');
      if (!done.ok || done.value.crit) { state.gather.rest.gold = 0; continue; }
      whole += done.value.amount;
      expected += power;
      state.gather.rest.gold ??= 0;
    }
    expect(Math.abs(whole - expected)).toBeLessThan(whole * 0.1);
  });
});
