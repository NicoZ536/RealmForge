import { describe, expect, it } from 'vitest';
import { BUILD, MAP } from '../../src/game/data/balance';
import { BUILDING_MAP, BUILDINGS } from '../../src/game/data/buildings';
import { TECHS } from '../../src/game/data/techs';
import { derived, touch } from '../../src/game/engine/derived';
import { capacity, entries } from '../../src/game/engine/resources';
import {
  availableRecipes, buildBlocker, buildDuration, buildingCost, cancelConstruction, checkPlacement, constructionQueue, demolish, demolishRefund, enqueueOrder, findSpot, helpBuild,
  isUnlocked, maxCountOf, maxLevelOf, MAX_ORDERS, moveBuilding, placeBuilding, placeRegional, removeOrder, setPaused, setRecipe, tickConstruction, upgradeBlocker, upgradeBuilding,
} from '../../src/game/systems/buildings';
import { validateState } from '../../src/services/validate';
import type { BuildingTypeId, GameState } from '../../src/game/types';
import { addBuilding, fill, newRealm, richRealm } from '../support/realm';

/** Errichtet ein Gebäude über denselben Weg wie die Oberfläche. */
function build(state: GameState, type: BuildingTypeId): number {
  const def = BUILDING_MAP[type];
  if (def.region) {
    state.regions[def.region].status = 'claimed';
    touch(state);
    const placed = placeRegional(state, type);
    if (!placed.ok) throw new Error(`${type}: ${placed.error}`);
    return placed.value;
  }
  const spot = findSpot(state, type, 22, 22);
  if (!spot) throw new Error(`${type}: kein Platz`);
  const placed = placeBuilding(state, type, spot.x, spot.y);
  if (!placed.ok) throw new Error(`${type}: ${placed.error}`);
  return placed.value;
}
const get = (state: GameState, uid: number) => derived(state).byUid.get(uid)!;
const finish = (state: GameState): void => { for (let i = 0; i < 100 && constructionQueue(state).length > 0; i++) tickConstruction(state, 1e7); };

describe('Neubau', () => {
  it('zahlt den Preis, baut in der angegebenen Zeit und besetzt freie Stellen', () => {
    const state = newRealm();
    fill(state);
    const cost = buildingCost(state, 'lumberjack', 1), time = buildDuration(state, 'lumberjack', 1), before = { ...state.resources };
    const uid = build(state, 'lumberjack');
    for (const [res, n] of entries(cost)) expect(state.resources[res]).toBeCloseTo(before[res] - n);
    tickConstruction(state, time - 1);
    expect(get(state, uid).level).toBe(0);
    tickConstruction(state, 1);
    expect(get(state, uid)).toMatchObject({ level: 1, buildLeft: 0, recipe: 'wood' });
    expect(get(state, uid).workers).toBeGreaterThan(0);
    expect(state.counters.built).toBe(1);
  });

  it('nennt den Grund, wenn etwas fehlt', () => {
    const state = newRealm();
    expect(buildBlocker(state, 'castle')).toBe('Noch nicht freigeschaltet');
    for (const res of ['wood', 'stone', 'food', 'gold'] as const) state.resources[res] = 0;
    expect(buildBlocker(state, 'lumberjack')).toMatch(/^Es fehlt/);
    fill(state);
    const hall = state.buildings.find((b) => b.type === 'townhall')!;
    expect(checkPlacement(state, 'lumberjack', hall.x, hall.y, 0).ok).toBe(false);
    expect(placeBuilding(state, 'lumberjack', hall.x, hall.y).ok).toBe(false);
    expect(placeBuilding(state, 'lumberjack', -5, 2).ok).toBe(false);
  });

  it('weitere Exemplare werden teurer und Obergrenzen gelten', () => {
    const state = richRealm(6);
    expect(entries(buildingCost(state, 'sawmill', 1, 3)).reduce((s, [, n]) => s + n, 0)).toBeGreaterThan(entries(buildingCost(state, 'sawmill', 1, 0)).reduce((s, [, n]) => s + n, 0));
    for (let i = 0; i < maxCountOf(state, 'castle'); i++) addBuilding(state, 'castle');
    expect(buildBlocker(state, 'castle')).toBe('Maximale Anzahl erreicht');
  });

  it('Abbruch erstattet den vollen Preis', () => {
    const state = newRealm();
    fill(state, 0.9);
    const before = { ...state.resources }, uid = build(state, 'lumberjack');
    expect(cancelConstruction(state, uid).ok).toBe(true);
    expect(state.resources).toEqual(before);
    expect(get(state, uid)).toBeUndefined();
  });

  it('nur so viele Baustellen wachsen, wie es Bautrupps gibt', () => {
    const state = richRealm(1);
    const uids = Array.from({ length: derived(state).builderSlots + 1 }, () => build(state, 'lumberjack'));
    tickConstruction(state, 1);
    const last = get(state, uids.at(-1)!);
    expect(last).toMatchObject({ status: 'waitingBuilder', buildLeft: last.buildTotal });
    expect(helpBuild(state, last.uid).ok).toBe(false);
    const first = get(state, uids[0]!), left = first.buildLeft;
    expect(helpBuild(state, first.uid).ok).toBe(true);
    expect(first.buildLeft === 0 || first.buildLeft === left - BUILD.helpSeconds).toBe(true);
  });
});

