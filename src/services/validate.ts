/**
 * Prüft geladene Spielstände. Grobe Schäden werfen einen StorageError('corrupt'); kleinere werden
 * behoben und als deutsche Sätze gemeldet. Ein unversehrter Zustand bleibt Bit für Bit unverändert.
 * Fehlende Schlüssel (neue Waren, Regionen, Felder) werden stillschweigend aus createGame ergänzt.
 */
import { MAP, SAVE_VERSION } from '../game/data/balance';
import { BUILDING_MAP } from '../game/data/buildings';
import { EVENT_MAP } from '../game/data/events';
import { KINGDOM_MAP } from '../game/data/kingdoms';
import { QUEST_MAP } from '../game/data/quests';
import { RECIPE_MAP } from '../game/data/recipes';
import { REGION_MAP } from '../game/data/regions';
import { RESOURCE_MAP } from '../game/data/resources';
import { TALENT_MAP } from '../game/data/talents';
import { TECH_MAP } from '../game/data/techs';
import { EXPEDITION_MAP, TROOP_MAP } from '../game/data/troops';
import { derived, touch } from '../game/engine/derived';
import { workerSlots } from '../game/engine/staffing';
import { createGame } from '../game/engine/state';
import { refreshRecipes } from '../game/systems/buildings';
import { troopCount } from '../game/systems/military';
import { changePopulation } from '../game/systems/population';
import type { Building, BuildingStatus, Cost, GameState } from '../game/types';
import { StorageError } from './errors';

type Dict = Record<string, unknown>;
type Report = (text: string) => void;

const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const has = (map: object, key: unknown): key is string => typeof key === 'string' && Object.hasOwn(map, key);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const STATUSES: readonly BuildingStatus[] = ['constructing', 'upgrading', 'waitingBuilder', 'active', 'noInput', 'noWorkers', 'storageFull', 'paused', 'idle'];

const EMPTY_BUILDING: Building = {
  uid: 0, type: 'tent', level: 0, x: 0, y: 0, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0,
  buildSeq: 0, paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
};

/** Gleicht `value` an die Gestalt der Vorlage an; Unpassendes wird durch den Vorlagenwert ersetzt. */
function conform<T>(template: T, value: unknown, path: string, report: Report): T {
  if (value === undefined) return structuredClone(template);
  if (template === null) return value as T; // Wahlfreie Felder werden gesondert geprüft.
  const wrong = () => {
    report(`Unlesbarer Wert „${path}“ zurückgesetzt`);
    return structuredClone(template);
  };
  if (Array.isArray(template)) return Array.isArray(value) ? (value as T) : wrong();
  if (isDict(template)) {
    if (!isDict(value)) return wrong();
    const out: Dict = { ...value };
    for (const key of Object.keys(template)) out[key] = conform(template[key], value[key], path ? `${path}.${key}` : key, report);
    return out as T;
  }
  if (typeof template === 'number') return isNum(value) ? (value as T) : wrong();
  return typeof value === typeof template ? (value as T) : wrong();
}

/** Entfernt Schlüssel, die es im Spiel nicht (mehr) gibt. */
function prune(record: Dict, known: object, label: string, report: Report): void {
  for (const key of Object.keys(record)) {
    if (has(known, key)) continue;
    delete record[key];
    report(`${label}: unbekannter Eintrag „${key}“ entfernt`);
  }
}

/** Alle Zahlen eines Verzeichnisses auf [0, max] begrenzen, auf Wunsch ganzzahlig. */
function nonNegative(record: Dict, label: string, report: Report, whole = false, max = Number.MAX_VALUE): void {
  for (const [key, value] of Object.entries(record)) {
    const fixed = isNum(value) ? clamp(whole ? Math.floor(value) : value, 0, max) : 0;
    if (fixed === value) continue;
    record[key] = fixed;
    report(`${label}: ungültiger Wert für „${key}“ berichtigt`);
  }
}

function filterList<T>(list: T[], label: string, report: Report, valid: (item: T) => boolean): T[] {
  const kept = list.filter((item) => {
    try { return valid(item); } catch { return false; }
  });
  if (kept.length === list.length) return list;
  report(`${label}: ${list.length - kept.length} beschädigte Einträge entfernt`);
  return kept;
}

const isCost = (v: unknown): v is Cost => isDict(v) && Object.entries(v).every(([res, amount]) => has(RESOURCE_MAP, res) && isNum(amount) && amount >= 0);
const isSquad = (v: unknown): boolean => isDict(v) && Object.entries(v).every(([id, n]) => has(TROOP_MAP, id) && isNum(n) && n >= 0);
const isEffects = (v: unknown): boolean => Array.isArray(v) && v.every((e) => isDict(e) && isText(e.mod) && isNum(e.add));
const isNumbers = (v: unknown): boolean => Array.isArray(v) && v.every(isNum);

