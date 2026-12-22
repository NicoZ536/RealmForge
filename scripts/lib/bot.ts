/**
 * Spielerbot für Balancing-Messungen und Integrationstests.
 *
 * Er benutzt ausschließlich dieselben Aktionen wie die Oberfläche und denselben tick() wie das Spiel.
 * Vorgehen je Entscheidung: Belohnungen abholen → Ziele der Hauptquest und des nächsten Zeitalters in
 * konkrete Wünsche zerlegen (Bau, Ausbau, Forschung, Region, Heer …) → bezahlbare Wünsche ausführen →
 * Engpässe der Produktion ausbauen → Rezepte und Prioritäten nachziehen → handeln. Bleibt nichts zu tun,
 * wird von Hand gesammelt. Jede Verwaltungshandlung kostet Spielerzeit (`actionSeconds`).
 */
import { AGES } from '../../src/game/data/ages';
import { BUILD, MAP, POPULATION, TIME } from '../../src/game/data/balance';
import { EQUIPMENT, REGION } from '../../src/game/data/balance-world';
import { BUILDING_MAP, BUILDINGS } from '../../src/game/data/buildings';
import { GATHER_MAP, GATHERS } from '../../src/game/data/gathering';
import { KINGDOM_IDS, KINGDOM_MAP } from '../../src/game/data/kingdoms';
import { PERKS } from '../../src/game/data/prestige';
import { RECIPE_MAP, RECIPES } from '../../src/game/data/recipes';
import { REGION_IDS, REGION_MAP } from '../../src/game/data/regions';
import { RESOURCE_IDS, RESOURCE_MAP } from '../../src/game/data/resources';
import { TALENTS } from '../../src/game/data/talents';
import { TECH_MAP, TECHS } from '../../src/game/data/techs';
import { TROOP_IDS, TROOP_MAP } from '../../src/game/data/troops';
import { WONDER_IDS } from '../../src/game/data/wonders';
import { derived, mod } from '../../src/game/engine/derived';
import { getMetric, meets, requirementText } from '../../src/game/engine/metrics';
import { computeRates } from '../../src/game/engine/rates';
import { canAfford, capacity, costValue, entries, freeSpace } from '../../src/game/engine/resources';
import { offlineCapSeconds, tick } from '../../src/game/engine/simulate';
import { scaled, slotsOf, workerSlots } from '../../src/game/engine/staffing';
import { createGame } from '../../src/game/engine/state';
import { inTerritory, terrainAt } from '../../src/game/engine/world';
import * as B from '../../src/game/systems/buildings';
import * as D from '../../src/game/systems/diplomacy';
import { eventView, resolveEvent } from '../../src/game/systems/events';
import { critChance, critPower, gather, gatherPower, isRushing, toolCost, upgradeTool } from '../../src/game/systems/gathering';
import * as M from '../../src/game/systems/military';
import * as P from '../../src/game/systems/population';
import { buyPerk, foundDynasty, heritageChoices, perkBlocker, perkCost, prestigePreview } from '../../src/game/systems/prestige';
import { batchInputs, batchOutputs, cheer, globalSpeed } from '../../src/game/systems/production';
import { advanceAge, learnTalent, nextAge, talentBlocker } from '../../src/game/systems/progression';
import * as Q from '../../src/game/systems/quests';
import * as R from '../../src/game/systems/regions';
import { hasTech, queueLimit, startResearch, techCost, techDuration } from '../../src/game/systems/research';
import { goldFlow, setTax } from '../../src/game/systems/economy';
import * as T from '../../src/game/systems/trade';
import { activeWonder, buildGlory, gloryBlocker, startWonderStage, wonderBlocker, wonderStageCost } from '../../src/game/systems/wonders';
import type {
  ActionResult, Building, BuildingTypeId, Cost, GameState, GatherId, KingdomId, MetricKey, RecipeDef, RecipeId, RegionId, ResourceId, Rotation,
} from '../../src/game/types';

const HOUR = 3600, DAY = 86400;
const OUTPUT = BUILD.defaultOutputGrowth;

// ───────────────────────────── Spielerprofile ─────────────────────────────

export type ProfileId = 'aktiv' | 'gelegentlich' | 'passiv';

export interface Profile {
  id: ProfileId;
  /** Sitzungen des ersten Tages als [Beginn, Dauer] in Minuten seit Spielstart (= 10 Uhr). */
  firstDay: readonly (readonly [number, number])[];
  /** Sitzungen jedes weiteren Tages, gerechnet ab 7 Uhr. */
  laterDays: readonly (readonly [number, number])[];
  /** Berührungen je Sekunde beim Sammeln. */
  tapsPerSecond: number;
  /** Anteil der freien Sitzungszeit, in dem gesammelt wird, je Zeitalter. */
  tapShare: readonly number[];
  /** Dauer einer Verwaltungshandlung (Menü öffnen, lesen, tippen) in Sekunden. */
  actionSeconds: number;
}

export const PROFILES: Record<ProfileId, Profile> = {
  aktiv: {
    id: 'aktiv', firstDay: [[0, 75], [100, 35], [180, 20], [300, 20], [420, 25], [560, 45], [720, 25]],
    laterDays: [[0, 12], [150, 12], [300, 20], [450, 15], [600, 20], [760, 45], [900, 20]],
    tapsPerSecond: 3, tapShare: [0.6, 0.4, 0.25, 0.15, 0.1, 0.07, 0.05], actionSeconds: 5,
  },
  gelegentlich: {
    id: 'gelegentlich', firstDay: [[0, 30], [240, 10], [600, 20]], laterDays: [[30, 8], [330, 8], [780, 16]],
    tapsPerSecond: 2.5, tapShare: [0.55, 0.35, 0.2, 0.12, 0.08, 0.05, 0.03], actionSeconds: 6,
  },
  passiv: {
    id: 'passiv', firstDay: [[0, 15], [600, 6]], laterDays: [[60, 5], [780, 7]],
    tapsPerSecond: 1.5, tapShare: [0.45, 0.2, 0.05, 0, 0, 0, 0], actionSeconds: 7,
  },
};

/** Sitzungsplan als Liste von Zeitspannen (s) ab Spielstart; der zweite Tag beginnt 21 h nach dem Start um 7 Uhr. */
export function sessionsUntil(profile: Profile, seconds: number): [number, number][] {
  const out: [number, number][] = profile.firstDay.map(([at, len]) => [at * 60, len * 60]);
  for (let day = 1; ; day++) {
    const from = 21 * HOUR + (day - 1) * DAY;
    if (from >= seconds) break;
    for (const [at, len] of profile.laterDays) out.push([from + at * 60, len * 60]);
  }
  return out.filter(([at]) => at < seconds);
}

// ───────────────────────────── Messwerte ─────────────────────────────

export interface AgeMark {
  age: number;
  /** Gesamtzeit seit Spielbeginn (s), davon Sitzungszeit (s). */
  wall: number;
  play: number;
  level: number;
  pop: number;
  techs: number;
}
export interface Sample {
  wall: number; age: number; level: number; pop: number; popCap: number; happiness: number; gold: number; goldCap: number;
  goldNet: number; stockValue: number; prodValue: number; techs: number; buildings: number; regions: number; army: number; bottleneck: string;
}
export interface Idle { from: number; seconds: number; age: number; blocker: string }
export interface RunResult {
  profile: ProfileId;
  seed: number;
  state: GameState;
  ages: AgeMark[];
  quests: { id: string; wall: number; play: number }[];
  samples: Sample[];
  /** Zeitpunkte (Sitzungssekunden) aller Verwaltungshandlungen. */
  actions: { play: number; wall: number; what: string }[];
  /** Längste Phasen einer Sitzung ohne sinnvolle Handlung je Zeitalter. */
  idles: Idle[];
  /** Sekunden je Zeitalter, in denen eine Ware oder Bedingung das nächste Ziel aufhielt. */
  bottlenecks: Record<string, number>[];
  wall: number;
  play: number;
  problems: string[];
  /** Offene Wünsche, Wartegründe und Fehlmengen am Ende des Laufs. */
  open: { wishes: { key: string; cost: Cost }[]; waits: string[]; deficit: Cost };
}

/** Lesbare Bezeichnung eines Ziels; Zähler ohne eigene Beschriftung bekommen hier eine. */
function goalText(metric: string, min: number): string {
  const n = Math.ceil(min).toLocaleString('de-DE'), key = metric.replace('counter.', '');
  if (key.startsWith('gathered.')) return `${n} ${RESOURCE_MAP[GATHER_MAP[key.slice(9) as GatherId].resource].name} von Hand sammeln`;
  const own: Record<string, string> = {
    rushes: 'Arbeitseifer auslösen', gifts: 'Geschenke überreichen', upgrades: 'Gebäude verbessern', toolUpgrades: 'Werkzeug verbessern',
    routesRun: 'Handelsroute abschließen', contracts: 'Auftrag erfüllen', merchantDeals: 'Angebot eines Händlers annehmen', victories: 'Schlacht gewinnen', expeditions: 'Feldzug abschließen',
  };
  return own[key] ?? requirementText({ metric, min });
}

export interface Strategy {
  /** Ab dem Dorfzeitalter nicht mehr von Hand sammeln (die ersten Schritte verlangen es). */
  noTaps?: boolean;
  /** Fast die ganze Sitzung über sammeln. */
  heavyTaps?: boolean;
  /** Keine Feldzüge. */
  noExpeditions?: boolean;
}

export interface BotOptions {
  profile?: ProfileId;
  seed?: number;
  /** Gesamtzeit (s), nach der abgebrochen wird. */
  until: number;
  /** Bricht ab, sobald dieses Zeitalter erreicht ist. */
  stopAge?: number;
  /** Vorhandener Zustand (z. B. zweite Dynastie); sonst neues Spiel. */
  state?: GameState;
  sampleEvery?: number;
  /** Schrittweite (s) während Abwesenheiten. 1 = exakt wie im Spiel, größer = schnellere Langläufe. */
  offlineStep?: number;
  /** Strategien zum Vergleich; Standard: ausgewogen. */
  strategy?: Strategy;
  /** Wird nach jedem Zeitalterwechsel und zu jeder Messung aufgerufen (z. B. für Momentaufnahmen). */
  onSample?: (state: GameState, wall: number) => void;
  log?: (line: string) => void;
}