describe('Ausbau, Umzug und Abriss', () => {
  it('Ausbau kostet mehr je Stufe und endet an der Grenze des Zeitalters', () => {
    const state = richRealm(2), mill = addBuilding(state, 'sawmill', 1);
    const cap = maxLevelOf(state, 'sawmill');
    let last = 0;
    while (mill.level < cap) {
      fill(state);
      const price = entries(buildingCost(state, 'sawmill', mill.level + 1)).reduce((s, [, n]) => s + n, 0);
      expect(price).toBeGreaterThan(last);
      last = price;
      const target = mill.level + 1;
      expect(upgradeBuilding(state, mill.uid), upgradeBlocker(state, mill) ?? '').toMatchObject({ ok: true });
      expect(upgradeBuilding(state, mill.uid).ok).toBe(false);
      finish(state);
      expect(mill.level).toBe(target);
    }
    expect(upgradeBlocker(state, mill)).toBe('Höhere Stufen im nächsten Zeitalter');
  });

  /** Regressionstest: Ein fertiger Ausbau schickte freie Bewohner in ruhende Betriebe. */
  it('ein fertiger Ausbau stellt in ruhenden Betrieben niemanden ein', () => {
    for (const paused of [true, false]) {
      const state = richRealm(2), mill = addBuilding(state, 'sawmill', 1, 1);
      setPaused(state, mill.uid, paused);
      expect(upgradeBuilding(state, mill.uid).ok).toBe(true);
      finish(state);
      expect(mill.level).toBe(2);
      if (paused) expect(mill).toMatchObject({ workers: 1, paused: true, status: 'paused' });
      else expect(mill.workers).toBeGreaterThan(1);
    }
  });

  it('Umzug behält Stufe und Arbeiter, Abriss erstattet nur einen Teil', () => {
    const state = newRealm();
    fill(state);
    const uid = build(state, 'lumberjack');
    finish(state);
    const b = get(state, uid), workers = b.workers, spot = findSpot(state, 'lumberjack', b.x + 5, b.y + 5)!;
    expect(moveBuilding(state, uid, spot.x, spot.y, 0).ok).toBe(true);
    expect(get(state, uid)).toMatchObject({ x: spot.x, y: spot.y, level: 1, workers });
    const refund = demolishRefund(state, b), cost = buildingCost(state, 'lumberjack', 1, 0);
    for (const [res, n] of entries(refund)) expect(n).toBeLessThanOrEqual(cost[res]! * MAP.demolishRefund);
    expect(demolish(state, uid).ok).toBe(true);
    expect(get(state, uid)).toBeUndefined();
    expect(demolish(state, state.buildings.find((o) => o.type === 'townhall')!.uid).ok).toBe(false);
  });
});

