/**
 * Zentrale Typen und Datenverträge von Realmforge.
 *
 * Alles in GameState ist reines JSON (keine Klassen, Maps, Dates, Funktionen),
 * damit Speichern, Exportieren und deterministisches Simulieren trivial bleiben.
 */

// ───────────────────────────── Ressourcen ─────────────────────────────

export type ResourceId =
  // Grundstoffe
  | 'gold' | 'wood' | 'stone' | 'food' | 'water' | 'grain' | 'clay' | 'fiber'
  // Rohstoffe
  | 'iron_ore' | 'copper_ore' | 'silver_ore' | 'gold_ore' | 'coal' | 'sand' | 'hides'
  // Verarbeitet
  | 'planks' | 'bricks' | 'iron' | 'copper' | 'tools' | 'cloth' | 'flour' | 'bread'
  | 'meat' | 'leather' | 'glass' | 'ale' | 'weapons' | 'books' | 'medicine' | 'brocade'
  // Selten
  | 'silver' | 'gems' | 'crystals' | 'marble' | 'gold_bars' | 'essence' | 'rare_herbs'
  | 'artifacts' | 'jewelry' | 'regalia';

export type ResourceCategory = 'basic' | 'raw' | 'processed' | 'rare';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  description: string;
  category: ResourceCategory;
  rarity: Rarity;
  /** Basiswert in Gold (Grundlage für Handel und Belohnungen). */
  baseValue: number;
  /** Multiplikator auf die Lagerkapazität der Kategorie. */
  storageFactor: number;
  tradable: boolean;
  /** Kurze Verwendungszwecke als Text (Ergänzung zu automatisch ermittelten Rezepten). */
  uses: string[];
  /** Ab welchem Zeitalter die Ressource in Übersichten erscheint (0-basiert). */
  age: AgeIndex;
}

export type Cost = Partial<Record<ResourceId, number>>;

// ───────────────────────────── Zeitalter ─────────────────────────────

/** 0 Siedlerzeit, 1 Dorfzeitalter, 2 Mittelalter, 3 Handelszeitalter, 4 Königreich, 5 Imperium, 6 Goldenes Zeitalter */
export type AgeIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface AgeDef {
  index: AgeIndex;
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** Bedingungen für den Aufstieg IN dieses Zeitalter (leer für 0). */
  requirements: Requirement[];
  cost: Cost;
  effects: Effect[];
  /** Kurze Highlights für den Aufstiegsbildschirm. */
  highlights: string[];
}

// ───────────────────────────── Bedingungen & Effekte ─────────────────────────────

/**
 * Kennzahl-Schlüssel, ausgewertet durch getMetric(state, key) in engine/metrics.ts:
 *  age | level | pop | popCap | happiness | security | gold
 *  res.<ResourceId>                aktueller Bestand
 *  building.count.<BuildingTypeId> Anzahl fertiger Gebäude
 *  building.level.<BuildingTypeId> höchste Stufe
 *  building.total                  Anzahl aller fertigen Gebäude (ohne Deko)
 *  tech.<techId>                   0/1
 *  tech.total
 *  region.<RegionId>               0 unbekannt, 1 entdeckt, 2 erschlossen
 *  region.claimed                  Anzahl erschlossener Regionen (ohne Heimat)
 *  region.outpost.<RegionId>       Außenpostenstufe
 *  region.challenge.<RegionId>     0/1
 *  kingdom.relation.<KingdomId>    Beziehung
 *  kingdom.treaties | kingdom.alliances
 *  army.power | army.size
 *  wonder.<WonderId>               abgeschlossene Etappen
 *  wonder.stages                   Summe aller Etappen
 *  prestige.count | prestige.points
 *  counter.<name>                  beliebiger Zähler aus state.counters
 */
export type MetricKey = string;

export interface Requirement {
  metric: MetricKey;
  min: number;
  /** Optionaler Anzeigetext; sonst wird er aus der Metrik erzeugt. */
  label?: string;
}