// ───────────────────────────── Bot ─────────────────────────────

interface Wish { key: string; cost: Cost; run: (s: GameState) => ActionResult<unknown>; }
interface Outcome { what: string }

const sum = (c: Cost, add: Cost, f = 1): void => { for (const [r, n] of entries(add)) c[r] = (c[r] ?? 0) + n * f; };
const GATHER_OF = Object.fromEntries(GATHERS.map((g) => [g.resource, g.id])) as Partial<Record<ResourceId, GatherId>>;
const producers = new Map<ResourceId, RecipeDef[]>();
for (const r of RECIPES) for (const res of Object.keys(r.outputs) as ResourceId[]) producers.set(res, [...(producers.get(res) ?? []), r]);

class Bot {
  readonly s: GameState;
  readonly p: Profile;
  readonly o: BotOptions;
  wall = 0;
  play = 0;
  wishes: Wish[] = [];
  want: Cost = {};
  waits: string[] = [];
  deficit: Cost = {};
  supply: Cost = {};
  gatherFocus: GatherId = 'wood';
  bottleneck = '';
  tapDebt = 0;
  lastArrange = -999;
  lastTrade = -999;
  private keys = new Set<string>();
  private spotFail = new Map<string, number>();

  constructor(state: GameState, profile: Profile, options: BotOptions) {
    this.s = state;
    this.p = profile;
    this.o = options;
  }

  /** Anteil der freien Zeit, in dem gesammelt wird. */
  private get tapShare(): number {
    const { noTaps, heavyTaps } = this.o.strategy ?? {};
    return noTaps && this.s.age >= 1 ? 0 : heavyTaps ? 0.9 : (this.p.tapShare[this.s.age] ?? 0);
  }

  // ── Ziele zerlegen ──

  private wish(key: string, cost: Cost, run: Wish['run']): void {
    if (this.keys.has(key)) return;
    this.keys.add(key);
    this.makeRoom(cost);
    this.wishes.push({ key, cost, run });
    sum(this.want, cost);
    for (const [res] of entries(cost)) this.ensureProducer(res);
  }

  private wait(text: string): void { if (!this.waits.includes(text)) this.waits.push(text); }
  /** Zufluss je Minute; bei vollem Lager zählt, was die Betriebe liefern könnten. */
  private flow(res: ResourceId): number {
    const rates = computeRates(this.s);
    if (res === 'gold') return Math.max(0.01, rates.gold.net);
    return Math.max(0.01, this.s.resources[res] >= capacity(this.s, res) * 0.97 ? this.potential(res) - rates[res].consumed : rates[res].net);
  }
  private once(key: string): boolean { if (this.keys.has(key)) return false; this.keys.add(key); return true; }

  /** Lagerbauten, falls ein Preis nicht ins Lager passt. */
  private makeRoom(cost: Cost): void {
    const s = this.s;
    for (const [res, amount] of entries(cost)) {
      if (amount <= capacity(s, res) || !this.once(`room:${res === 'gold' ? 'gold' : 'goods'}`)) continue;
      if (res === 'gold') {
        for (const t of ['treasury', 'bank', 'townhall'] as BuildingTypeId[]) {
          if (B.countType(s, t) === 0) { if (s.age >= BUILDING_MAP[t].age) { this.build(t); break; } continue; }
          if (this.canRise(t)) { this.upgrade(t); break; }
        }
      } else {
        const list = s.buildings.filter((b) => b.type === 'warehouse');
        const low = list.filter((b) => b.level > 0 && b.level < B.maxLevelOf(s, 'warehouse')).sort((a, b) => a.level - b.level)[0];
        const category = RESOURCE_MAP[res].category;
        if (category === 'rare' && s.age >= 4) {
          if (B.countType(s, 'treasury') === 0) this.build('treasury');
          else if (this.canRise('treasury')) this.upgrade('treasury');
        }
        if (list.length < B.maxCountOf(s, 'warehouse')) this.build('warehouse', list.length + 1);
        else if (low) this.upgradeUid(low);
        else if (category === 'basic' && this.canRise('townhall')) this.upgrade('townhall');
        else this.wait(`Lager zu klein: ${RESOURCE_MAP[res].name}`);
      }
    }
  }

  private canRise(type: BuildingTypeId): boolean {
    return this.s.buildings.some((b) => b.type === type && b.level > 0 && b.level < B.maxLevelOf(this.s, type));
  }

  recipeReady(r: RecipeDef): boolean {
    const s = this.s;
    return s.age >= r.age && s.age >= BUILDING_MAP[r.building].age && (r.requires ?? []).every((q) => meets(s, q));
  }

  /** Gibt es irgendeine Quelle für diese Ware (Betrieb, Hand oder Markt)? */
  private available(res: ResourceId): boolean {
    const g = GATHER_OF[res];
    return res === 'gold' || (!!g && this.s.age >= GATHER_MAP[g].age) || (producers.get(res) ?? []).some((r) => this.recipeReady(r)) || T.canBuyGood(this.s, res);
  }

  /** Sorgt dafür, dass jede benötigte Ware irgendwo entsteht. */
  private ensureProducer(res: ResourceId): void {
    const s = this.s;
    if (res === 'gold' || res === 'water' || !this.once(`make:${res}`)) return;
    const list = producers.get(res) ?? [];
    const ready = list.filter((r) => this.recipeReady(r));
    const have = ready.find((r) => B.countType(s, r.building) > 0);
    const chosen = have ?? ready.find((r) => !BUILDING_MAP[r.building].region) ?? ready.find((r) => {
      const region = BUILDING_MAP[r.building].region;
      return region && s.regions[region].status === 'claimed';
    });
    if (!chosen) {
      if (GATHER_OF[res] && s.age >= GATHER_MAP[GATHER_OF[res]!].age) return;
      const later = list.find((r) => s.age >= r.age && s.age >= BUILDING_MAP[r.building].age);
      if (!later) return this.wait(`Keine Quelle für ${RESOURCE_MAP[res].name}`);
      for (const q of later.requires ?? []) if (!meets(s, q)) this.require(q.metric, q.min);
      const region = BUILDING_MAP[later.building].region;
      if (region) this.region(region);
      return;
    }
    if (!have) {
      if (GATHER_OF[res] && s.age === 0) return;
      this.build(chosen.building);
    }
    for (const input of Object.keys(chosen.inputs) as ResourceId[]) this.ensureProducer(input);
  }

  build(type: BuildingTypeId, count = 1): void {
    const s = this.s, def = BUILDING_MAP[type];
    const have = B.countType(s, type);
    if (have >= count) return;
    if (s.age < def.age) return this.wait(`Zeitalter für ${def.name}`);
    for (const q of def.requires ?? []) if (!meets(s, q)) { this.require(q.metric, q.min); return; }
    if (have >= B.maxCountOf(s, type)) return;
    if (def.region) {
      if (s.regions[def.region].status !== 'claimed') return this.region(def.region);
      return this.wish(`build:${type}`, B.buildingCost(s, type, 1), (g) => B.placeRegional(g, type));
    }
    if ((this.spotFail.get(type) ?? -1e9) > s.time - 900) return this.wait('Bauland');
    this.wish(`build:${type}`, B.buildingCost(s, type, 1), () => this.place(type));
  }

  private upgradeUid(b: Building): void {
    const s = this.s;
    if (b.buildLeft > 0) return this.wait(`Bauzeit: ${BUILDING_MAP[b.type].name}`);
    if (b.level >= B.maxLevelOf(s, b.type)) return;
    this.wish(`up:${b.uid}`, B.buildingCost(s, b.type, b.level + 1), (g) => B.upgradeBuilding(g, b.uid));
  }

  upgrade(type: BuildingTypeId): void {
    const best = this.s.buildings.filter((b) => b.type === type).sort((a, b) => b.level - a.level)[0];
    if (!best) return this.build(type);
    this.upgradeUid(best);
  }

  research(id: string): void {
    const s = this.s, def = TECH_MAP[id];
    if (!def || hasTech(s, id)) return;
    if (s.research.queue.some((q) => q.tech === id)) return this.wait(`Forschungszeit: ${def.name}`);
    if (s.age < def.age) return this.wait(`Zeitalter für ${def.name}`);
    if (B.countType(s, 'library') === 0) return this.build('library');
    const open = def.prereqs.filter((p) => !hasTech(s, p) && !s.research.queue.some((q) => q.tech === p));
    if (open.length > 0) { for (const p of open) this.research(p); return; }
    if (s.research.queue.length >= queueLimit(s)) return this.wait('Forschungsreihe voll');
    this.wish(`tech:${id}`, techCost(s, id), (g) => startResearch(g, id));
  }

  /** Weitere Technologien nach Preis und Dauer. */
  private anyTech(n: number): void {
    const s = this.s;
    const open = TECHS.filter((t) => t.age <= s.age && !hasTech(s, t.id) && !s.research.queue.some((q) => q.tech === t.id)
      && t.prereqs.every((p) => hasTech(s, p) || s.research.queue.some((q) => q.tech === p)));
    const useful = (id: string): number => (/stewardship|toolmaking|master_builders|saw_blades|kiln|writing|shaft|blast|market_law|storekeeping|monastery/.test(id) ? 0.6 : 1);
    const score = (id: string): number => (costValue(techCost(s, id)) + techDuration(s, id) * 2) * useful(id);
    open.sort((a, b) => score(a.id) - score(b.id));
    for (const t of open.slice(0, n)) this.research(t.id);
  }