describe('Rezepte und Aufträge', () => {
  it('begrenzt die Warteschlange und nimmt nur Mögliches an', () => {
    const state = richRealm(4), loom = addBuilding(state, 'weaver', 2, 2);
    const [first] = availableRecipes(state, loom);
    expect(enqueueOrder(state, loom.uid, first!, 0).ok).toBe(false);
    expect(enqueueOrder(state, loom.uid, first!, 1.5).ok).toBe(false);
    expect(enqueueOrder(state, loom.uid, 'planks', 1).ok).toBe(false);
    expect(setRecipe(state, loom.uid, 'planks').ok).toBe(false);
    for (let i = 0; i < MAX_ORDERS; i++) expect(enqueueOrder(state, loom.uid, first!, 1).ok).toBe(true);
    expect(enqueueOrder(state, loom.uid, first!, 1).ok).toBe(false);
    expect(removeOrder(state, loom.uid, 0).ok).toBe(true);
    expect(loom.queue).toHaveLength(MAX_ORDERS - 1);
  });

  /** Regressionstest: Neue Gebäude begannen mit einem Rezept, dessen Technologie noch fehlte. */
  it('jedes Gebäude beginnt nur mit freigeschalteten Waren, auch ganz ohne Forschung', () => {
    const lacking: string[] = [];
    for (const def of BUILDINGS) {
      const state = richRealm(def.age);
      // Das Musterreich darf die erlaubte Anzahl nicht schon ausschöpfen.
      if (maxCountOf(state, def.id) < Infinity) state.buildings = state.buildings.filter((b) => b.type !== def.id);
      // Nur was der Bau selbst voraussetzt, gilt als erforscht.
      for (const r of def.requires ?? []) if (r.metric.startsWith('tech.')) state.research.done.push(r.metric.slice(5));
      if (def.id === 'townhall') continue;
      touch(state);
      for (const [res, n] of entries(buildingCost(state, def.id, 1))) state.resources[res] = Math.max(state.resources[res], n);
      if (!isUnlocked(state, def.id)) { lacking.push(def.id); continue; }
      const b = get(state, build(state, def.id)), open = availableRecipes(state, b);
      expect(b.recipe, def.name).toBe(open[0] ?? null);
      finish(state);
      expect(get(state, b.uid).level, def.name).toBe(1);
      if (b.recipe) expect(open, def.name).toContain(b.recipe);
    }
    // Übrig bleiben höchstens Gebäude, die ein anderes Gebäude voraussetzen.
    for (const id of lacking) expect((BUILDING_MAP[id as BuildingTypeId].requires ?? []).some((r) => !r.metric.startsWith('tech.')), id).toBe(true);
  });

  /** Regressionstest: Ältere Spielstände enthalten Betriebe mit gesperrtem Rezept. */
  it('bereinigt beim Laden gesperrte Rezepte und Aufträge', () => {
    const state = richRealm(3), spot = findSpot(state, 'library', 22, 22)!;
    const library = addBuilding(state, 'library', 2, 0);
    // Die übrigen Testgebäude stehen außerhalb der Karte und gehören nicht in einen Spielstand.
    state.buildings = state.buildings.filter((b) => b.x >= 0 || b === library);
    Object.assign(library, { x: spot.x, y: spot.y, recipe: 'books', queue: [{ recipe: 'books', remaining: 3 }], running: true, progress: 0.4 });
    state.population.total = 3;
    touch(state);
    for (const res of ['leather', 'cloth'] as const) state.resources[res] = Math.min(5, capacity(state, res));
    const saved = JSON.parse(JSON.stringify(state)) as unknown;
    const loaded = validateState(saved).state.buildings.find((b) => b.uid === library.uid)!;
    expect(loaded).toMatchObject({ recipe: null, queue: [], running: false, progress: 0 });
    state.research.done.push(TECHS.find((t) => t.id === 'bookbinding')!.id);
    const kept = validateState(JSON.parse(JSON.stringify(state))).state.buildings.find((b) => b.uid === library.uid)!;
    expect(kept).toMatchObject({ recipe: 'books', queue: [{ recipe: 'books', remaining: 3 }], running: true });
  });
});