function checkBuilding(raw: unknown, index: number, taken: Set<number>, fresh: () => number, report: Report): Building | null {
  if (!isDict(raw) || !has(BUILDING_MAP, raw.type)) {
    report(`Unbekanntes Gebäude „${isDict(raw) ? String(raw.type) : index}“ entfernt`);
    return null;
  }
  const b = conform<Building>(EMPTY_BUILDING, raw, `Gebäude ${index + 1}`, report);
  const def = BUILDING_MAP[b.type];
  const fix = <K extends keyof Building>(key: K, value: Building[K]) => {
    if (b[key] === value) return;
    b[key] = value;
    report(`${def.name}: „${key}“ berichtigt`);
  };
  if (!Number.isInteger(b.uid) || b.uid <= 0 || taken.has(b.uid)) fix('uid', fresh());
  taken.add(b.uid);
  fix('level', clamp(Math.floor(b.level), 0, def.maxLevel));
  if (def.region) {
    fix('region', def.region);
  } else {
    fix('region', null);
    if (!Number.isInteger(b.x) || !Number.isInteger(b.y) || b.x < 0 || b.y < 0 || b.x >= MAP.size || b.y >= MAP.size) {
      report(`${def.name} lag außerhalb der Karte und wurde entfernt`);
      return null;
    }
  }
  if (![0, 1, 2, 3].includes(b.rot)) fix('rot', 0);
  if (![0, 1, 2].includes(b.priority)) fix('priority', 1);
  if (!STATUSES.includes(b.status)) fix('status', 'idle');
  fix('workers', clamp(Math.floor(b.workers), 0, workerSlots(def, b.level)));
  fix('progress', clamp(b.progress, 0, 1));
  // Ein unfertiges Gebäude ohne Restzeit käme nie zum Abschluss.
  fix('buildLeft', b.level === 0 ? Math.max(b.buildLeft, b.buildLeft > 0 ? 0 : 1) : Math.max(0, b.buildLeft));
  fix('buildTotal', Math.max(b.buildTotal, b.buildLeft));
  if (b.paid !== null && !isCost(b.paid)) fix('paid', null);
  if (b.batchPaid && !isCost(b.batchPaid)) fix('batchPaid', null);
  if (b.recipe !== null && !(has(RECIPE_MAP, b.recipe) && def.recipes?.includes(b.recipe))) fix('recipe', null);
  b.queue = filterList(b.queue, def.name, report, (o) => has(RECIPE_MAP, o.recipe) && !!def.recipes?.includes(o.recipe) && Number.isInteger(o.remaining) && (o.remaining > 0 || o.remaining === -1));
  return b;
}

export interface Validated { state: GameState; repairs: string[] }

const broken = (detail: string) => new StorageError('corrupt', `Der Spielstand ist beschädigt: ${detail}`);

