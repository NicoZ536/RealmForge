import { BUILD, HAPPINESS, MAP, POPULATION, PRODUCTION, STORAGE } from '../data/balance';
import { BUILDING_MAP } from '../data/buildings';
import { RESOURCES } from '../data/resources';
import type { Building, GameState, HappinessFactorId, ModKey, ResourceId } from '../types';
import { buildModTable, type ModTable } from './modifiers';
import { scaled, slotsOf, staffing } from './staffing';
import { terrainAt } from './world';

/**
 * Aus dem Zustand abgeleitete Werte. Sie sind eine reine Funktion des Zustands und werden
 * nur neu berechnet, nachdem touch(state) aufgerufen wurde. Jede Änderung an Gebäuden,
 * Arbeitern, Forschung, Effekten usw. MUSS touch(state) aufrufen.
 */
export interface Derived {
  mods: ModTable;
  /** Was zu `mods` hinzukäme, wären alle Gebäude in Betrieb und voll besetzt. */
  idleMods: ModTable;
  capacity: Record<ResourceId, number>;
  popCap: number;
  assigned: number;
  slots: number;
  /** Produktionsgebäude in Abarbeitungsreihenfolge (Priorität, dann Alter). */
  order: Building[];
  /** Statischer Geschwindigkeitsfaktor je Gebäude (Besetzung, Boni, Weg, Nachbarschaft). */
  speed: Map<number, number>;
  coverage: Partial<Record<HappinessFactorId, number>>;
  security: number;
  beauty: number;
  researchSpeed: number;
  goldIncome: number;
  upkeep: number;
  builderSlots: number;
  byUid: Map<number, Building>;
}

const cache = new WeakMap<GameState, Derived>();

export function touch(state: GameState): void {
  cache.delete(state);
}

export function derived(state: GameState): Derived {
  let d = cache.get(state);
  if (!d) {
    d = compute(state);
    cache.set(state, d);
  }
  return d;
}

/** Summe aller additiven Modifikatoren für einen Schlüssel (0 = kein Bonus). */
export const mod = (state: GameState, key: ModKey): number => derived(state).mods.get(key) ?? 0;

/** Wie `mod`, aber unabhängig davon, ob Gebäude gerade ruhen oder unterbesetzt sind. */
export const fullMod = (state: GameState, key: ModKey): number => mod(state, key) + (derived(state).idleMods.get(key) ?? 0);

/** Tatsächliche Grundfläche unter Berücksichtigung der Drehung. */
export function footprint(b: Pick<Building, 'type' | 'rot'>): [number, number] {
  const [w, h] = BUILDING_MAP[b.type].size;
  return b.rot % 2 === 0 ? [w, h] : [h, w];
}

export function roadTiles(state: GameState): Set<number> {
  const set = new Set<number>();
  for (const b of state.buildings) if (b.type === 'road') set.add(b.y * MAP.size + b.x);
  return set;
}

export function touchesRoad(b: Building, roads: Set<number>): boolean {
  if (b.region) return false;
  const [w, h] = footprint(b);
  for (let i = 0; i < w; i++) {
    if (roads.has((b.y - 1) * MAP.size + b.x + i) || roads.has((b.y + h) * MAP.size + b.x + i)) return true;
  }
  for (let i = 0; i < h; i++) {
    if (roads.has((b.y + i) * MAP.size + b.x - 1) || roads.has((b.y + i) * MAP.size + b.x + w)) return true;
  }
  return false;
}

export function adjacencyBonus(state: GameState, b: Pick<Building, 'type' | 'rot' | 'x' | 'y'>): number {
  const adj = BUILDING_MAP[b.type].adjacency;
  if (!adj) return 0;
  const [w, h] = footprint(b);
  let hits = 0;
  for (let y = b.y - adj.radius; y < b.y + h + adj.radius; y++) {
    for (let x = b.x - adj.radius; x < b.x + w + adj.radius; x++) {
      if (x >= b.x && x < b.x + w && y >= b.y && y < b.y + h) continue;
      if (terrainAt(state, x, y) === adj.terrain) hits++;
    }
  }
  return Math.min(adj.max, hits * adj.bonus);
}