  region(id: RegionId): void {
    const s = this.s, def = REGION_MAP[id], st = s.regions[id].status;
    if (st === 'claimed') return;
    if (s.age < def.age) return this.wait(`Zeitalter für ${def.name}`);
    if (st === 'exploring') return this.wait(`Erkundung: ${def.name}`);
    if (st === 'discovered') {
      if (M.armyPower(s) < def.claim.minPower) this.army(def.claim.minPower);
      this.wish(`claim:${id}`, def.claim.cost, (g) => R.claimRegion(g, id));
      return;
    }
    for (const q of def.requires) if (!meets(s, q)) { this.require(q.metric, q.min); return; }
    if (!def.links.some((l) => s.regions[l].status === 'claimed')) return this.region(def.links[0]!);
    if (R.currentExploration(s)) return this.wait('Kundschafter unterwegs');
    this.wish(`explore:${id}`, def.explore.cost, (g) => R.exploreRegion(g, id));
  }

  private army(power: number): void {
    const s = this.s;
    if (M.armyPower(s) >= power || !this.once('army')) return;
    if (B.countType(s, 'barracks') === 0) return this.build('barracks');
    if (!s.buildings.some((b) => b.type === 'barracks' && b.level > 0)) return this.wait('Bauzeit: Kaserne');
    this.research(s.age >= 5 ? 'battle_magic' : s.age >= 4 ? 'chivalry' : 'formation_training');
    if (s.age >= 2 && s.age < 4) this.research('archery');
    const best = TROOP_IDS.filter((t) => M.troopLock(s, t) === null).sort((a, b) => unitPower(b) - unitPower(a))[0];
    if (!best) return;
    const room = M.troopCapacity(s) - M.troopCount(s);
    const stat = M.troopStats(s, best);
    const missing = Math.ceil((power - M.armyPower(s)) / (stat.attack + stat.defense));
    const inTraining = s.military.training.reduce((n, t) => n + t.count, 0);
    if (inTraining >= missing) return this.wait('Ausbildung der Truppen');
    if (room <= 0) {
      const weakest = TROOP_IDS.find((t) => s.military.troops[t] > 0);
      if (weakest && weakest !== best && unitPower(weakest) * 2 <= unitPower(best)) {
        this.wish('dismiss', {}, (g) => M.dismiss(g, weakest, Math.min(5, g.military.troops[weakest])));
      } else if (B.countType(s, 'barracks') < B.maxCountOf(s, 'barracks')) this.build('barracks', B.countType(s, 'barracks') + 1);
      else if (this.canRise('barracks')) this.upgrade('barracks');
      else this.wait('Truppenplätze');
      if (M.equipmentBlocker(s) !== 'Bessere Ausrüstung gibt es im nächsten Zeitalter') this.equipment();
      return;
    }
    const n = Math.max(1, Math.min(room, missing, 5));
    this.wish(`recruit:${best}`, M.recruitCost(best, n), (g) => {
      // Fehlende Rekruten kommen aus den größten Betrieben.
      for (const b of [...g.buildings].filter((x) => x.workers > 0 && x.recipe).sort((x, y) => y.workers - x.workers)) {
        if (P.freeCitizens(g) >= n) break;
        P.setWorkers(g, b.uid, Math.max(0, b.workers - (n - P.freeCitizens(g))));
      }
      return M.recruit(g, best, n);
    });
  }

  private equipment(): void {
    const s = this.s;
    if (s.military.equipment >= (EQUIPMENT.capByAge[s.age] ?? 0) || !s.buildings.some((b) => b.type === 'barracks' && b.level > 0)) return;
    const cost = M.equipmentCost(s);
    if (entries(cost).some(([r, n]) => s.resources[r] < n && !this.available(r))) return;
    this.wish('equipment', cost, (g) => M.upgradeEquipment(g));
  }

  private housing(): void {
    const s = this.s;
    if (!this.once('housing')) return;
    const options: { value: number; run: () => void }[] = [];
    const bonus = 1 + mod(s, 'pop.cap');
    for (const def of BUILDINGS) {
      if (def.category !== 'housing' || def.age > s.age) continue;
      const first = scaled(def.housing, 1);
      if (def.age >= s.age - 1 || s.age < 2) {
        const cost = B.buildingCost(s, def.id, 1), value = costValue(cost);
        if ((this.spotFail.get(def.id) ?? -1e9) < s.time - 1800) {
          // Bauland ist knapp: kleine Hütten sind im späteren Spiel teuer erkauft.
          const land = def.size[0] * def.size[1] * 12 * 3 ** s.age;
          options.push({ value: (value + land) / (first * bonus), run: () => this.build(def.id, B.countType(s, def.id) + 1) });
        } else {
          // Kein Platz mehr: Neubau an Stelle eines alten Hauses gleicher Größe.
          const old = s.buildings.filter((b) => BUILDING_MAP[b.type].category === 'housing' && b.level > 0 && BUILDING_MAP[b.type].age < def.age && BUILDING_MAP[b.type].size[0] >= def.size[0])
            .sort((x, y) => scaled(BUILDING_MAP[x.type].housing, x.level) - scaled(BUILDING_MAP[y.type].housing, y.level))[0];
          const top = scaled(def.housing, Math.min(def.maxLevel, B.maxLevelOf(s, def.id)));
          const now = old ? scaled(BUILDING_MAP[old.type].housing, old.level) : 0;
          if (old && top > now * 1.3) {
            options.push({ value: value / Math.max(1, (top * 0.4 - now * 0.4) * bonus), run: () => this.wish(`replace:${def.id}`, cost, (g) => {
              const { x, y, rot } = old;
              B.demolish(g, old.uid);
              return B.placeBuilding(g, def.id, x, y, rot);
            }) });
          }
        }
      }
      const low = s.buildings.filter((b) => b.type === def.id && b.level > 0 && b.buildLeft <= 0 && b.level < B.maxLevelOf(s, def.id)).sort((x, y) => x.level - y.level)[0];
      if (low) {
        const cost = B.buildingCost(s, def.id, low.level + 1);
        options.push({ value: costValue(cost) / ((scaled(def.housing, low.level + 1) - scaled(def.housing, low.level)) * bonus), run: () => this.upgradeUid(low) });
      }
    }
    options.sort((x, y) => x.value - y.value);
    if (options[0]) options[0].run();
    else this.wait('Bauland');
  }

  private happier(): void {
    const s = this.s;
    if (!this.once('happier')) return;
    const parts = new Map(P.happinessBreakdown(s).map((p) => [p.id as string, p.value]));
    const low = (id: string, max: number): boolean => (parts.get(id) ?? 99) < max;
    const raise = (types: BuildingTypeId[]): void => {
      for (const t of types) {
        if (s.age < BUILDING_MAP[t].age || (BUILDING_MAP[t].requires ?? []).some((q) => !meets(s, q))) continue;
        if (B.countType(s, t) < Math.min(2, B.maxCountOf(s, t))) return this.build(t, B.countType(s, t) + 1);
        const b = s.buildings.filter((x) => x.type === t && x.level > 0 && x.buildLeft <= 0 && x.level < B.maxLevelOf(s, t)).sort((a, c) => a.level - c.level)[0];
        if (b) return this.upgradeUid(b);
        if (B.countType(s, t) < B.maxCountOf(s, t)) return this.build(t, B.countType(s, t) + 1);
      }
    };
    if (low('housing', 1)) this.housing();
    if (low('religion', 4)) raise(['cathedral', 'chapel']);
    if (low('entertainment', 4)) raise(['tavern', 'market']);
    if (low('security', 4)) raise(['watchtower', 'barracks']);
    if (low('health', 3)) raise(['healer']);
    if (s.age >= 2 && low('food', 7)) { this.ensureProducer('bread'); this.ensureProducer('meat'); }
    if (s.festivalReadyAt <= s.time && s.age >= 1 && !s.effects.some((e) => e.name === 'Volksfest')) {
      this.wish('festival', P.festivalCost(s), (g) => P.holdFestival(g));
    }
  }

  /** Zerlegt eine Kennzahl in Wünsche. */
  require(metric: MetricKey, min: number): void {
    const s = this.s;
    if (getMetric(s, metric) >= min) return;
    const [head, second, third] = metric.split('.') as [string, string | undefined, string | undefined];
    const label = goalText(metric, min);
    if (metric === 'pop') {
      this.wait(label);
      if (derived(s).popCap < min * 1.02) this.housing();
      else if (s.population.happiness < POPULATION.minHappinessForGrowth) this.happier();
      return;
    }
    if (metric === 'happiness') { this.wait(label); this.happier(); return; }
    if (metric === 'building.total') {
      const order: BuildingTypeId[] = ['lumberjack', 'farm', 'well', 'quarry', 'claypit', 'hut', 'hunter', 'warehouse', 'fisher'];
      const next = order.find((t) => B.countType(s, t) === 0) ?? 'hut';
      this.build(next, B.countType(s, next) + 1);
      return;
    }
    if (head === 'building' && third) {
      const type = third as BuildingTypeId;
      if (second === 'count') {
        const pending = s.buildings.find((b) => b.type === type && b.level === 0);
        if (pending) this.wait(`Bauzeit: ${BUILDING_MAP[type].name}`);
        this.build(type, min);
      } else this.upgrade(type);
      return;
    }
    if (metric === 'tech.total') { this.wait(label); this.anyTech(2); return; }
    if (head === 'tech' && second) return this.research(second);
    if (metric === 'region.claimed' || metric === 'counter.explored') {
      const open = REGION_IDS.filter((id) => s.regions[id].status !== 'claimed' && REGION_MAP[id].age <= s.age)
        .sort((a, b) => Number(s.regions[b].status === 'discovered') - Number(s.regions[a].status === 'discovered') || costValue(REGION_MAP[a].claim.cost) - costValue(REGION_MAP[b].claim.cost));
      const exploring = open.find((id) => s.regions[id].status === 'exploring');
      if (exploring) return this.region(exploring);
      if (open[0]) this.region(open[0]);
      return;
    }
    if (head === 'region' && second === 'outpost' && third) {
      const id = third as RegionId;
      if (s.regions[id].status !== 'claimed') return this.region(id);
      this.wish(`outpost:${id}`, R.outpostUpgradeCost(s, id), (g) => R.upgradeOutpost(g, id));
      return;
    }
    if (head === 'region' && second === 'challenge' && third) return this.challenge(third as RegionId);
    if (head === 'region' && second) return this.region(second as RegionId);
    if (metric === 'army.power') { this.wait(label); this.equipment(); return this.army(min); }
    if (metric === 'army.size') { this.wait(label); return this.army(M.armyPower(s) + (min - M.troopCount(s)) * 8); }
    if (metric === 'wonder.stages') return this.wonder();
    if (metric === 'kingdom.treaties' || metric === 'kingdom.alliances') { this.wait(label); return this.diplomacy(metric === 'kingdom.alliances'); }
    if (metric === 'counter.festivals') {
      if (s.festivalReadyAt <= s.time) this.wish('festival', P.festivalCost(s), (g) => P.holdFestival(g));
      return;
    }
    if (metric === 'counter.toolUpgrades') {
      const cheapest = GATHERS.filter((g) => g.age <= s.age).sort((a, b) => costValue(toolCost(s, a.id)) - costValue(toolCost(s, b.id)))[0];
      if (cheapest) this.wish('tool', toolCost(s, cheapest.id), (g) => upgradeTool(g, cheapest.id));
      return;
    }
    if (metric === 'counter.rushes') { if (s.age < 1) this.wait(label); return; }
    if (metric === 'counter.trained') {
      this.wish('train', P.trainingCost(s, 'craftsman'), (g) => P.trainProfession(g, 'craftsman'));
      return;
    }
    if (metric === 'counter.traded.gold') { this.wait(label); if (T.hasMarket(s)) return; return this.build('market'); }
    if (metric === 'counter.routesRun') { if (T.tradehouseLevel(s) === 0) this.build('tradehouse'); this.wait(label); return; }
    if (head === 'counter' && second === 'gathered') { this.wait(label); return; }
    if (head === 'counter' && second === 'produced' && third) {
      const res = third as ResourceId;
      this.wait(label);
      this.want[res] = Math.max(this.want[res] ?? 0, s.resources[res] + (min - getMetric(s, metric)));
      this.ensureProducer(res);
      return;
    }
    this.wait(label);
  }