/**
 * Modifikator-Schlüssel (alle Werte sind additive Prozent-Anteile, 0.1 = +10 %,
 * sofern nicht als „flach“ markiert). Abfrage über mods.get(key).
 *
 *  prod.all | prod.cat.<BuildingCategory> | prod.building.<BuildingTypeId> | prod.res.<ResourceId>
 *  input.all | input.building.<id>            Verbrauch von Rezept-Eingängen (negativ = sparsamer)
 *  storage.all | storage.cat.<ResourceCategory> | storage.res.<ResourceId>
 *  pop.cap            Wohnraum                 pop.growth        Zuzug
 *  happiness.flat     (flach) Zufriedenheitspunkte
 *  happiness.<HappinessFactorId> (flach) Punkte auf einen Faktor
 *  security.flat      (flach) Sicherheit
 *  tax.income | wages | upkeep
 *  trade.sell | trade.buy | trade.capacity | trade.routes (flach)
 *  research.speed | research.cost | research.queue (flach)
 *  build.speed | build.cost | build.slots (flach)
 *  gather.all | gather.<GatherId> | gather.crit (flach, Wahrscheinlichkeit) | gather.critPower | gather.rush
 *  worker.efficiency | profession.<ProfessionId>
 *  military.attack | military.defense | military.upkeep | military.recruitSpeed
 *  expedition.speed | expedition.loot
 *  diplomacy.gain
 *  event.luck
 *  xp.gain | quest.reward | legacy.gain
 *  offline.cap (flach, Stunden)
 */
export type ModKey = string;

export interface Effect {
  mod: ModKey;
  add: number;
}

// ───────────────────────────── Berufe ─────────────────────────────

export type ProfessionId =
  | 'woodcutter' | 'miner' | 'farmer' | 'craftsman' | 'smith'
  | 'merchant' | 'scholar' | 'soldier' | 'priest' | 'steward';

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  plural: string;
  description: string;
  age: AgeIndex;
  /** Lohn in Gold pro Minute und Arbeiter (Basis). */
  wage: number;
}

// ───────────────────────────── Gebäude ─────────────────────────────

export type BuildingCategory = 'housing' | 'production' | 'processing' | 'economy' | 'administration' | 'special' | 'decor' | 'regional';

export type BuildingTypeId =
  // Wohnen
  | 'tent' | 'hut' | 'woodhouse' | 'stonehouse' | 'burgherhouse' | 'townhouse' | 'villa' | 'manor'
  // Rohstoffe
  | 'lumberjack' | 'quarry' | 'farm' | 'hunter' | 'fisher' | 'mine' | 'well' | 'herbgarden' | 'claypit' | 'livestock'
  // Verarbeitung
  | 'sawmill' | 'stonemason' | 'smithy' | 'smelter' | 'mill' | 'bakery' | 'weaver' | 'tannery' | 'glassworks'
  // Wirtschaft
  | 'market' | 'warehouse' | 'tradehouse' | 'bank' | 'tavern' | 'guild'
  // Verwaltung & Dienste
  | 'townhall' | 'castle' | 'library' | 'academy' | 'barracks' | 'embassy' | 'treasury'
  | 'chapel' | 'healer' | 'watchtower'
  // Spezial
  | 'alchemylab' | 'magetower' | 'cathedral' | 'university' | 'observatory' | 'wonder' | 'courtworks'
  // Regional (werden in Regionen errichtet, nicht auf der Dorfkarte)
  | 'r_deepwood_lodge' | 'r_herb_glade' | 'r_iron_mine' | 'r_marble_quarry' | 'r_grand_farm' | 'r_vineyard'
  | 'r_harbor' | 'r_saltworks' | 'r_glass_kiln' | 'r_gem_mine' | 'r_excavation' | 'r_relic_vault'
  | 'r_fur_post' | 'r_silver_mine' | 'r_crystal_grotto' | 'r_essence_spring'
  // Dekoration
  | 'road' | 'd_tree' | 'd_flowers' | 'd_bench' | 'd_lantern' | 'd_fountain' | 'd_statue' | 'd_garden' | 'd_banner' | 'd_obelisk';

export type HappinessFactorId =
  | 'food' | 'housing' | 'taxes' | 'security' | 'religion' | 'entertainment' | 'health' | 'work';

export interface LevelScaled {
  /** Wert auf Stufe 1. */
  base: number;
  /** Multiplikator je weiterer Stufe (base * growth^(level-1)). */
  growth?: number;
  /** Additiver Zuwachs je weiterer Stufe. */
  perLevel?: number;
}

