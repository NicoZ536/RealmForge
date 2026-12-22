import { BUILD, MAP } from '../data/balance';
import { BUILDING_MAP, BUILDINGS } from '../data/buildings';
import { RECIPE_MAP } from '../data/recipes';
import type { ActionResult, Building, BuildingTypeId, Cost, GameState, Priority, RecipeId, RegionId, Rotation } from '../types';
import { derived, footprint, mod, touch } from '../engine/derived';
import { addLog, nextId } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, costValue, count, entries, gainAll, missingText, scaleCost, spend } from '../engine/resources';
import { emit } from '../engine/signals';
import { slotsOf } from '../engine/staffing';
import { inTerritory, terrainAt } from '../engine/world';
import { freeCitizens } from './population';
import { activeRecipe, batchInputs } from './production';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const findBuilding = (state: GameState, uid: number): Building | undefined => derived(state).byUid.get(uid);
export const countType = (state: GameState, type: BuildingTypeId): number => state.buildings.filter((b) => b.type === type).length;

export function maxLevelOf(state: GameState, type: BuildingTypeId): number {
  return Math.min(BUILDING_MAP[type].maxLevel, BUILD.levelCapByAge[state.age] ?? 3);
}

export function maxCountOf(state: GameState, type: BuildingTypeId): number {
  return BUILDING_MAP[type].maxCount?.[state.age] ?? Infinity;
}

/** Kosten für das Erreichen von `level` (1 = Neubau; `existing` = bereits vorhandene Exemplare). */
export function buildingCost(state: GameState, type: BuildingTypeId, level: number, existing = countType(state, type)): Cost {
  const def = BUILDING_MAP[type];
  const factor = Math.max(0.3, 1 + mod(state, 'build.cost'));
  const copies = level === 1 ? (def.countGrowth ?? 1) ** existing : 1;
  const total = scaleCost(def.cost, def.costGrowth ** (level - 1) * copies * factor);
  for (const extra of def.extraCosts ?? []) {
    if (level < extra.fromLevel) continue;
    for (const [res, amount] of entries(scaleCost(extra.cost, def.costGrowth ** (level - extra.fromLevel) * factor))) {
      total[res] = (total[res] ?? 0) + amount;
    }
  }
  return total;
}

export function buildDuration(state: GameState, type: BuildingTypeId, level: number): number {
  const def = BUILDING_MAP[type];
  return Math.max(0, Math.round((def.buildTime * def.buildTimeGrowth ** (level - 1)) / (1 + mod(state, 'build.speed'))));
}

export function isUnlocked(state: GameState, type: BuildingTypeId): boolean {
  const def = BUILDING_MAP[type];
  return state.age >= def.age && unmetRequirements(state, def.requires).length === 0;
}

export const unlockedTypes = (state: GameState): BuildingTypeId[] => BUILDINGS.filter((d) => isUnlocked(state, d.id)).map((d) => d.id);

// ───────────────────────────── Platzierung ─────────────────────────────

export interface PlacementCheck {
  ok: boolean;
  error: string | null;
  tiles: { x: number; y: number; ok: boolean }[];
}

/** Belegte Kacheln (Index y*size+x → uid). */
export function occupancy(state: GameState, ignoreUid = -1): Map<number, number> {
  const map = new Map<number, number>();
  for (const b of state.buildings) {
    if (b.region || b.uid === ignoreUid) continue;
    const [w, h] = footprint(b);
    for (let y = b.y; y < b.y + h; y++) for (let x = b.x; x < b.x + w; x++) map.set(y * MAP.size + x, b.uid);
  }
  return map;
}

export function checkPlacement(state: GameState, type: BuildingTypeId, x: number, y: number, rot: Rotation, ignoreUid = -1): PlacementCheck {
  const def = BUILDING_MAP[type];
  const [w, h] = footprint({ type, rot });
  const taken = occupancy(state, ignoreUid);
  const tiles: PlacementCheck['tiles'] = [];
  let error: string | null = null;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      const terrain = terrainAt(state, tx, ty);
      let problem: string | null = null;
      if (!terrain || !inTerritory(state, tx, ty)) problem = 'Außerhalb deines Gebiets';
      else if (terrain === 'water') problem = 'Auf Wasser kann nicht gebaut werden';
      else if (terrain === 'rock') problem = 'Der Fels ist zu steil';
      else if (taken.has(ty * MAP.size + tx)) problem = 'Hier steht bereits etwas';
      tiles.push({ x: tx, y: ty, ok: problem === null });
      error ??= problem;
    }
  }
  if (!error && def.placement) {
    const wanted = def.placement === 'nearWater' ? 'water' : 'rock';
    let near = false;
    for (let ty = y - 1; ty <= y + h && !near; ty++) {
      for (let tx = x - 1; tx <= x + w && !near; tx++) near = terrainAt(state, tx, ty) === wanted;
    }
    if (!near) {
      error = wanted === 'water' ? 'Muss direkt am Wasser stehen' : 'Muss direkt am Fels stehen';
      for (const t of tiles) t.ok = false;
    }
  }
  return { ok: error === null, error, tiles };
}