/** Erwartet einen bereits migrierten Rohzustand; das Eingabeobjekt darf danach nicht weiterverwendet werden. */
export function validateState(input: unknown): Validated {
  const repairs: string[] = [];
  const report: Report = (text) => repairs.push(text);
  if (!isDict(input)) throw broken('kein lesbarer Inhalt');
  if (input.version !== SAVE_VERSION) throw broken('unpassende Version');
  if (!isDict(input.resources)) throw broken('Die Vorräte fehlen');
  if (!Array.isArray(input.buildings)) throw broken('Die Gebäude fehlen');
  if (!isDict(input.population)) throw broken('Die Angaben zum Volk fehlen');
  if (!isDict(input.map) || !isNum(input.map.seed)) throw broken('Die Landkarte fehlt');

  const template = createGame({
    kingdomName: '', rulerName: '', seed: input.map.seed, now: isNum(input.createdAt) ? input.createdAt : 0,
  });
  const state = conform(template, input, '', report);

  // ── Kopfdaten ──
  if (!state.kingdomName.trim()) state.kingdomName = template.kingdomName;
  if (!state.rulerName.trim()) state.rulerName = template.rulerName;
  const whole = (holder: object, key: string, min: number, max: number) => {
    const record = holder as Dict;
    const value = record[key] as number;
    const fixed = clamp(Math.floor(value), min, max);
    if (fixed === value) return;
    record[key] = fixed;
    report(`Ungültiger Wert „${key}“ berichtigt`);
  };
  whole(state, 'age', 0, 6);
  whole(state, 'level', 1, 100_000);
  whole(state, 'talentPoints', 0, 100_000);
  whole(state, 'gloryLevel', 0, 1_000_000);
  whole(state, 'time', 0, Number.MAX_SAFE_INTEGER);
  whole(state.economy, 'tax', 0, 4);
  whole(state.military, 'equipment', 0, 10);
  whole(state.population, 'total', 3, Number.MAX_SAFE_INTEGER);
  if (state.xp < 0) { state.xp = 0; report('Negative Erfahrung berichtigt'); }
  if (state.rng !== (state.rng | 0)) state.rng |= 0;

  // ── Verzeichnisse ──
  prune(state.resources, RESOURCE_MAP, 'Vorräte', report);
  nonNegative(state.resources, 'Vorräte', report);
  prune(state.seen, RESOURCE_MAP, 'Bekannte Waren', report);
  prune(state.regions, REGION_MAP, 'Regionen', report);
  prune(state.kingdoms, KINGDOM_MAP, 'Reiche', report);
  prune(state.wonders, template.wonders, 'Weltwunder', report);
  prune(state.military.troops, TROOP_MAP, 'Truppen', report);
  nonNegative(state.military.troops, 'Truppen', report, true);
  nonNegative(state.military.expeditionsDone, 'Feldzüge', report, true);
  nonNegative(state.population.training, 'Ausbildung', report, true);
  nonNegative(state.gather.tools, 'Werkzeuge', report, true);
  nonNegative(state.gather.rest, 'Angesammeltes', report, false, 1);
  nonNegative(state.talents, 'Talente', report, true);
  for (const [id, rank] of Object.entries(state.talents)) {
    if (has(TALENT_MAP, id)) continue;
    delete state.talents[id];
    state.talentPoints += rank;
    report('Ein entfallenes Talent wurde erstattet');
  }
  nonNegative(state.prestige.perks, 'Vermächtnisse', report, true);
  nonNegative(state.quests.achievements, 'Errungenschaften', report, true);
  for (const record of [state.counters, state.lifetime] as Dict[]) {
    for (const [key, value] of Object.entries(record)) if (!isNum(value)) { delete record[key]; report(`Zähler „${key}“ verworfen`); }
  }

  // ── Bevölkerung ──
  const pop = state.population;
  for (const [key, min, max] of [['happiness', 0, 100], ['foodSupply', 0, 1], ['waterSupply', 0, 1], ['growthProgress', -1, 1]] as const) {
    const fixed = clamp(pop[key], min, max);
    if (fixed !== pop[key]) { pop[key] = fixed; report(`Volk: „${key}“ berichtigt`); }
  }

  // ── Gebäude ──
  const taken = new Set<number>();
  let highest = state.nextId;
  for (const b of state.buildings as unknown[]) if (isDict(b) && isNum(b.uid)) highest = Math.max(highest, Math.floor(b.uid) + 1);
  const buildings = (state.buildings as unknown[]).map((b, i) => checkBuilding(b, i, taken, () => highest++, report)).filter((b): b is Building => b !== null);
  state.buildings = buildings;
  if (!buildings.some((b) => b.type === 'townhall' && b.level > 0)) throw broken('Das Rathaus fehlt');
  state.map.cleared = filterList(state.map.cleared, 'Gerodete Wälder', report, (i) => Number.isInteger(i) && i >= 0 && i < MAP.size * MAP.size);

  // ── Forschung, Effekte, Ereignisse, Aufgaben ──
  state.research.done = filterList(state.research.done, 'Forschung', report, (id) => has(TECH_MAP, id));
  state.research.queue = filterList(state.research.queue, 'Laufende Forschung', report, (q) => has(TECH_MAP, q.tech) && isNum(q.progress) && q.progress >= 0 && (q.paid === undefined || isCost(q.paid)));
  state.effects = filterList(state.effects, 'Wirkungen', report, (e) => isNum(e.id) && isText(e.name) && isNum(e.until) && isEffects(e.effects));
  state.events.pending = filterList(state.events.pending, 'Ereignisse', report, (e) => has(EVENT_MAP, e.event) && isNum(e.uid) && isNum(e.at));
  state.events.recent = filterList(state.events.recent, 'Vergangene Ereignisse', report, isText);
  const quest = (q: { id: string; start: number[]; targets: number[] }) => has(QUEST_MAP, q.id) && isNumbers(q.start) && isNumbers(q.targets);
  state.quests.active = filterList(state.quests.active, 'Aufgaben', report, quest);
  state.quests.daily = filterList(state.quests.daily, 'Tagesaufgaben', report, quest);
  state.quests.weekly = filterList(state.quests.weekly, 'Wochenaufgaben', report, quest);
  state.quests.done = filterList(state.quests.done, 'Erledigte Aufgaben', report, isText);

  // ── Handel ──
  const { trade } = state;
  prune(trade.market, RESOURCE_MAP, 'Markt', report);
  for (const [res, entry] of Object.entries(trade.market as Dict)) {
    if (isDict(entry) && isNum(entry.demand) && entry.demand > 0 && isNumbers(entry.history)) continue;
    delete (trade.market as Dict)[res];
    report(`Markt: Kurs für „${res}“ zurückgesetzt`);
  }
  const side = (s: { res: string; amount: number }) => has(RESOURCE_MAP, s.res) && isNum(s.amount) && s.amount >= 0;
  trade.offers = filterList(trade.offers, 'Händler', report, (o) => isNum(o.id) && side(o.give) && side(o.get) && isNum(o.expiresAt) && isText(o.merchant));
  trade.contracts = filterList(trade.contracts, 'Aufträge', report, (c) => isNum(c.id) && isText(c.client) && isCost(c.wants) && isNum(c.rewardGold) && isNum(c.rewardXp) && isNum(c.expiresAt) && (c.reward === undefined || isCost(c.reward)));
  trade.routes = filterList(trade.routes, 'Handelsrouten', report, (r) => isNum(r.id) && (has(REGION_MAP, r.partner) || has(KINGDOM_MAP, r.partner)) && (r.mode === 'sell' || r.mode === 'buy') && side(r) && isNum(r.left));

  // ── Regionen, Reiche, Militär ──
  for (const [id, region] of Object.entries(state.regions)) {
    if (!['unknown', 'exploring', 'discovered', 'claimed'].includes(region.status)) {
      region.status = id === 'green_valley' ? 'claimed' : 'unknown';
      report(`Region ${REGION_MAP[id as keyof typeof REGION_MAP].name} zurückgesetzt`);
    }
    whole(region, 'road', 0, 3);
    whole(region, 'outpost', 0, 5);
  }
  for (const [id, kingdom] of Object.entries(state.kingdoms)) {
    const { name } = KINGDOM_MAP[id as keyof typeof KINGDOM_MAP];
    const relation = clamp(kingdom.relation, -100, 100);
    if (relation !== kingdom.relation) { kingdom.relation = relation; report(`Beziehung zu ${name} berichtigt`); }
    const { mission, conflict } = kingdom;
    if (mission !== null && !(isDict(mission) && ['envoy', 'festival', 'mediation'].includes(mission.type) && isNum(mission.left))) { kingdom.mission = null; report(`Gesandtschaft nach ${name} zurückgerufen`); }
    if (conflict !== null && !(isDict(conflict) && isCost(conflict.demand) && isNum(conflict.deadline) && isNum(conflict.power))) { kingdom.conflict = null; report(`Konflikt mit ${name} beigelegt`); }
  }
  const { military } = state;
  military.training = filterList(military.training, 'Truppenausbildung', report, (t) => has(TROOP_MAP, t.troop) && Number.isInteger(t.count) && t.count > 0 && isNum(t.left));
  military.reports = filterList(military.reports, 'Schlachtberichte', report, (r) => isNum(r.id) && isText(r.title) && isText(r.text) && isSquad(r.losses) && isCost(r.gains) && isNum(r.ourPower) && isNum(r.enemyPower));
  const { expedition } = military;
  if (expedition !== null && !(isDict(expedition) && has(EXPEDITION_MAP, expedition.id) && isSquad(expedition.troops) && isNum(expedition.left) && isNum(expedition.total))) {
    military.expedition = null;
    report('Verschollener Feldzug aufgelöst');
  }
  for (const wonder of Object.values(state.wonders)) whole(wonder, 'stage', 0, 100);
  state.log = filterList(state.log, 'Chronik', report, (l) => isNum(l.id) && isNum(l.at) && isText(l.icon) && isText(l.text) && isText(l.tone));
  state.tutorialSeen = filterList(state.tutorialSeen, 'Hinweise', report, isText);
  state.economy.goldHistory = filterList(state.economy.goldHistory, 'Goldverlauf', report, isNum);
  const sums = (record: unknown): boolean => isDict(record) && Object.values(record).every((n) => isNum(n) && n >= 0);
  state.economy.goldBook = filterList(state.economy.goldBook, 'Kassenbuch', report, (p) => isNum(p.at) && sums(p.income) && sums(p.expense));
  state.prestige.chronicle = filterList(state.prestige.chronicle, 'Ahnentafel', report, (c) => isText(c.ruler) && isText(c.kingdom) && isNum(c.points));

  if (state.prestige.heritage !== null && !isText(state.prestige.heritage)) { state.prestige.heritage = null; report('Unlesbare Erbschaft entfernt'); }

  // ── Zusammenhänge ──
  if (state.nextId < highest || !Number.isInteger(state.nextId)) { state.nextId = Math.ceil(highest); report('Kennungszähler berichtigt'); }
  touch(state);
  refreshRecipes(state);
  // Ein Heer, das größer ist als das Volk, ist zulässig; nur Arbeiter dürfen nicht doppelt vergeben sein.
  const { assigned } = derived(state);
  if (assigned > 0 && assigned + troopCount(state) > pop.total) {
    changePopulation(state, 0);
    touch(state);
    report('Überzählige Arbeiter wurden entlassen');
  }
  return { state, repairs };
}