  private challenge(id: RegionId): void {
    const s = this.s, { challenge } = REGION_MAP[id];
    for (const q of challenge.requirements) if (!meets(s, q)) { this.require(q.metric, q.min); return; }
    if (challenge.minPower && M.armyPower(s) < challenge.minPower) return this.army(challenge.minPower);
    this.wish(`challenge:${id}`, challenge.cost, (g) => R.completeChallenge(g, id));
  }

  private wonder(): void {
    const s = this.s;
    if (B.countType(s, 'wonder') === 0) return this.build('wonder');
    if (!s.buildings.some((b) => b.type === 'wonder' && b.level > 0)) return this.wait('Bauzeit: Weltwunder');
    if (activeWonder(s)) return this.wait('Bauzeit: Wunderetappe');
    const best = WONDER_IDS.filter((id) => { const b = wonderBlocker(s, id); return b === null || b.startsWith('Es fehlt') || b.includes(' fasst nur '); })
      .sort((a, b) => costValue(wonderStageCost(s, a) ?? {}) - costValue(wonderStageCost(s, b) ?? {}))[0];
    if (best) this.wish(`wonder:${best}`, wonderStageCost(s, best) ?? {}, (g) => startWonderStage(g, best));
  }

  private diplomacy(alliance: boolean): void {
    const s = this.s;
    if (!D.hasEmbassy(s)) return this.build('embassy');
    const known = KINGDOM_IDS.filter((id) => s.kingdoms[id].discovered).sort((a, b) => s.kingdoms[b].relation - s.kingdoms[a].relation);
    const target = known.find((id) => (alliance ? !s.kingdoms[id].alliance : !s.kingdoms[id].treaty));
    if (!target) { this.upgrade('embassy'); return; }
    this.court(target);
  }

  private court(id: KingdomId): void {
    const s = this.s, k = s.kingdoms[id];
    if (!k.treaty && k.relation >= 30) return this.wish(`treaty:${id}`, D.treatyCost(s, id), (g) => D.signTreaty(g, id));
    if (k.treaty && !k.alliance && k.relation >= 70) return this.wish(`alliance:${id}`, D.allianceCost(s, id), (g) => D.formAlliance(g, id));
    if (k.relation >= 95) return;
    if (k.giftReadyAt <= s.time) {
      const goods = [...KINGDOM_MAP[id].likes, 'gold' as ResourceId].find((r) => s.resources[r] >= (D.giftSizes(s, r)[1] ?? 1e12) && (r === 'gold' || s.resources[r] > capacity(s, r) * 0.3)) ?? 'gold';
      const amount = D.giftSizes(s, goods)[1] ?? 0;
      this.wish(`gift:${id}`, { [goods]: amount }, (g) => D.sendGift(g, id, goods, amount));
    } else if (!k.mission && D.activeMissions(s) < D.missionSlots(s)) this.wish(`envoy:${id}`, D.missionCost(s, 'envoy'), (g) => D.startMission(g, id, 'envoy'));
  }

  /** Stellt die Wunschliste neu auf. */
  plan(): void {
    const s = this.s;
    this.wishes = []; this.want = {}; this.waits = []; this.keys.clear();
    const main = Q.mainQuest(s);
    if (main && main.def.id !== 'm_dynasty') {
      main.progress.objectives.forEach((ob, i) => {
        const def = main.def.objectives[i]!;
        if (!ob.done && def.metric !== 'age') this.require(def.metric, def.delta ? (main.active.start[i] ?? 0) + ob.target : ob.target);
      });
    }
    // Grundversorgung kommt vor allem anderen Ausbau.
    this.survival();
    const next = nextAge(s);
    if (next) {
      for (const r of next.requirements) this.require(r.metric, r.min);
      this.want = { ...this.want };
      sum(this.want, next.cost);
      this.makeRoom(next.cost);
      for (const [res] of entries(next.cost)) this.ensureProducer(res);
    }
    const d = derived(s);
    if (s.population.total >= d.popCap * 0.9 && d.slots > s.population.total * 0.85) this.housing();
    if (s.age >= 1 && P.happinessTarget(s) < 62) this.happier();
    if (B.countType(s, 'library') > 0 && s.research.queue.length < queueLimit(s)) this.anyTech(1);
    if (s.age >= 2 && s.age < 6) for (const id of REGION_IDS) if (s.regions[id].status === 'discovered') this.region(id);
    for (const a of Q.activeQuests(s)) {
      if (a.def.category !== 'side' || a.progress.done || this.wishes.length > 14) continue;
      a.progress.objectives.forEach((ob, i) => {
        const def = a.def.objectives[i]!;
        if (!ob.done && !['happiness', 'counter.victories', 'counter.expeditions'].includes(def.metric)) this.require(def.metric, def.delta ? (a.active.start[i] ?? 0) + ob.target : ob.target);
      });
    }
    if (s.age >= 3) {
      for (const id of KINGDOM_IDS) if (s.kingdoms[id].discovered && !s.kingdoms[id].alliance) this.court(id);
      for (const def of BUILDINGS) if (['economy', 'administration', 'special', 'regional'].includes(def.category) && def.id !== 'wonder' && def.age <= s.age && B.countType(s, def.id) === 0 && this.wishes.length < 20) this.build(def.id);
      for (const id of REGION_IDS) if (id !== 'green_valley' && s.regions[id].status === 'claimed') {
        if (s.regions[id].outpost < REGION.maxOutpost) this.wish(`outpost:${id}`, R.outpostUpgradeCost(s, id), (g) => R.upgradeOutpost(g, id));
        if (s.regions[id].road < REGION.maxRoad) this.wish(`road:${id}`, R.roadUpgradeCost(s, id), (g) => R.upgradeRoad(g, id));
        if (!s.regions[id].challengeDone && REGION_MAP[id].challenge.requirements.every((q) => meets(s, q))) this.challenge(id);
      }
    }
    if (s.age >= 2) this.equipment();
    if (s.age === 6) { if (gloryBlocker(s) === null) this.wish('glory', {}, (g) => buildGlory(g)); this.wonder(); }
  }

  private survival(): void {
    const s = this.s, rates = computeRates(s), pop = s.population.total;
    for (const [res, need, types] of [
      ['food', pop * POPULATION.foodPerMin, ['farm', 'hunter', 'fisher', 'r_grand_farm', 'r_harbor']],
      ['water', pop * POPULATION.waterPerMin, ['well']],
    ] as [ResourceId, number, BuildingTypeId[]][]) {
      const minutes = rates[res].net < 0 ? s.resources[res] / -rates[res].net : 999;
      const target = this.potential(res);
      if (target > Math.max(rates[res].consumed, need) * 1.12 && !(minutes < 4 && target < need * 1.3)) continue;
      const own = s.buildings.filter((b) => types.includes(b.type));
      if (own.some((b) => b.buildLeft > 0)) { continue; }
      const up = own.filter((b) => b.level > 0 && b.level < B.maxLevelOf(s, b.type)).map((b) => ({ b, cost: costValue(B.buildingCost(s, b.type, b.level + 1)) / (OUTPUT ** b.level - OUTPUT ** (b.level - 1)) })).sort((a, b) => a.cost - b.cost)[0];
      const neu = (['farm', 'well'] as BuildingTypeId[]).find((t) => types.includes(t))!;
      const newCost = costValue(B.buildingCost(s, neu, 1));
      if (up && (up.cost < newCost || (this.spotFail.get(neu) ?? -1e9) > s.time - 3600)) this.upgradeUid(up.b);
      else this.build(neu, B.countType(s, neu) + 1);
    }
  }

  /** Menge je Minute, die bei voller Besetzung mit den gewählten Rezepten entstünde. */
  potential(res: ResourceId): number {
    let total = 0;
    for (const b of this.s.buildings) if (b.level > 0 && b.recipe) total += this.output(b, b.recipe)[res] ?? 0;
    return total;
  }