export interface BuildingDef {
  id: BuildingTypeId;
  name: string;
  description: string;
  category: BuildingCategory;
  age: AgeIndex;
  /** Weitere Freischaltbedingungen neben dem Zeitalter. */
  requires?: Requirement[];
  /** Grundfläche in Kacheln (Breite x, Tiefe y) bei Rotation 0. */
  size: [number, number];
  cost: Cost;
  /** Kostenmultiplikator pro Stufe. */
  costGrowth: number;
  /** Zusätzliche Kosten ab bestimmten Stufen (für höherwertige Materialien). */
  extraCosts?: { fromLevel: number; cost: Cost }[];
  /** Kostenmultiplikator pro bereits vorhandenem Exemplar. */
  countGrowth?: number;
  /** Bauzeit Stufe 1 in Sekunden. */
  buildTime: number;
  buildTimeGrowth: number;
  maxLevel: number;
  /** Maximale Anzahl; Funktion des Zeitalters: Index = AgeIndex. Fehlt = unbegrenzt. */
  maxCount?: number[];
  /** Arbeitsplätze (Stufe 1) und Zuwachs. */
  workers?: LevelScaled & { profession: ProfessionId };
  /** Rezepte, die hier hergestellt werden können (Reihenfolge = Anzeigereihenfolge). */
  recipes?: RecipeId[];
  /** Durchsatz-Multiplikator je Stufe (Standard aus BALANCE). */
  outputGrowth?: number;
  housing?: LevelScaled;
  /** Lagerkapazität je Kategorie (additiv auf Basis). */
  storage?: Partial<Record<ResourceCategory | 'gold', LevelScaled>>;
  /** Dienstleistung an der Bevölkerung: Abdeckung in Personen. */
  service?: { factor: HappinessFactorId; coverage: LevelScaled };
  security?: LevelScaled;
  /** Forschungsgeschwindigkeit (Anteil, additiv), skaliert mit Arbeitsbesetzung. */
  researchSpeed?: LevelScaled;
  /** Gold pro Minute bei voller Besetzung. */
  goldIncome?: LevelScaled;
  /** Passive Modifikatoren je Stufe (Wert × Stufe × Besetzung). */
  effectsPerLevel?: Effect[];
  /** Unterhalt in Gold pro Minute auf Stufe 1. */
  upkeep?: LevelScaled;
  placement?: 'nearWater' | 'nearRock';
  /** Nachbarschaftsbonus: +bonus Produktion je passender Kachel im Radius, gedeckelt. */
  adjacency?: { terrain: 'forest' | 'water' | 'rock' | 'fertile'; radius: number; bonus: number; max: number };
  /** Nur für regionale Gebäude. */
  region?: RegionId;
  /** Freigeschaltete UI-Funktion bei erstem Bau. */
  feature?: FeatureId;
  /** Zufriedenheitspunkte aus Dekoration. */
  beauty?: number;
}

/** Spielfunktionen, deren UI erst nach Freischaltung erscheint. */
export type FeatureId =
  | 'market' | 'tradeRoutes' | 'merchants' | 'research' | 'taxes' | 'diplomacy' | 'military'
  | 'regions' | 'autoAssign' | 'prestige' | 'wonders' | 'contracts';

export type BuildingStatus =
  | 'constructing' | 'upgrading' | 'waitingBuilder'
  | 'active' | 'noInput' | 'noWorkers' | 'storageFull' | 'paused' | 'idle';

export interface ProductionOrder {
  recipe: RecipeId;
  /** Verbleibende Durchläufe; -1 = unbegrenzt. */
  remaining: number;
}

export type Priority = 0 | 1 | 2; // niedrig, normal, hoch
export type Rotation = 0 | 1 | 2 | 3;

