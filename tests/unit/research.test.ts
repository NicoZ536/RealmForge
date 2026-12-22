import { describe, expect, it } from 'vitest';
import { TECH_MAP, TECHS } from '../../src/game/data/techs';
import { derived, touch } from '../../src/game/engine/derived';
import { entries } from '../../src/game/engine/resources';
import { cancelResearch, hasTech, queueLimit, researchBlocker, startResearch, techCost, techDuration, tickResearch } from '../../src/game/systems/research';
import type { AgeIndex, GameState } from '../../src/game/types';
import { addBuilding, fill, newRealm, richRealm } from '../support/realm';

function academy(age: AgeIndex = 2): GameState {
  const state = richRealm(age);
  addBuilding(state, 'library', 3, 4);
  fill(state);
  return state;
}
const root = TECHS.find((t) => t.prereqs.length === 0 && !t.requires && t.age <= 2)!;
const child = TECHS.find((t) => t.prereqs.length === 1 && t.prereqs[0] === root.id && t.age <= 2 && !t.requires) ?? TECHS.find((t) => t.prereqs.length > 0 && t.age <= 2)!;

describe('Forschung', () => {
  it('braucht Bibliothek, Zeitalter, Vorgänger und Mittel', () => {
    expect(researchBlocker(newRealm(), root.id)).toBe('Benötigt eine Bibliothek');
    const state = academy();
    expect(researchBlocker(state, 'gibtsnicht')).toBe('Unbekannte Technologie');
    expect(researchBlocker(state, TECHS.find((t) => t.age === 6)!.id)).toBe('Benötigt ein höheres Zeitalter');
    expect(researchBlocker(state, child.id)).toBe(`Benötigt „${TECH_MAP[child.prereqs[0]!]!.name}“`);
    expect(researchBlocker(state, root.id)).toBeNull();
    fill(state, 0);
    expect(researchBlocker(state, root.id)).toMatch(/^Es fehlt/);
  });

  it('kostet sofort, dauert wie angezeigt und schließt ab', () => {
    const state = academy(), stock = { ...state.resources }, cost = techCost(state, root.id), time = techDuration(state, root.id);
    expect(startResearch(state, root.id).ok).toBe(true);
    for (const [res, n] of entries(cost)) expect(state.resources[res]).toBeCloseTo(stock[res] - n);
    expect(startResearch(state, root.id).ok).toBe(false);
    tickResearch(state, time - 1);
    expect(hasTech(state, root.id)).toBe(false);
    tickResearch(state, 1.001);
    expect(hasTech(state, root.id)).toBe(true);
    expect(state.counters.researched).toBe(1);
    expect(researchBlocker(state, root.id)).toBe('Bereits erforscht');
  });

  it('mehr Forscher und höhere Stufen forschen schneller', () => {
    const state = academy(), library = state.buildings.at(-1)!, slow = techDuration(state, root.id);
    library.level = 6;
    touch(state);
    expect(techDuration(state, root.id)).toBeLessThan(slow);
    library.workers = 0;
    touch(state);
    expect(techDuration(state, root.id)).toBeGreaterThan(slow);
    expect(derived(state).researchSpeed).toBeGreaterThan(0);
  });

  it('Abbruch erstattet voll und nimmt darauf aufbauende Forschung mit', () => {
    const state = academy();
    state.research.done.push(...child.prereqs.filter((p) => p !== root.id));
    fill(state, 0.8);
    const stock = { ...state.resources };
    expect(startResearch(state, root.id).ok).toBe(true);
    if (queueLimit(state) > 1 && child.prereqs.includes(root.id)) expect(startResearch(state, child.id).ok).toBe(true);
    expect(cancelResearch(state, root.id).ok).toBe(true);
    expect(state.research.queue).toEqual([]);
    for (const res of Object.keys(stock) as (keyof typeof stock)[]) expect(state.resources[res], res).toBeCloseTo(stock[res]);
    expect(cancelResearch(state, root.id).ok).toBe(false);
  });

  it('jede Technologie wirkt: Boni kommen in den Modifikatoren an', () => {
    for (const t of TECHS) {
      const state = richRealm(6), before = new Map(derived(state).mods);
      state.research.done.push(t.id);
      touch(state);
      for (const e of t.effects) {
        const total = t.effects.filter((o) => o.mod === e.mod).reduce((s, o) => s + o.add, 0);
        expect((derived(state).mods.get(e.mod) ?? 0) - (before.get(e.mod) ?? 0), `${t.name}: ${e.mod}`).toBeCloseTo(total);
      }
    }
  });

  it('eine abgeschlossene Forschung bringt wartenden Betrieben sofort ihre Ware', () => {
    const state = academy(3), library = state.buildings.at(-1)!;
    expect(library.recipe).toBeNull();
    state.research.queue.push({ tech: 'bookbinding', progress: 0, paid: {} });
    tickResearch(state, 1e7);
    expect(library.recipe).toBe('books');
  });
});