  private output(b: Building, recipe: RecipeId): Cost {
    const s = this.s, r = RECIPE_MAP[recipe];
    if (!r) return {};
    const staff = slotsOf(b) > 0 ? Math.min(1, b.workers / slotsOf(b)) : 1;
    const speed = staff > 0 ? (derived(s).speed.get(b.uid) ?? 0) / staff : 1.1;
    const out = batchOutputs(s, b, r), f = (60 / r.duration) * speed * globalSpeed(s);
    for (const k of Object.keys(out) as ResourceId[]) out[k] = out[k]! * f;
    return out;
  }

  // ── Bedarf und Produktion ──

  /** Fehlmengen aller Wünsche samt Vorprodukten. */
  private computeDeficit(): void {
    const s = this.s;
    const ledger: Cost = {};
    for (const id of RESOURCE_IDS) ledger[id] = s.resources[id];
    // Eiserne Reserve an Lebensmitteln.
    ledger.food = Math.max(0, ledger.food! - s.population.total * POPULATION.foodPerMin * 5);
    ledger.water = Math.max(0, ledger.water! - s.population.total * POPULATION.waterPerMin * 5);
    const def: Cost = {};
    const need = (res: ResourceId, amount: number, depth: number): void => {
      const have = Math.min(amount, ledger[res]!);
      ledger[res] = ledger[res]! - have;
      const short = amount - have;
      if (short <= 1e-6) return;
      def[res] = (def[res] ?? 0) + short;
      if (depth > 6) return;
      const r = this.source(res);
      if (!r) return;
      const f = short / (r.outputs[res] ?? 1) / (1 + mod(s, 'prod.all'));
      for (const [input, n] of entries(r.inputs)) need(input, n * f, depth + 1);
    };
    for (const [res, amount] of entries(this.want)) need(res, amount, 0);
    this.deficit = def;
  }

  private source(res: ResourceId): RecipeDef | null {
    const s = this.s;
    const list = (producers.get(res) ?? []).filter((r) => this.recipeReady(r) && s.buildings.some((b) => b.type === r.building && b.level > 0));
    if (list.length < 2) return list[0] ?? null;
    if (res === 'bricks') {
      const clay = this.potential('clay') + s.resources.clay / 10, stone = this.potential('stone') + s.resources.stone / 10;
      return RECIPE_MAP[clay * 1.2 >= stone ? 'bricks' : 'stone_blocks'] ?? null;
    }
    return list.sort((a, b) => (b.outputs[res]! / b.duration) - (a.outputs[res]! / a.duration))[0] ?? null;
  }

  /** Minuten, bis der Fehlbestand einer Ware bei der jetzigen Produktion gedeckt ist. */
  private minutesFor(res: ResourceId): number {
    const short = this.deficit[res] ?? 0;
    if (short <= 0) return 0;
    const rates = computeRates(this.s);
    const g = GATHER_OF[res];
    const taps = g && this.s.age >= GATHER_MAP[g].age && this.gatherFocus === g ? gatherPower(this.s, g) * 60 * this.p.tapsPerSecond * this.tapShare : 0;
    return short / Math.max(1e-6, (res === 'gold' ? Math.max(0, rates.gold.net) : rates[res].produced) + taps);
  }

  /** Rezepte und Prioritäten nach Bedarf; höchstens alle paar Minuten. */
  private arrange(): string | null {
    const s = this.s;
    const flexible = s.buildings.filter((b) => b.level > 0 && BUILDING_MAP[b.type].recipes);
    const demand = (res: ResourceId): number => {
      let n = (this.deficit[res] ?? 0) / (s.age >= 3 ? 90 : 30);
      if (res === 'food') n += s.population.total * POPULATION.foodPerMin * 1.15 + M.troopSupplyPerMinute(s) + (s.resources.food < capacity(s, 'food') * 0.3 ? s.population.total * 0.5 : 0);
      if (res === 'water') n += s.population.total * POPULATION.waterPerMin * 1.15 + (s.resources.water < capacity(s, 'water') * 0.3 ? s.population.total * 0.4 : 0);
      if (s.age >= 2 && res === 'bread') n += (s.population.total * POPULATION.foodPerMin * 0.3) / 4;
      if (s.age >= 2 && res === 'meat') n += (s.population.total * POPULATION.foodPerMin * 0.2) / 3;
      // Ohne konkreten Bedarf entstehen Handelswaren, solange Platz ist.
      const fill = s.resources[res] / capacity(s, res);
      if (fill < 0.7) n += (0.02 * capacity(s, res)) / 60;
      return n;
    };
    const total: Cost = {};
    for (const res of RESOURCE_IDS) total[res] = demand(res);
    // Eingänge der besetzten Verarbeitung zählen als Bedarf.
    for (const b of flexible) {
      const r = b.recipe ? RECIPE_MAP[b.recipe] : undefined;
      if (!r || Object.keys(r.outputs).every((o) => s.resources[o as ResourceId] > capacity(s, o as ResourceId) * 0.9)) continue;
      const f = (60 / r.duration) * (derived(s).speed.get(b.uid) ?? 0) * globalSpeed(s);
      for (const [res, n] of entries(batchInputs(s, b, r))) total[res] = (total[res] ?? 0) + n * f * 0.9;
    }
    const supply: Cost = {};
    const changes: [Building, RecipeId][] = [];
    const options = new Map(flexible.map((b) => [b.uid, B.availableRecipes(s, b)]));
    for (const b of flexible) if (options.get(b.uid)!.length <= 1 && b.recipe) sum(supply, this.output(b, b.recipe));
    const score = (b: Building, id: RecipeId): number => {
      const r = RECIPE_MAP[id]!;
      for (const input of Object.keys(r.inputs) as ResourceId[]) {
        if (s.resources[input] < (batchInputs(s, b, r)[input] ?? 0) && this.potential(input) <= 0 && !GATHER_OF[input]) return -1;
      }
      let best = 0;
      for (const [res, n] of entries(this.output(b, id))) {
        if (s.resources[res] >= capacity(s, res) * 0.98) continue;
        const open = Math.max(0, total[res]! - (supply[res] ?? 0));
        best += Math.min(1.5, open / Math.max(1e-9, n)) * n * RESOURCE_MAP[res].baseValue * (this.deficit[res] ? 2 : 1) + 0.01 * n * RESOURCE_MAP[res].baseValue;
      }
      if (id === 'vegetables' && s.population.foodSupply < 0.98) best *= 10;
      return best;
    };
    for (const b of flexible) {
      const list = options.get(b.uid)!;
      if (list.length <= 1) continue;
      let top = b.recipe && list.includes(b.recipe) ? b.recipe : list[0]!;
      let topScore = score(b, top) * 1.35;
      for (const id of list) { const v = score(b, id); if (v > topScore) { top = id; topScore = v; } }
      if (top !== b.recipe) changes.push([b, top]);
      sum(supply, this.output(b, top));
    }
    if (changes[0]) {
      const [b, id] = changes[0];
      B.setRecipe(s, b.uid, id);
      return `Rezept ${BUILDING_MAP[b.type].name} → ${RECIPE_MAP[id]!.name}`;
    }
    // Prioritäten: Mangel hoch, Überfluss niedrig.
    const wanted = (b: Building): 0 | 1 | 2 => {
      const r = b.recipe ? RECIPE_MAP[b.recipe] : undefined;
      if (!r) return b.type === 'market' || b.type === 'library' || b.type === 'academy' ? 2 : 1;
      const outs = Object.keys(r.outputs) as ResourceId[];
      if (outs.includes('water') || outs.includes('food')) {
        const key: ResourceId = outs.includes('water') ? 'water' : 'food';
        if (s.resources[key] < capacity(s, key) * 0.25) return 2;
        if (s.resources[key] > capacity(s, key) * 0.8) return 0;
        return 1;
      }
      if (outs.every((o) => s.resources[o] > capacity(s, o) * 0.95)) return 0;
      if (outs.some((o) => (this.deficit[o] ?? 0) > 0)) return 2;
      return 1;
    };
    const wrong = s.buildings.filter((b) => b.level > 0 && slotsOf(b) > 0 && wanted(b) !== b.priority);
    const short = derived(s).slots > s.population.total - M.troopCount(s);
    if (short && wrong.length > 0) {
      for (const b of wrong) B.setPriority(s, b.uid, wanted(b));
      P.optimizeWorkers(s);
      return 'Prioritäten und Arbeiter neu verteilt';
    }
    return null;
  }