export interface Building {
  uid: number;
  type: BuildingTypeId;
  /** Fertige Stufe; 0 während des Erstbaus. */
  level: number;
  /** Linke obere Kachel auf der Dorfkarte; bei regionalen Gebäuden -1. */
  x: number;
  y: number;
  rot: Rotation;
  region: RegionId | null;
  workers: number;
  priority: Priority;
  paused: boolean;
  status: BuildingStatus;
  /** Bau/Upgrade: verbleibende Sekunden bzw. 0. */
  buildLeft: number;
  buildTotal: number;
  /** Reihenfolge in der Bauwarteschlange (kleiner = früher). */
  buildSeq: number;
  /** Bezahlte Kosten des laufenden Baus (für Abbruch-Erstattung). */
  paid: Cost | null;
  /** Aktueller Produktionsdurchlauf. */
  recipe: RecipeId | null;
  progress: number; // 0..1
  /** Wahr, wenn die Eingänge des laufenden Durchlaufs bezahlt wurden. */
  running: boolean;
  /** Tatsächlich entnommene Eingänge des laufenden Durchlaufs (für die Erstattung bei einem Warenwechsel). */
  batchPaid?: Cost | null;
  /** Warteschlange; Eintrag 0 ist aktiv. Leer = Standardrezept `recipe` läuft unbegrenzt. */
  queue: ProductionOrder[];
  /** Simulationszeit, bis zu der „Anfeuern“ wirkt / Abklingzeit endet. */
  cheerUntil: number;
  cheerReadyAt: number;
}

// ───────────────────────────── Rezepte ─────────────────────────────

/** Rezept-IDs sind freie Strings, müssen aber in data/recipes.ts existieren (Test prüft das). */
export type RecipeId = string;

export interface RecipeDef {
  id: RecipeId;
  name: string;
  building: BuildingTypeId;
  inputs: Cost;
  outputs: Cost;
  /** Dauer eines Durchlaufs in Sekunden bei voller Besetzung. */
  duration: number;
  age: AgeIndex;
  requires?: Requirement[];
}

// ───────────────────────────── Forschung ─────────────────────────────

export type TechBranch = 'agriculture' | 'mining' | 'crafting' | 'economy' | 'administration' | 'military' | 'science';

export interface TechDef {
  id: string;
  name: string;
  description: string;
  branch: TechBranch;
  /** Position im Baum: Zeile (0 = oben) und Spalte 0..2. */
  row: number;
  col: 0 | 1 | 2;
  age: AgeIndex;
  prereqs: string[];
  requires?: Requirement[];
  cost: Cost;
  /** Forschungsdauer in Sekunden bei Geschwindigkeit 1. */
  time: number;
  effects: Effect[];
  /** Beschreibung freigeschalteter Dinge (Gebäude/Rezepte verweisen selbst per requires auf tech.<id>). */
  unlocks?: string[];
}

export interface ResearchState {
  done: string[];
  /** progress in Sekunden; Eintrag 0 aktiv. `paid` = gezahlter Preis für die Erstattung. */
  queue: { tech: string; progress: number; paid?: Cost }[];
}

// ───────────────────────────── Bevölkerung ─────────────────────────────

export interface PopulationState {
  total: number;
  /** Bruchteil für Zuzug/Abwanderung (-1..1). */
  growthProgress: number;
  happiness: number; // 0..100, geglättet
  /** 0..1 Versorgungslage, geglättet. */
  foodSupply: number;
  waterSupply: number;
  /** Vögte verteilen freie Bewohner automatisch. */
  autoAssign: boolean;
  training: Record<ProfessionId, number>;
}

// ───────────────────────────── Wirtschaft ─────────────────────────────

export type TaxLevel = 0 | 1 | 2 | 3 | 4; // keine, niedrig, normal, hoch, drückend

export interface EconomyState {
  tax: TaxLevel;
  /** Löhne konnten zuletzt nicht gezahlt werden (0..1 Anteil, geglättet). */
  unpaid: number;
  /** Goldfluss der letzten vollen Simulationsminuten (neueste zuletzt, max. 60). */
  goldHistory: number[];
  /** Kassenbuch der letzten Stunde, neueste Seite zuletzt. */
  goldBook: GoldPage[];
}

/** Anlass einer Goldbuchung. Die ersten fünf sind die laufenden Posten aus systems/economy. */
export type GoldReason =
  | 'taxes' | 'buildings' | 'wages' | 'upkeep' | 'military'
  | 'trade' | 'route' | 'contract' | 'gather' | 'reward' | 'event' | 'raid'
  | 'build' | 'research' | 'region' | 'diplomacy' | 'people' | 'tools' | 'realm' | 'wonder' | 'other';