/** Sucht spiralförmig um (x, y) den nächsten gültigen Bauplatz. */
export function findSpot(state: GameState, type: BuildingTypeId, x: number, y: number, rot: Rotation = 0, ignoreUid = -1): { x: number; y: number } | null {
  for (let r = 0; r < MAP.size; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (checkPlacement(state, type, x + dx, y + dy, rot, ignoreUid).ok) return { x: x + dx, y: y + dy };
      }
    }
  }
  return null;
}

function clearForest(state: GameState, b: Building): void {
  const [w, h] = footprint(b);
  let felled = 0;
  for (let y = b.y; y < b.y + h; y++) {
    for (let x = b.x; x < b.x + w; x++) {
      if (terrainAt(state, x, y) !== 'forest') continue;
      state.map.cleared.push(y * MAP.size + x);
      felled++;
    }
  }
  if (felled > 0) gainAll(state, { wood: felled * MAP.clearWood });
}

// ───────────────────────────── Bauen ─────────────────────────────

/** Allgemeine Prüfung, ob ein Neubau (unabhängig vom Ort) möglich ist. Null = ja. */
export function buildBlocker(state: GameState, type: BuildingTypeId): string | null {
  const def = BUILDING_MAP[type];
  if (state.age < def.age) return 'Noch nicht freigeschaltet';
  const unmet = unmetRequirements(state, def.requires);
  if (unmet[0]) return requirementText(unmet[0]);
  if (countType(state, type) >= maxCountOf(state, type)) return 'Maximale Anzahl erreicht';
  if (def.region && state.regions[def.region].status !== 'claimed') return 'Region noch nicht erschlossen';
  const cost = buildingCost(state, type, 1);
  if (!canAfford(state, cost)) return missingText(state, cost);
  return null;
}

function createBuilding(state: GameState, type: BuildingTypeId, x: number, y: number, rot: Rotation, region: RegionId | null): Building {
  const b: Building = {
    uid: nextId(state), type, level: 0, x, y, rot, region, workers: 0, priority: 1, paused: false, status: 'constructing',
    buildLeft: 0, buildTotal: 0, buildSeq: nextId(state), paid: null, recipe: null, progress: 0, running: false,
    queue: [], cheerUntil: 0, cheerReadyAt: 0,
  };
  b.recipe = availableRecipes(state, b)[0] ?? null;
  return b;
}

export function placeBuilding(state: GameState, type: BuildingTypeId, x: number, y: number, rot: Rotation = 0): ActionResult<number> {
  const def = BUILDING_MAP[type];
  if (def.region) return fail('Dieses Gebäude wird in seiner Region errichtet');
  const blocker = buildBlocker(state, type);
  if (blocker) return fail(blocker);
  const spot = checkPlacement(state, type, x, y, rot);
  if (!spot.ok) return fail(spot.error ?? 'Hier kann nicht gebaut werden');
  return { ok: true, value: startNew(state, createBuilding(state, type, x, y, rot, null)) };
}


export function placeRegional(state: GameState, type: BuildingTypeId): ActionResult<number> {
  const def = BUILDING_MAP[type];
  if (!def.region) return fail('Kein regionales Gebäude');
  if (countType(state, type) > 0) return fail('Bereits errichtet');
  const blocker = buildBlocker(state, type);
  if (blocker) return fail(blocker);
  return { ok: true, value: startNew(state, createBuilding(state, type, -1, -1, 0, def.region)) };
}

function startNew(state: GameState, b: Building): number {
  const cost = buildingCost(state, b.type, 1);
  if (!spend(state, cost, 'build')) throw new Error('Kosten wurden vorab geprüft');
  const time = buildDuration(state, b.type, 1);
  b.paid = cost;
  b.buildLeft = b.buildTotal = time;
  if (!b.region) clearForest(state, b);
  state.buildings.push(b);
  touch(state);
  if (time <= 0) finishConstruction(state, b);
  else emit({ type: 'buildStarted', uid: b.uid });
  return b.uid;
}