  /** Ausbau, der den größten Zeitgewinn für die Wunschliste bringt. */
  private invest(): Wish | null {
    const s = this.s;
    const times = entries(this.deficit).filter(([r]) => r !== 'gold').map(([r]) => [r, this.minutesFor(r)] as const).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const rates = computeRates(s);
    const labour = s.population.total - M.troopCount(s) - derived(s).assigned;
    let best: { wish: Wish; gain: number } | null = null;
    const consider = (key: string, cost: Cost, seconds: number, gain: number, run: Wish['run']): void => {
      if (this.keys.has(key)) return;
      let delay = seconds / 60 / 3;
      for (const [res, n] of entries(cost)) {
        if (n > capacity(s, res)) return;
        if ((this.deficit[res] ?? 0) > 0) delay = Math.max(delay, n / Math.max(0.01, res === 'gold' ? rates.gold.net : rates[res].produced));
      }
      const net = gain - delay;
      if (net > 0.3 && (!best || net > best.gain)) best = { wish: { key, cost, run }, gain: net };
    };
    for (const [res, minutes] of times) {
      if (minutes < 1.5) continue;
      const own = s.buildings.filter((b) => b.level > 0 && b.recipe && RECIPE_MAP[b.recipe]?.outputs[res]);
      const supply = Math.max(0.001, own.reduce((n, b) => n + (this.output(b, b.recipe!)[res] ?? 0), 0));
      // Eine Ware, der die Vorprodukte fehlen, wird durch Ausbau nicht schneller.
      if (own.length > 0 && own.every((b) => b.status === 'noInput')) continue;
      for (const b of own) {
        if (b.buildLeft > 0 || b.level >= B.maxLevelOf(s, b.type)) continue;
        const add = (this.output(b, b.recipe!)[res] ?? 0) * (OUTPUT - 1);
        consider(`up:${b.uid}`, B.buildingCost(s, b.type, b.level + 1), B.buildDuration(s, b.type, b.level + 1), minutes * (add / (supply + add)), (g) => B.upgradeBuilding(g, b.uid));
      }
      const r = this.source(res);
      const type = r?.building;
      if (type && !BUILDING_MAP[type].region && B.countType(s, type) < Math.min(3 + Math.floor(s.age / 2), B.maxCountOf(s, type)) && (labour > 0 || own.length === 0)
        && !s.buildings.some((b) => b.type === type && b.level === 0) && (this.spotFail.get(type) ?? -1e9) < s.time - 1800) {
        const add = 60 / r.duration * (r.outputs[res] ?? 0) * (1 + mod(s, 'prod.all'));
        const workers = workerSlots(BUILDING_MAP[type], 1);
        consider(`build:${type}`, B.buildingCost(s, type, 1), B.buildDuration(s, type, 1), minutes * (add / (supply + add)) * Math.min(1, (labour + 1) / workers), () => this.place(type));
      }
    }
    if ((this.deficit.gold ?? 0) > 0) {
      const minutes = this.minutesFor('gold');
      for (const t of ['market', 'tradehouse', 'guild'] as BuildingTypeId[]) {
        const b = s.buildings.find((x) => x.type === t && x.level > 0 && x.buildLeft <= 0);
        if (!b || b.level >= B.maxLevelOf(s, t)) continue;
        const add = (scaled(BUILDING_MAP[t].goldIncome, b.level + 1) - scaled(BUILDING_MAP[t].goldIncome, b.level)) * (1 + mod(s, 'prod.res.gold'));
        consider(`up:${b.uid}`, B.buildingCost(s, t, b.level + 1), B.buildDuration(s, t, b.level + 1), minutes * (add / Math.max(1, rates.gold.net + add)), (g) => B.upgradeBuilding(g, b.uid));
      }
    }
    return (best as { wish: Wish } | null)?.wish ?? null;
  }

  /** Bauplatz mit bestem Nachbarschaftsbonus nahe der Mitte. */
  place(type: BuildingTypeId): ActionResult<unknown> {
    const s = this.s, def = BUILDING_MAP[type], size = MAP.size;
    const taken = B.occupancy(s);
    let best: { x: number; y: number; rot: Rotation; score: number } | null = null;
    const r = Math.ceil(MAP.territory[s.age] ?? 7);
    const adj = def.adjacency;
    for (const rot of (def.size[0] === def.size[1] ? [0] : [0, 1]) as Rotation[]) {
      const w = def.size[rot % 2 === 0 ? 0 : 1], h = def.size[rot % 2 === 0 ? 1 : 0];
      for (let y = MAP.center - r; y < MAP.center + r; y++) {
        for (let x = MAP.center - r; x < MAP.center + r; x++) {
          let free = true, forest = 0;
          for (let ty = y; ty < y + h && free; ty++) for (let tx = x; tx < x + w && free; tx++) {
            const t = terrainAt(s, tx, ty);
            if (!t || t === 'water' || t === 'rock' || taken.has(ty * size + tx) || !inTerritory(s, tx, ty)) free = false;
            else if (t === 'forest') forest++;
          }
          if (!free) continue;
          let score = -Math.hypot(x + w / 2 - MAP.center, y + h / 2 - MAP.center) * 0.01 - forest * 0.002;
          if (adj) {
            let hits = 0;
            for (let ty = y - adj.radius; ty < y + h + adj.radius; ty++) for (let tx = x - adj.radius; tx < x + w + adj.radius; tx++) if (terrainAt(s, tx, ty) === adj.terrain) hits++;
            score += Math.min(adj.max, hits * adj.bonus);
          }
          if (def.placement && !B.checkPlacement(s, type, x, y, rot).ok) continue;
          if (!best || score > best.score) best = { x, y, rot, score };
        }
      }
    }
    if (!best) {
      this.spotFail.set(type, s.time);
      if (def.category === 'housing' || def.placement) return { ok: false, error: 'Kein Bauplatz' };
      // Platz schaffen: Es weicht, was am wenigsten zählt (Zierde, alte Häuser, kleine Zweitbetriebe).
      const loss = (b: Building): number => {
        const d = BUILDING_MAP[b.type];
        if (b.buildLeft > 0 || b.type === 'townhall') return 1e9;
        if (d.category === 'decor') return 1;
        if (d.category === 'housing') return d.age < s.age ? scaled(d.housing, b.level) : 1e9;
        return B.countType(s, b.type) > 2 && b.level <= s.age ? 6 * b.level : 1e9;
      };
      const value = new Map(s.buildings.map((b) => [b.uid, loss(b)]));
      const [w, h] = def.size;
      let clear: { x: number; y: number; uids: Set<number>; loss: number } | null = null;
      for (let y = MAP.center - r; y < MAP.center + r; y++) for (let x = MAP.center - r; x < MAP.center + r; x++) {
        const uids = new Set<number>();
        let total = 0;
        for (let ty = y; ty < y + h && total < 1e9; ty++) for (let tx = x; tx < x + w && total < 1e9; tx++) {
          const terrain = terrainAt(s, tx, ty), uid = taken.get(ty * size + tx);
          if (!terrain || terrain === 'water' || terrain === 'rock' || !inTerritory(s, tx, ty)) total = 1e9;
          else if (uid !== undefined && !uids.has(uid)) { uids.add(uid); total += value.get(uid) ?? 1e9; }
        }
        if (total < 1e9 && (!clear || total < clear.loss)) clear = { x, y, uids, loss: total };
      }
      if (clear) {
        for (const uid of clear.uids) B.demolish(s, uid);
        this.spotFail.delete(type);
        return B.placeBuilding(s, type, clear.x, clear.y, 0);
      }
      return { ok: false, error: 'Kein Bauplatz' };
    }
    return B.placeBuilding(s, type, best.x, best.y, best.rot);
  }

  // ── Eine Handlung ──

  /** Führt höchstens eine Verwaltungshandlung aus. */
  act(): Outcome | null {
    const s = this.s;
    const claimed = this.collect();
    if (claimed) return { what: claimed };
    const next = nextAge(s);
    if (next && next.requirements.every((r) => meets(s, r)) && canAfford(s, next.cost)) {
      const r = advanceAge(s);
      if (r.ok) { this.spotFail.clear(); return { what: `Zeitalter: ${next.name}` }; }
    }
    this.plan();
    this.computeDeficit();
    this.focusGathering();
    const free = P.freeCitizens(s) - Math.ceil(s.population.total * 0.02);
    if (free > 0 && derived(s).slots > derived(s).assigned && s.time - this.lastArrange > (s.age < 2 ? 15 : 60) && P.assignFree(s) > 0) return { what: 'Arbeiter verteilt' };
    if (s.age >= 2 && !s.population.autoAssign && mod(s, 'feature.autoAssign') > 0) { P.setAutoAssign(s, true); return { what: 'Vögte eingesetzt' }; }

    const slots = derived(s).builderSlots;
    const queue = B.constructionQueue(s).length;
    const reserved: Cost = {};
    let blockedMinutes = Infinity;
    this.bottleneck = '';
    for (const w of this.wishes) {
      const building = /^(build|up):/.test(w.key);
      if (building && queue >= slots + 1) continue;
      // Ein Wunsch darf wichtigere nicht verzögern.
      let delays = false;
      if (blockedMinutes !== Infinity || Object.keys(reserved).length > 0) {
        for (const [res, n] of entries(w.cost)) {
          const left = s.resources[res] - n - (reserved[res] ?? 0);
          if (left < 0 && reserved[res] && -left / this.flow(res) > blockedMinutes * 0.8) { delays = true; break; }
        }
      }
      if (!delays && canAfford(s, w.cost)) {
        const r = w.run(s);
        if (r.ok) return { what: w.key };
        this.o.log?.(`  ! ${w.key}: ${r.error}`);
      }
      // Was nicht ins Lager passt, hält nichts anderes auf.
      if (entries(w.cost).some(([r, n]) => n > capacity(s, r))) { if (!this.bottleneck) this.bottleneck = 'Lagergröße'; continue; }
      if (blockedMinutes === Infinity && !canAfford(s, w.cost)) {
        let worst = 0;
        for (const [res, n] of entries(w.cost)) {
          const gap = n - s.resources[res];
          if (gap <= 0) continue;
          const t = gap / this.flow(res);
          if (t > worst) { worst = t; if (this.bottleneck !== 'Lagergröße') this.bottleneck = RESOURCE_MAP[res].name; }
        }
        blockedMinutes = worst;
      }
      sum(reserved, w.cost);
    }
    if (!this.bottleneck) {
      const missing = entries(this.deficit).sort((a, b) => this.minutesFor(b[0]) - this.minutesFor(a[0]))[0];
      this.bottleneck = this.waits[0] ?? (missing ? RESOURCE_MAP[missing[0]].name : 'nichts');
    }

    if (queue < slots) {
      const w = this.invest();
      if (w && canAfford(s, w.cost) && w.run(s).ok) return { what: `${w.key} (Engpass)` };
    }
    if (s.time - this.lastArrange > (s.age < 2 ? 45 : 90)) {
      const done = this.arrange();
      if (done) return { what: done };
      this.lastArrange = s.time;
    }
    const traded = this.trade(reserved);
    if (traded) return { what: traded };
    const war = this.warfare();
    if (war) return { what: war };
    return this.comforts(reserved);
  }