export interface GoldPage {
  /** Laufende Nummer der Seite: Sim-Zeit / ECONOMY.bookPage. */
  at: number;
  income: Partial<Record<GoldReason, number>>;
  expense: Partial<Record<GoldReason, number>>;
}

// ───────────────────────────── Handel ─────────────────────────────

export interface MarketEntry {
  /** Nachfrage-Index: 1 = ausgeglichen, <1 Überangebot, >1 Knappheit. */
  demand: number;
  /** Letzte 24 Preisfaktoren (alle MARKET.historyInterval Sekunden). */
  history: number[];
}

export interface MerchantOffer {
  id: number;
  give: { res: ResourceId; amount: number };
  get: { res: ResourceId; amount: number };
  expiresAt: number;
  merchant: string;
}

export interface TradeContract {
  id: number;
  client: string;
  wants: Cost;
  rewardGold: number;
  rewardXp: number;
  reward?: Cost;
  expiresAt: number;
}

export interface TradeRoute {
  id: number;
  /** Zielpartner: Region oder Königreich. */
  partner: RegionId | KingdomId;
  mode: 'sell' | 'buy';
  res: ResourceId;
  /** Menge pro Fahrt. */
  amount: number;
  /** Sekunden bis zur nächsten Fahrt. */
  left: number;
  active: boolean;
  /** Ergebnis der letzten Fahrt für die Anzeige. */
  lastResult: 'ok' | 'noGoods' | 'noGold' | 'storageFull' | null;
}

export interface TradeState {
  market: Partial<Record<ResourceId, MarketEntry>>;
  offers: MerchantOffer[];
  contracts: TradeContract[];
  routes: TradeRoute[];
  nextOfferIn: number;
  nextContractIn: number;
  historyIn: number;
}

// ───────────────────────────── Regionen ─────────────────────────────

export type RegionId =
  | 'green_valley' | 'dark_forest' | 'mountains' | 'fertile_plains' | 'coast'
  | 'desert' | 'ruins' | 'northlands' | 'magic_highlands';

export interface RegionDef {
  id: RegionId;
  name: string;
  description: string;
  /** Position auf der Weltkarte in Prozent (0..100) der Hochkant-Karte. */
  map: { x: number; y: number };
  age: AgeIndex;
  requires: Requirement[];
  /** Erkundung: Kosten und Dauer (Sekunden). */
  explore: { cost: Cost; time: number };
  /** Erschließung. */
  claim: { cost: Cost; minPower: number };
  resources: ResourceId[];
  buildings: BuildingTypeId[];
  /** Bonus nach Erschließung. */
  effects: Effect[];
  /** Straßenausbau 1..3: Kosten Stufe 1 und Wachstum. */
  roadCost: Cost;
  outpostCost: Cost;
  challenge: {
    name: string;
    description: string;
    requirements: Requirement[];
    cost: Cost;
    minPower?: number;
    effects: Effect[];
    rewardText: string;
  };
  /** Verbundene Nachbarregionen (Straßenlinien auf der Karte). */
  links: RegionId[];
}

export interface RegionState {
  status: 'unknown' | 'exploring' | 'discovered' | 'claimed';
  exploreLeft: number;
  road: number; // 0..3
  outpost: number; // 0..5
  challengeDone: boolean;
}

// ───────────────────────────── Quests ─────────────────────────────

export type QuestCategory = 'main' | 'side' | 'daily' | 'weekly';

export interface Reward {
  resources?: Cost;
  /** Belohnung als Minuten der aktuellen Produktion (skaliert mit Fortschritt). */
  minutes?: { res: ResourceId; minutes: number; floor: number }[];
  xp?: number;
  effects?: { effects: Effect[]; duration: number; name: string };
}