/** Null = Upgrade möglich, sonst Begründung. */
export function upgradeBlocker(state: GameState, b: Building): string | null {
  const def = BUILDING_MAP[b.type];
  if (b.level === 0 || b.buildLeft > 0) return 'Wird bereits gebaut';
  if (b.level >= def.maxLevel) return 'Maximal ausgebaut';
  if (b.level >= maxLevelOf(state, b.type)) return 'Höhere Stufen im nächsten Zeitalter';
  const cost = buildingCost(state, b.type, b.level + 1);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function upgradeBuilding(state: GameState, uid: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  const blocker = upgradeBlocker(state, b);
  if (blocker) return fail(blocker);
  const cost = buildingCost(state, b.type, b.level + 1);
  spend(state, cost, 'build');
  b.paid = cost;
  b.buildSeq = nextId(state);
  b.buildLeft = b.buildTotal = Math.max(1, buildDuration(state, b.type, b.level + 1));
  touch(state);
  emit({ type: 'buildStarted', uid });
  return { ok: true, value: undefined };
}

export function cancelConstruction(state: GameState, uid: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b || b.buildLeft <= 0) return fail('Hier wird nicht gebaut');
  if (b.paid) gainAll(state, b.paid, 'build');
  b.paid = null;
  b.buildLeft = b.buildTotal = 0;
  if (b.level === 0) state.buildings = state.buildings.filter((o) => o.uid !== uid);
  touch(state);
  return { ok: true, value: undefined };
}

export function demolishRefund(state: GameState, b: Building): Cost {
  const refund: Cost = {};
  for (let level = 1; level <= b.level; level++) {
    for (const [res, amount] of entries(buildingCost(state, b.type, level, 0))) {
      refund[res] = Math.floor((refund[res] ?? 0) + amount * MAP.demolishRefund);
    }
  }
  return refund;
}

export function demolish(state: GameState, uid: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  if (b.type === 'townhall') return fail('Das Rathaus kann nicht abgerissen werden');
  if (b.type === 'wonder') return fail('Das Weltwunder kann nicht abgerissen werden');
  if (b.level === 0) return cancelConstruction(state, uid);
  // Laufendes Upgrade voll, fertige Stufen anteilig erstatten – erst danach sinkt ggf. die Kapazität.
  if (b.paid) gainAll(state, b.paid, 'build');
  gainAll(state, demolishRefund(state, b), 'build');
  state.buildings = state.buildings.filter((o) => o.uid !== uid);
  touch(state);
  return { ok: true, value: undefined };
}

export function moveBuilding(state: GameState, uid: number, x: number, y: number, rot: Rotation): ActionResult {
  const b = findBuilding(state, uid);
  if (!b || b.region) return fail('Kann nicht verschoben werden');
  const spot = checkPlacement(state, b.type, x, y, rot, uid);
  if (!spot.ok) return fail(spot.error ?? 'Hier ist kein Platz');
  Object.assign(b, { x, y, rot });
  clearForest(state, b);
  touch(state);
  return { ok: true, value: undefined };
}

// ───────────────────────────── Baufortschritt ─────────────────────────────

export const constructionQueue = (state: GameState): Building[] =>
  state.buildings.filter((b) => b.buildLeft > 0).sort((a, b) => a.buildSeq - b.buildSeq);

export function tickConstruction(state: GameState, dt: number): void {
  const queue = constructionQueue(state);
  if (queue.length === 0) return;
  const slots = derived(state).builderSlots;
  queue.forEach((b, i) => {
    if (i >= slots) {
      if (b.level === 0) b.status = 'waitingBuilder';
      return;
    }
    if (b.level === 0) b.status = 'constructing';
    b.buildLeft = Math.max(0, b.buildLeft - dt);
    if (b.buildLeft <= 1e-9) finishConstruction(state, b);
  });
}

/** Tippen auf eine Baustelle: Mithelfen verkürzt die Restzeit. */
export function helpBuild(state: GameState, uid: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b || b.buildLeft <= 0) return fail('Hier wird nicht gebaut');
  const index = constructionQueue(state).indexOf(b);
  if (index >= derived(state).builderSlots) return fail('Wartet auf einen Bautrupp');
  b.buildLeft = Math.max(0, b.buildLeft - BUILD.helpSeconds);
  count(state, 'helped');
  if (b.buildLeft <= 0) finishConstruction(state, b);
  return { ok: true, value: undefined };
}