  private collect(): string | null {
    const s = this.s;
    for (const a of Q.activeQuests(s)) if (a.progress.done && a.def.id !== 'm_dynasty') { Q.claimQuest(s, a.def.id); return `quest:${a.def.id}`; }
    for (const kind of ['daily', 'weekly'] as const) {
      const i = s.quests[kind].findIndex((c) => !c.claimed && Q.questProgress(s, c).done);
      if (i >= 0) { Q.claimChallenge(s, kind, i); return `Aufgabe:${kind}`; }
    }
    if (s.talentPoints > 0) {
      const order = ['strong_hands', 'rich_soil', 'skilled_trades', 'born_builder', 'curiosity', 'deep_cellars', 'open_gates', 'golden_harvest', 'mentor', 'haggler', 'kind_heart', 'keen_eye'];
      const id = [...order, ...TALENTS.map((t) => t.id)].find((t) => talentBlocker(s, t) === null);
      if (id) { learnTalent(s, id); return `talent:${id}`; }
    }
    const done = Q.achievementStatus(s).find((a) => a.claimable);
    if (done) { Q.claimAchievement(s, done.def.id); return `Errungenschaft:${done.def.id}`; }
    const pending = s.events.pending[0];
    if (pending) {
      const view = eventView(s, pending.uid);
      if (view) {
        const rated = view.choices.map((c, i) => ({ i, ok: c.blocker === null, score: c.chance * c.preview.filter((g) => g.tone === 'good').length - c.preview.filter((g) => g.tone === 'bad').length - (1 - c.chance) * c.risk.filter((g) => g.tone === 'bad').length - 0.4 * Object.keys(c.cost).length }))
          .filter((c) => c.ok).sort((a, b) => b.score - a.score)[0];
        if (rated && resolveEvent(s, pending.uid, rated.i).ok) return `Ereignis:${pending.event}`;
      }
    }
    return null;
  }

  private focusGathering(): void {
    const s = this.s;
    const quest = Q.mainQuest(s);
    if (quest) {
      const i = quest.progress.objectives.findIndex((o, k) => !o.done && quest.def.objectives[k]!.metric.startsWith('counter.gathered.'));
      if (i >= 0) { this.gatherFocus = quest.def.objectives[i]!.metric.split('.')[2] as GatherId; return; }
    }
    if (s.population.foodSupply < 0.95 && s.resources.food < 5) { this.gatherFocus = 'food'; return; }
    let best: GatherId | null = null, worst = 0;
    const first = this.wishes.find((w) => !canAfford(s, w.cost));
    for (const g of GATHERS) {
      if (g.age > s.age || freeSpace(s, g.resource) <= 0) continue;
      const gap = Math.max(0, (first?.cost[g.resource] ?? 0) - s.resources[g.resource]) * 3 + (this.deficit[g.resource] ?? 0);
      const t = gap / (gatherPower(s, g.id) * 60 * this.p.tapsPerSecond + Math.max(0, computeRates(s)[g.resource].net));
      if (t > worst) { worst = t; best = g.id; }
    }
    this.gatherFocus = best ?? GATHERS.filter((g) => g.age <= s.age).sort((a, b) => s.resources[a.resource] / capacity(s, a.resource) - s.resources[b.resource] / capacity(s, b.resource))[0]!.id;
  }

  private trade(reserved: Cost): string | null {
    const s = this.s;
    if (!T.hasMarket(s)) return null;
    for (const c of s.trade.contracts) {
      if (T.contractBlocker(s, c) !== null) continue;
      if (entries(c.wants).some(([r, n]) => s.resources[r] - n < (reserved[r] ?? 0) * 0.5 && (this.deficit[r] ?? 0) > 0)) continue;
      if (T.fulfillContract(s, c.id).ok) return 'Auftrag erfüllt';
    }
    for (const o of s.trade.offers) {
      if (T.offerBlocker(s, o) !== null || s.resources[o.give.res] - o.give.amount < (reserved[o.give.res] ?? 0)) continue;
      if (((this.deficit[o.get.res] ?? 0) > 0 || o.get.res === 'gold') && T.acceptOffer(s, o.id).ok) return 'Händlerangebot';
    }
    // Routen: Überschuss dorthin, wo er am meisten bringt.
    if (s.trade.routes.length < T.routeLimit(s)) {
      let best: { partner: RegionId | KingdomId; res: ResourceId; rate: number } | null = null;
      const rates = computeRates(s);
      for (const partner of T.routePartners(s)) for (const def of T.tradableGoods(s)) {
        if (!s.seen[def.id] || (this.deficit[def.id] ?? 0) > 0 || rates[def.id].net <= 0 || s.trade.routes.some((r) => r.res === def.id)) continue;
        const p = T.previewRoute(s, partner.id, 'sell', def.id, Math.min(T.routeCapacity(s, def.id), Math.max(1, Math.floor(rates[def.id].net * partner.travel / 60))));
        if (!best || p.goldPerMinute > best.rate) best = { partner: partner.id, res: def.id, rate: p.goldPerMinute };
      }
      if (best && T.createRoute(s, { partner: best.partner, mode: 'sell', res: best.res, amount: T.routeCapacity(s, best.res) }).ok) return `Route ${best.res}`;
    } else if (s.trade.routes.length > 0 && s.time - this.lastTrade > 600) {
      const bad = s.trade.routes.find((r) => (this.deficit[r.res] ?? 0) > 0 || r.lastResult === 'noGoods' || r.amount < T.routeCapacity(s, r.res) * 0.6);
      if (bad) { this.lastTrade = s.time; T.removeRoute(s, bad.id); return 'Route aufgelöst'; }
    }
    if (s.time - this.lastTrade < (s.age < 2 ? 40 : 90)) return null;
    this.lastTrade = s.time;
    const goldShort = (this.deficit.gold ?? 0) > 0;
    const turnover = this.waits.some((w) => w.includes('Handelsumsatz'));
    // Einkauf: Fehlendes, wenn Gold übrig ist.
    const spare = s.resources.gold - (reserved.gold ?? 0) * 0.5;
    if (spare > capacity(s, 'gold') * 0.25) {
      const short = entries(this.deficit).filter(([r]) => r !== 'gold' && T.canBuyGood(s, r) && !GATHER_OF[r]).map(([r]) => [r, this.minutesFor(r)] as const).sort((a, b) => b[1] - a[1])[0];
      if (short && short[1] > 4) {
        const [res] = short;
        let n = Math.floor(Math.min(this.deficit[res]!, freeSpace(s, res) * 0.9));
        while (n >= 1 && (T.previewBuy(s, res, n).gold > spare * 0.5 || T.previewBuy(s, res, n).unit > RESOURCE_MAP[res].baseValue * 2.2)) n = Math.floor(n / 2);
        if (n >= 1 && T.buy(s, res, n).ok) return `Einkauf ${res}`;
      }
    }
    // Verkauf: Überschüsse bis zu einem fairen Preis.
    const floor = goldShort || turnover ? 0.55 : 0.75;
    let best: { res: ResourceId; n: number; gold: number } | null = null;
    for (const def of T.tradableGoods(s)) {
      if (def.id === 'water' || def.id === 'food' && s.resources.food < capacity(s, 'food') * 0.6) continue;
      const keep = Math.max((this.want[def.id] ?? 0) * 1.05, capacity(s, def.id) * (goldShort || turnover ? 0.25 : 0.6));
      let n = Math.floor(s.resources[def.id] - keep);
      if (n < 1 || (this.deficit[def.id] ?? 0) > 0) continue;
      const depth = T.marketDepth(s), demand = T.priceInfo(s, def.id).demand;
      if (demand <= floor) continue;
      n = Math.min(n, Math.floor((depth * Math.log(demand / floor)) / def.baseValue), T.maxSell(s, def.id));
      if (n < 1) continue;
      const gold = T.previewSell(s, def.id, n).gold;
      if (!best || gold > best.gold) best = { res: def.id, n, gold };
    }
    if (best && best.gold > (s.age < 2 ? 8 : 40 * 4 ** (s.age - 2)) && T.sell(s, best.res, best.n).ok) { this.lastTrade -= 60; return `Verkauf ${best.res}`; }
    return null;
  }

  private warfare(): string | null {
    const s = this.s, m = s.military;
    for (const id of KINGDOM_IDS) if (s.kingdoms[id].conflict && !s.kingdoms[id].mission) {
      const f = D.conflictForecast(s, id);
      if (f?.wins ? D.refuseDemand(s, id).ok : D.payDemand(s, id).ok || D.refuseDemand(s, id).ok) return 'Forderung beantwortet';
    }
    if (m.expedition || this.o.strategy?.noExpeditions) return null;
    const all = { ...m.troops };
    if (Object.values(all).every((n) => n === 0)) return null;
    let best: { id: string; value: number; squad: M.Squad } | null = null;
    for (const e of M.availableExpeditions(s)) {
      const p = M.battlePreview(s, e.id, all);
      if (p.ratio < 1.12 || !p.supplyOk) continue;
      if (entries(e.supplies).some(([r, n]) => s.resources[r] - n < capacity(s, r) * 0.1)) continue;
      const reward = M.expeditionReward(s, e.reward);
      const value = (costValue(reward.resources) + reward.xp * 2) / M.expeditionDuration(s, e);
      if (!best || value > best.value) best = { id: e.id, value, squad: this.squadFor(e.id, p.ratio) };
    }
    if (best && M.startExpedition(s, best.id, best.squad).ok) return `Expedition ${best.id}`;
    return null;
  }

  private squadFor(id: string, ratio: number): M.Squad {
    const s = this.s, share = Math.min(1, 1.5 / ratio), squad: M.Squad = {};
    for (const t of TROOP_IDS) if (s.military.troops[t] > 0) squad[t] = Math.ceil(s.military.troops[t] * share);
    return M.battlePreview(s, id, squad).ratio >= 1.12 ? squad : { ...s.military.troops };
  }