function compute(state: GameState): Derived {
  const mods = buildModTable(state);
  const idleMods = new Map<ModKey, number>();
  const get = (key: ModKey) => mods.get(key) ?? 0;
  const roads = roadTiles(state);
  const byUid = new Map<number, Building>();
  const order: Building[] = [];
  const speed = new Map<number, number>();
  const coverage: Partial<Record<HappinessFactorId, number>> = {};
  const storage: Record<string, number> = {};
  let popCap = 0, assigned = 0, slots = 0, security = 0, beauty = 0, research = 0, goldIncome = 0, upkeep = 0, townhall = 0;

  for (const b of state.buildings) {
    byUid.set(b.uid, b);
    if (b.level <= 0) continue;
    const def = BUILDING_MAP[b.type];
    const staff = b.paused ? 0 : staffing(b);
    if (staff < 1) for (const e of def.effectsPerLevel ?? []) idleMods.set(e.mod, (idleMods.get(e.mod) ?? 0) + e.add * b.level * (1 - staff));
    assigned += b.workers;
    slots += slotsOf(b);
    popCap += scaled(def.housing, b.level);
    beauty += def.beauty ?? 0;
    security += scaled(def.security, b.level) * staff;
    research += scaled(def.researchSpeed, b.level) * staff;
    goldIncome += scaled(def.goldIncome, b.level) * staff;
    upkeep += scaled(def.upkeep, b.level);
    if (b.type === 'townhall') townhall = Math.max(townhall, b.level);
    if (def.service) coverage[def.service.factor] = (coverage[def.service.factor] ?? 0) + scaled(def.service.coverage, b.level) * staff;
    for (const [key, value] of Object.entries(def.storage ?? {})) storage[key] = (storage[key] ?? 0) + scaled(value, b.level);
    if (def.recipes) {
      order.push(b);
      const profession = def.workers?.profession;
      const training = profession ? state.population.training[profession] * PRODUCTION.trainingBonus : 0;
      const place = 1 + (touchesRoad(b, roads) ? MAP.roadBonus : 0) + (b.region ? regionBonus(state, b) : adjacencyBonus(state, b));
      const labour = 1 + get('worker.efficiency') + training + (profession ? get(`profession.${profession}`) : 0);
      speed.set(b.uid, staff * place * labour);
    }
  }
  order.sort((a, b) => b.priority - a.priority || a.uid - b.uid);

  const ageStorage = 1 + state.age * STORAGE.perAge;
  const capacity = {} as Record<ResourceId, number>;
  for (const def of RESOURCES) {
    const isGold = def.id === 'gold';
    const base = isGold ? STORAGE.goldBase + (storage.gold ?? 0) : STORAGE.base[def.category] + (storage[def.category] ?? 0);
    const bonus = 1 + get('storage.all') + (isGold ? 0 : get(`storage.cat.${def.category}`)) + get(`storage.res.${def.id}`);
    capacity[def.id] = Math.floor(base * ageStorage * bonus * def.storageFactor);
  }

  return {
    mods, idleMods, capacity, assigned, slots, order, speed, coverage, byUid, goldIncome, upkeep, beauty,
    popCap: Math.max(POPULATION.minimum, Math.floor(popCap * (1 + get('pop.cap')))),
    security: security + get('security.flat'),
    researchSpeed: (1 + research) * (1 + get('research.speed')),
    builderSlots: BUILD.baseSlots + BUILD.slotTownhallLevels.filter((l) => townhall >= l).length + Math.floor(get('build.slots')),
  };
}

/** Straße (+10 % je Stufe) und Außenposten (+8 % je Stufe) beschleunigen regionale Gebäude. */
function regionBonus(state: GameState, b: Building): number {
  const region = b.region ? state.regions[b.region] : null;
  return region ? region.road * 0.1 + region.outpost * 0.08 : 0;
}

export const beautyBonus = (state: GameState): number =>
  Math.min(HAPPINESS.beautyCap, derived(state).beauty / (1 + state.population.total / 400));