function finishConstruction(state: GameState, b: Building): void {
  const isNew = b.level === 0;
  const def = BUILDING_MAP[b.type];
  b.level += 1;
  b.buildLeft = b.buildTotal = 0;
  const value = b.paid ? costValue(b.paid) : 0;
  b.paid = null;
  b.status = b.paused ? 'paused' : 'idle';
  touch(state);
  if (def.category !== 'decor') {
    count(state, isNew ? 'built' : 'upgraded');
    // Freie Bewohner übernehmen neue Arbeitsplätze sofort; das erspart Leerlauf nach jedem Bau. Ruhende Betriebe stellen niemanden ein.
    const hire = b.paused ? 0 : Math.min(freeCitizens(state), slotsOf(b) - b.workers);
    if (hire > 0) {
      b.workers += hire;
      touch(state);
    }
    grantXp(state, Math.max(2, Math.round(BUILD.xpFactor * value ** BUILD.xpExponent)));
    addLog(state, `building:${b.type}`, isNew ? `${def.name} wurde errichtet.` : `${def.name} erreicht Stufe ${b.level}.`, 'good');
  }
  emit({ type: isNew ? 'buildDone' : 'upgradeDone', uid: b.uid });
}

// ───────────────────────────── Betrieb ─────────────────────────────

export function setPriority(state: GameState, uid: number, priority: Priority): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  b.priority = priority;
  touch(state);
  return { ok: true, value: undefined };
}

export function setPaused(state: GameState, uid: number, paused: boolean): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  b.paused = paused;
  b.status = paused ? 'paused' : 'idle';
  touch(state);
  return { ok: true, value: undefined };
}

export function availableRecipes(state: GameState, b: Building): RecipeId[] {
  return (BUILDING_MAP[b.type].recipes ?? []).filter((id) => {
    const def = RECIPE_MAP[id];
    return def && state.age >= def.age && unmetRequirements(state, def.requires).length === 0;
  });
}

/**
 * Gleicht die Standardrezepte mit dem Freigeschalteten ab: Betriebe ohne Ware beginnen, sobald Zeitalter oder Technik
 * eine erlauben; gesperrte Rezepte (ältere Spielstände) werden abgelegt. Aufzurufen nach jeder Freischaltung.
 */
export function refreshRecipes(state: GameState): void {
  for (const b of state.buildings) {
    if (!BUILDING_MAP[b.type].recipes) continue;
    const open = availableRecipes(state, b);
    if (b.recipe && open.includes(b.recipe) && b.queue.every((o) => open.includes(o.recipe))) continue;
    rearrange(state, b, () => {
      b.queue = b.queue.filter((o) => open.includes(o.recipe));
      if (!b.recipe || !open.includes(b.recipe)) b.recipe = open[0] ?? null;
    });
  }
}

/** Ändert die Auftragslage; wechselt dadurch die Ware, wird der angefangene Durchlauf erstattet und verworfen. */
function rearrange(state: GameState, b: Building, change: () => void): void {
  const before = activeRecipe(b);
  // Erstattet wird das wirklich Bezahlte; ein Ausbau während des Durchlaufs darf die Erstattung nicht erhöhen.
  const inputs = before && b.running ? (b.batchPaid ?? batchInputs(state, b, before)) : null;
  change();
  if (!inputs || activeRecipe(b) === before) return;
  gainAll(state, inputs);
  b.batchPaid = null;
  b.running = false;
  b.progress = 0;
}

/** Legt das Standardrezept fest, das bei leerer Warteschlange unbegrenzt läuft. */
export function setRecipe(state: GameState, uid: number, recipe: RecipeId): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  if (!availableRecipes(state, b).includes(recipe)) return fail('Rezept nicht verfügbar');
  rearrange(state, b, () => { b.recipe = recipe; });
  return { ok: true, value: undefined };
}

export const MAX_ORDERS = 5;

export function enqueueOrder(state: GameState, uid: number, recipe: RecipeId, times: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b) return fail('Gebäude nicht gefunden');
  if (!availableRecipes(state, b).includes(recipe)) return fail('Rezept nicht verfügbar');
  if (b.queue.length >= MAX_ORDERS) return fail('Warteschlange ist voll');
  if (!Number.isInteger(times) || times < 1) return fail('Ungültige Anzahl');
  rearrange(state, b, () => { b.queue.push({ recipe, remaining: times }); });
  return { ok: true, value: undefined };
}

export function removeOrder(state: GameState, uid: number, index: number): ActionResult {
  const b = findBuilding(state, uid);
  if (!b?.queue[index]) return fail('Auftrag nicht gefunden');
  rearrange(state, b, () => { b.queue.splice(index, 1); });
  return { ok: true, value: undefined };
}