  private comforts(reserved: Cost): Outcome | null {
    const s = this.s;
    const spare = (cost: Cost, share: number): boolean => entries(cost).every(([r, n]) => n <= (s.resources[r] - (reserved[r] ?? 0)) * share);
    const mood = P.happinessTarget(s);
    const tax = mood < 42 ? 1 : (this.deficit.gold ?? 0) > 0 && mood - (s.economy.tax === 3 ? 0 : 8) > 60 ? 3 : 2;
    if (tax !== s.economy.tax && s.time % 5 === 0) { setTax(s, tax); return { what: `Steuer ${tax}` }; }
    const focus = this.gatherFocus;
    if (this.tapShare > 0.1 && s.gather.tools[focus] < 4 + s.age * 3 && spare(toolCost(s, focus), 0.6)) { upgradeTool(s, focus); return { what: `Werkzeug ${focus}` }; }
    if (s.age >= 2) {
      const flow = goldFlow(s).net;
      if (flow > 0) for (const id of ['craftsman', 'smith', 'miner', 'farmer', 'woodcutter', 'scholar'] as const) {
        if (s.population.training[id] < 10 && spare(P.trainingCost(s, id), 0.5)) { P.trainProfession(s, id); return { what: `Ausbildung ${id}` }; }
      }
    }
    const lazy = s.buildings.filter((b) => b.level > 0 && b.recipe && b.cheerReadyAt <= s.time && b.status === 'active' && Object.keys(RECIPE_MAP[b.recipe]!.outputs).some((r) => (this.deficit[r as ResourceId] ?? 0) > 0)).sort((a, b) => b.level - a.level)[0];
    if (lazy && s.time % 3 === 0 && cheer(s, lazy.uid).ok) return { what: 'Angefeuert' };
    return null;
  }

  /** Eine Sekunde von Hand: Baustelle oder Sammeln. */
  tap(): void {
    const s = this.s;
    if (this.tapShare === 0) return;
    this.tapDebt += this.p.tapsPerSecond * this.tapShare;
    while (this.tapDebt >= 1) {
      this.tapDebt--;
      const site = B.constructionQueue(s)[0];
      if (site && site.buildLeft < 90 && s.time % 3 === 0) { B.helpBuild(s, site.uid); continue; }
      if (!gather(s, this.gatherFocus).ok) break;
    }
  }
}

const unitPower = (id: (typeof TROOP_IDS)[number]): number => TROOP_MAP[id].attack + TROOP_MAP[id].defense;

// ───────────────────────────── Lauf ─────────────────────────────

/** Warenwert (Gold) der laufenden Produktion je Minute. */
export function productionValue(s: GameState): number {
  const rates = computeRates(s);
  return RESOURCE_IDS.reduce((n, r) => n + (r === 'gold' ? Math.max(0, rates.gold.net) : rates[r].produced * RESOURCE_MAP[r].baseValue), 0);
}

function sample(bot: Bot): Sample {
  const s = bot.s, d = derived(s);
  return {
    wall: bot.wall, age: s.age, level: s.level, pop: s.population.total, popCap: d.popCap, happiness: Math.round(s.population.happiness),
    gold: Math.round(s.resources.gold), goldCap: d.capacity.gold, goldNet: Math.round(goldFlow(s).net * 10) / 10,
    stockValue: Math.round(RESOURCE_IDS.reduce((n, r) => n + s.resources[r] * RESOURCE_MAP[r].baseValue, 0)), prodValue: Math.round(productionValue(s)),
    techs: s.research.done.length, buildings: getMetric(s, 'building.total'), regions: getMetric(s, 'region.claimed'), army: Math.round(M.armyPower(s)), bottleneck: bot.bottleneck,
  };
}

function inspect(s: GameState, problems: string[]): void {
  for (const id of RESOURCE_IDS) {
    const v = s.resources[id];
    if (!Number.isFinite(v) || v < 0) problems.push(`${id} = ${v} bei ${s.time} s`);
  }
  for (const v of [s.population.total, s.population.happiness, s.xp, s.economy.unpaid]) if (!Number.isFinite(v) || v < 0) problems.push(`Kennzahl ${v} bei ${s.time} s`);
}

/** Simuliert Abwesenheit mit demselben tick(), für Langläufe in gröberen Schritten (Abweichung: siehe docs/BALANCING.md). */
function passTime(state: GameState, seconds: number, step: number, observe: (done: number) => void): void {
  const time = TIME as { step: number };
  let done = 0;
  while (done < seconds) {
    const wide = step > 1 && state.time % step === 0 && seconds - done >= step;
    time.step = wide ? step : 1;
    try { tick(state); } finally { time.step = 1; }
    done += wide ? step : 1;
    if (done % 600 < step) observe(done);
  }
}

export function runBot(options: BotOptions): RunResult {
  const profile = PROFILES[options.profile ?? 'aktiv'];
  const seed = options.seed ?? 1;
  const state = options.state ?? createGame({ kingdomName: 'Messreich', rulerName: 'Bot', seed, now: 0 });
  const bot = new Bot(state, profile, options);
  const out: RunResult = {
    profile: profile.id, seed, state, ages: [], quests: [], samples: [], actions: [], idles: [], bottlenecks: AGES.map(() => ({})),
    wall: 0, play: 0, problems: [], open: { wishes: [], waits: [], deficit: {} },
  };
  const every = options.sampleEvery ?? HOUR;
  let nextSample = 0;
  const mark = (age: number): void => {
    out.ages.push({ age, wall: bot.wall, play: bot.play, level: state.level, pop: state.population.total, techs: state.research.done.length });
    options.log?.(`${clockText(bot.wall)} (Spiel ${clockText(bot.play)}) ═══ ${AGES[age]!.name}, Level ${state.level}, ${state.population.total} Einwohner`);
  };
  const observe = (): void => {
    if (bot.wall >= nextSample) { out.samples.push(sample(bot)); inspect(state, out.problems); options.onSample?.(state, bot.wall); nextSample = bot.wall + every; }
  };
  const finished = (): boolean => bot.wall >= options.until || (options.stopAge !== undefined && state.age >= options.stopAge);

  for (const [at, length] of sessionsUntil(profile, options.until)) {
    if (finished()) break;
    // Abwesenheit: höchstens die Offline-Grenze wird nachsimuliert.
    if (at > bot.wall) {
      const steps = Math.min(at - bot.wall, offlineCapSeconds(state));
      const start = bot.wall;
      passTime(state, steps, options.offlineStep ?? 1, (done) => { bot.wall = start + done; observe(); });
      bot.wall = at;
    }
    const day = Math.floor((bot.wall + 10 * HOUR) / DAY);
    Q.refreshChallenges(state, `T${day}`, `W${Math.floor(day / 7)}`);
    let busy = 0, idle = 0, idleBlocker = '', pause = 0;
    const flushIdle = (): void => {
      if (idle >= 30) out.idles.push({ from: bot.wall - idle, seconds: idle, age: state.age, blocker: idleBlocker });
      idle = 0;
    };
    const end = at + length;
    while (bot.wall < end && !finished()) {
      if (busy > 0) busy--;
      else {
        let done: Outcome | null = null;
        if (pause <= 0) {
          const before = state.age;
          done = bot.act();
          if (state.age !== before) mark(state.age);
          pause = done ? 0 : state.age < 1 ? 1 : state.age < 3 ? 3 : 6;
        } else pause--;
        if (done) {
          flushIdle();
          out.actions.push({ play: bot.play, wall: bot.wall, what: done.what });
          if (done.what.startsWith('quest:m_')) out.quests.push({ id: done.what.slice(6), wall: bot.wall, play: bot.play });
          options.log?.(`${clockText(bot.wall)} ${done.what}`);
          busy = profile.actionSeconds - 1;
        } else {
          idle++;
          idleBlocker = bot.bottleneck;
          bot.tap();
        }
      }
      if (bot.bottleneck) { const t = out.bottlenecks[state.age]!; t[bot.bottleneck] = (t[bot.bottleneck] ?? 0) + 1; }
      tick(state);
      bot.wall++;
      bot.play++;
      observe();
    }
    flushIdle();
  }
  out.samples.push(sample(bot));
  inspect(state, out.problems);
  out.wall = bot.wall;
  out.play = bot.play;
  out.open = { wishes: bot.wishes.map(({ key, cost }) => ({ key, cost })), waits: bot.waits, deficit: bot.deficit };
  return out;
}

/** Wechselt in eine neue Dynastie und gibt alle Vermächtnispunkte aus. */
export function prestigeNow(state: GameState, seed: number): number {
  const heritage = heritageChoices(state)[0];
  const { points } = prestigePreview(state);
  if (!heritage) return 0;
  const r = foundDynasty(state, { rulerName: 'Erbin', kingdomName: 'Messreich II', heritage: heritage.id, seed });
  if (!r.ok) throw new Error(r.error);
  // Je höher das Gewicht, desto eher nimmt der Bot auch einen teureren Rang.
  const weight: Record<string, number> = {
    heir_labour: 3, old_library: 3, nimble_hands: 2.5, full_coffers: 1.5, deep_cellars: 2, grandfathers_axe: 1, master_plans: 1.5,
    loyal_families: 1.2, handed_down: 1, second_crew: 2, fair_wages: 0.6, trade_seal: 0.6,
  };
  const price = (p: (typeof PERKS)[number]): number => perkCost(p, state.prestige.perks[p.id] ?? 0) / (weight[p.id] ?? 1);
  for (let guard = 0; guard < 80; guard++) {
    const next = PERKS.filter((p) => weight[p.id] && perkBlocker(state, p.id) === null).sort((x, y) => price(x) - price(y))[0];
    if (!next) break;
    buyPerk(state, next.id);
  }
  return points;
}

export function clockText(seconds: number): string {
  const d = Math.floor(seconds / DAY), h = Math.floor((seconds % DAY) / HOUR), m = Math.floor((seconds % HOUR) / 60), sec = Math.floor(seconds % 60);
  const two = (n: number): string => String(n).padStart(2, '0');
  return d > 0 ? `${d} T ${two(h)}:${two(m)} h` : h > 0 ? `${h}:${two(m)} h` : `${m}:${two(sec)} min`;
}

/** Rohertrag des Sammelns je Minute (Volltreffer eingerechnet) – für den Vergleich mit der Produktion. */
export function tapValuePerMinute(s: GameState, id: GatherId, tapsPerSecond: number): number {
  const power = gatherPower(s, id) / (isRushing(s) ? 2 : 1);
  return power * (1 + critChance(s) * (critPower(s) - 1)) * tapsPerSecond * 60 * RESOURCE_MAP[GATHER_MAP[id].resource].baseValue;
}