export interface QuestDef {
  id: string;
  category: QuestCategory;
  name: string;
  /** Kurzer Erzähltext. */
  text: string;
  /** Hinweis, wo die Aufgabe erledigt wird. */
  hint?: string;
  objectives: { metric: MetricKey; target: number; label: string; /** Zählt ab Annahme statt absolut. */ delta?: boolean }[];
  reward: Reward;
  /** Hauptquests: Vorgänger. Nebenquests: Bedingungen. */
  after?: string;
  requires?: Requirement[];
  /** Zielscreen für „Hinführen“. */
  goto?: GotoTarget;
}

export type GotoTarget =
  | 'kingdom' | 'build' | 'gather' | 'economy' | 'production' | 'market' | 'population' | 'workers'
  | 'research' | 'talents' | 'map' | 'regions' | 'diplomacy' | 'military' | 'age' | 'prestige' | 'wonders' | 'quests';

export interface ActiveQuest {
  id: string;
  /** Ausgangswerte für delta-Ziele (parallel zu objectives). */
  start: number[];
  /** Skalierte Zielwerte (Tages-/Wochenaufgaben) – sonst leer. */
  targets: number[];
}

export interface QuestState {
  active: ActiveQuest[];
  done: string[];
  dailyKey: string;
  weeklyKey: string;
  daily: (ActiveQuest & { claimed: boolean })[];
  weekly: (ActiveQuest & { claimed: boolean })[];
  /** Höchste beanspruchte Stufe je Errungenschaft. */
  achievements: Record<string, number>;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string; // {n} wird durch das Ziel ersetzt
  metric: MetricKey;
  tiers: number[];
  /** Dauerhafter Bonus je erreichter Stufe (überdauert Prestige). */
  effectsPerTier: Effect[];
}

// ───────────────────────────── Ereignisse ─────────────────────────────

export type EventOutcome =
  | { kind: 'resource'; res: ResourceId; /** Minuten der Produktion (neg. = Verlust) */ minutes?: number; amount?: number; /** Anteil des Bestands */ percent?: number }
  | { kind: 'effect'; name: string; effects: Effect[]; duration: number }
  | { kind: 'population'; amount: number }
  | { kind: 'happiness'; amount: number }
  | { kind: 'xp'; amount: number }
  | { kind: 'relation'; kingdom: KingdomId | 'random'; amount: number }
  | { kind: 'marketShift'; res: ResourceId; demand: number }
  | { kind: 'counter'; name: string; amount: number };

export interface EventChoice {
  label: string;
  /** Ergebnistext nach der Wahl. */
  result: string;
  cost?: Cost;
  requires?: Requirement[];
  /** Wahrscheinlichkeit für `outcomes`; sonst `failOutcomes`. Standard 1. */
  chance?: number;
  outcomes: EventOutcome[];
  failResult?: string;
  failOutcomes?: EventOutcome[];
}

export type IllustrationId =
  | 'harvest' | 'drought' | 'merchant' | 'craftsmen' | 'settlers' | 'caravan' | 'treasure' | 'storm'
  | 'festival' | 'discovery' | 'diplomacy' | 'council' | 'plague' | 'feast' | 'comet' | 'bandits'
  | 'dragon' | 'magic' | 'ship' | 'castle' | 'battle' | 'dynasty';

export interface EventDef {
  id: string;
  name: string;
  text: string;
  illustration: IllustrationId;
  tone: 'good' | 'bad' | 'neutral';
  age: AgeIndex;
  maxAge?: AgeIndex;
  weight: number;
  requires?: Requirement[];
  region?: RegionId;
  choices: EventChoice[];
}

export interface PendingEvent { uid: number; event: string; at: number }

export interface ActiveEffect { id: number; name: string; effects: Effect[]; until: number }

export interface EventState {
  pending: PendingEvent[];
  nextIn: number;
  recent: string[];
}

// ───────────────────────────── Diplomatie & Militär ─────────────────────────────

export type KingdomId = 'aldermark' | 'veyra' | 'thornwall' | 'sunhold' | 'frostgard';

export interface KingdomDef {
  id: KingdomId;
  name: string;
  ruler: string;
  description: string;
  temperament: string;
  age: AgeIndex;
  requires: Requirement[];
  power: number;
  /** Waren, die dieses Reich gern kauft (Preisaufschlag) bzw. günstig verkauft. */
  buys: ResourceId[];
  sells: ResourceId[];
  likes: ResourceId[];
  treatyEffects: Effect[];
  allianceEffects: Effect[];
  crest: { bg: string; fg: string; symbol: 'lion' | 'ship' | 'thorn' | 'sun' | 'snow' };
}

export interface KingdomState {
  discovered: boolean;
  relation: number; // -100..100
  treaty: boolean;
  alliance: boolean;
  /** Sim-Zeit, ab der wieder Geschenk/Mission möglich ist. */
  giftReadyAt: number;
  mission: { type: 'envoy' | 'festival' | 'mediation'; left: number } | null;
  /** Offene Forderung/Konflikt. */
  conflict: { demand: Cost; deadline: number; power: number } | null;
}

export type TroopId = 'militia' | 'spearman' | 'archer' | 'knight' | 'battlemage';

export interface TroopDef {
  id: TroopId;
  name: string;
  description: string;
  age: AgeIndex;
  requires?: Requirement[];
  attack: number;
  defense: number;
  cost: Cost;
  /** Nahrung/Min. */
  supply: number;
  trainTime: number;
  /** +50 % gegen diesen Typ. */
  strongVs: TroopId | null;
}

export interface ExpeditionDef {
  id: string;
  name: string;
  description: string;
  illustration: IllustrationId;
  age: AgeIndex;
  requires?: Requirement[];
  region: RegionId;
  duration: number;
  supplies: Cost;
  enemy: Partial<Record<TroopId, number>>;
  /** Qualitätsfaktor des Gegners. */
  enemyQuality: number;
  reward: Reward;
  repeatable: boolean;
}

export interface MilitaryState {
  troops: Record<TroopId, number>;
  training: { troop: TroopId; count: number; left: number }[];
  /** Ausrüstungsstufe 0..10. */
  equipment: number;
  expedition: { id: string; troops: Partial<Record<TroopId, number>>; left: number; total: number } | null;
  expeditionsDone: Record<string, number>;
  reports: BattleReport[];
  nextRaidIn: number;
}

export interface BattleReport {
  id: number;
  at: number;
  title: string;
  victory: boolean;
  ourPower: number;
  enemyPower: number;
  losses: Partial<Record<TroopId, number>>;
  gains: Cost;
  text: string;
  read: boolean;
}

// ───────────────────────────── Fortschritt, Talente, Prestige ─────────────────────────────

export type TalentBranch = 'diligence' | 'prosperity' | 'wisdom';

export interface TalentDef {
  id: string;
  name: string;
  description: string;
  branch: TalentBranch;
  row: number;
  maxRank: number;
  effectsPerRank: Effect[];
  requires?: string; // Talent-ID mit mind. 1 Rang
}

export interface PerkDef {
  id: string;
  name: string;
  description: string;
  maxRank: number;
  /** Kosten in Vermächtnispunkten für Rang 1 und Wachstum. */
  cost: number;
  costGrowth: number;
  effectsPerRank: Effect[];
  /** Spezialwirkung beim Neustart. */
  start?: { resources?: Cost; techs?: string[]; population?: number };
  requires?: string;
}

export interface HeritageDef {
  id: string;
  name: string;
  description: string;
  effects: Effect[];
}

export type WonderId = 'lighthouse' | 'sky_cathedral' | 'world_tree';

export interface WonderDef {
  id: WonderId;
  name: string;
  description: string;
  requires: Requirement[];
  stages: { name: string; cost: Cost; time: number; effects: Effect[] }[];
}

export interface WonderState { stage: number; buildLeft: number }

export interface PrestigeState {
  count: number;
  points: number;
  totalPoints: number;
  perks: Record<string, number>;
  /** Gewählte Erbschaft der aktuellen Dynastie. */
  heritage: string | null;
  chronicle: { ruler: string; kingdom: string; age: AgeIndex; level: number; points: number; playtime: number }[];
}

export type GatherId = 'wood' | 'stone' | 'food' | 'gold' | 'clay' | 'fiber';

export interface GatherDef {
  id: GatherId;
  name: string;
  verb: string;
  resource: ResourceId;
  /** Grundertrag pro Aktion. */
  base: number;
  tool: string;
  age: AgeIndex;
  /** Kosten der nächsten Werkzeugstufe (Stufe 1) und Wachstum. */
  toolCost: Cost;
  toolCostGrowth: number;
}

export interface GatherState {
  tools: Record<GatherId, number>;
  /** Noch nicht gutgeschriebene Bruchteile je Sammelart, 0..1. */
  rest: Partial<Record<GatherId, number>>;
  /** Eifer 0..100; voll → Fleißrausch. */
  zeal: number;
  rushUntil: number;
}

// ───────────────────────────── Karte ─────────────────────────────

/** Kacheltypen der Dorfkarte. */
export type TerrainId = 'grass' | 'meadow' | 'fertile' | 'forest' | 'rock' | 'water' | 'sand';

export interface MapState {
  seed: number;
  /** Gerodete Waldkacheln (Index y*size+x). */
  cleared: number[];
}

// ───────────────────────────── Statistik, Einstellungen, Gesamtzustand ─────────────────────────────

export interface LogEntry {
  id: number;
  at: number;
  icon: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface GameState {
  version: number;
  kingdomName: string;
  rulerName: string;
  createdAt: number; // ms
  /** Letzter realer Zeitpunkt, bis zu dem simuliert wurde (ms). */
  lastSeen: number;
  /** Simulationszeit in Sekunden. */
  time: number;
  rng: number;
  nextId: number;
  age: AgeIndex;
  level: number;
  xp: number;
  talentPoints: number;
  talents: Record<string, number>;
  resources: Record<ResourceId, number>;
  /** Jemals besessene Ressourcen (für schrittweise Anzeige). */
  seen: Partial<Record<ResourceId, true>>;
  buildings: Building[];
  map: MapState;
  population: PopulationState;
  economy: EconomyState;
  research: ResearchState;
  trade: TradeState;
  regions: Record<RegionId, RegionState>;
  quests: QuestState;
  events: EventState;
  effects: ActiveEffect[];
  kingdoms: Record<KingdomId, KingdomState>;
  military: MilitaryState;
  gather: GatherState;
  wonders: Record<WonderId, WonderState>;
  /** Endloses Ruhmesprojekt: Stufe. */
  gloryLevel: number;
  /** Sim-Zeit, ab der das nächste Fest gefeiert werden kann. */
  festivalReadyAt: number;
  prestige: PrestigeState;
  /** Zähler dieser Dynastie, z. B. produced.wood, gathered.wood, built, upgraded, sold, traded.gold, quests, events … */
  counters: Record<string, number>;
  /** Zähler über alle Dynastien. */
  lifetime: Record<string, number>;
  log: LogEntry[];
  tutorialSeen: string[];
}

export interface Settings {
  music: number; // 0..1
  sfx: number; // 0..1
  ambience: number; // 0..1
  haptics: boolean;
  reducedMotion: boolean;
  showGrid: boolean;
  dayNight: boolean;
  numberFormat: 'short' | 'full';
}

/** Ergebnis jeder Spieleraktion. Aktionen validieren vollständig, bevor sie den Zustand ändern. */
export type ActionResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; error: string };

/** Nachrichten der Simulation an die Präsentation (Ton, Toast, Partikel). */
export type GameSignal =
  | { type: 'gathered'; res: ResourceId; amount: number; crit: boolean }
  | { type: 'buildStarted' | 'buildDone' | 'upgradeDone'; uid: number }
  | { type: 'researchDone'; tech: string }
  | { type: 'questDone'; quest: string }
  | { type: 'questReady'; quest: string }
  | { type: 'levelUp'; level: number }
  | { type: 'ageUp'; age: AgeIndex }
  | { type: 'event'; uid: number }
  | { type: 'regionDiscovered'; region: RegionId }
  | { type: 'battle'; report: number }
  | { type: 'achievement'; id: string; tier: number }
  | { type: 'wonderStage'; wonder: WonderId; stage: number }
  | { type: 'rush' }
  | { type: 'coins' }
  | { type: 'notice'; text: string; tone: 'good' | 'bad' | 'neutral'; icon?: string };

/*
 * Zusätzliche Modifikator-Schlüssel mit Schalterfunktion (Wert > 0 = aktiv):
 *  feature.autoAssign   schaltet die automatische Arbeiterverteilung („Vogtei“) frei
 */
