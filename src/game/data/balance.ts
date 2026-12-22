/**
 * Zentrale Balancing-Konfiguration des Wirtschaftskerns.
 * Sämtliche Stellschrauben der Kernsysteme stehen hier; Fachsysteme (Handel, Militär,
 * Regionen, Ereignisse, Prestige) haben eigene Abschnitte in balance-<system>.ts.
 */
import type { AgeIndex, Cost, HappinessFactorId, ResourceCategory, TaxLevel } from '../types';

export const SAVE_VERSION = 1;

export const TIME = {
  /** Simulationsschritt in Sekunden – für aktives Spiel UND Offline-Fortschritt identisch. */
  step: 1,
  offlineCapHours: 8,
  /** Ab dieser Abwesenheit (s) wird die Offline-Zusammenfassung gezeigt. */
  offlineSummaryAfter: 120,
} as const;

export const MAP = {
  size: 40,
  center: 20,
  /** Radius des bebaubaren Gebiets je Zeitalter. */
  territory: [7, 9, 11, 13, 15, 17, 19] as readonly number[],
  roadBonus: 0.05,
  clearWood: 6,
  demolishRefund: 0.5,
} as const;

export const START = {
  resources: { wood: 25, stone: 10, food: 60, water: 60, gold: 40 } as Cost,
  population: 3,
  happiness: 60,
} as const;

export const STORAGE = {
  /** Grundkapazität je Kategorie ohne Gebäude. */
  base: { basic: 200, raw: 120, processed: 120, rare: 25 } as Record<ResourceCategory, number>,
  goldBase: 600,
  /** Prozentualer Bonus pro Zeitalter auf alle Lager. */
  perAge: 0.2,
} as const;

export const BUILD = {
  levelCapByAge: [3, 5, 7, 9, 11, 13, 15] as readonly number[],
  defaultOutputGrowth: 1.31,
  baseSlots: 1,
  /** Rathausstufen, ab denen ein weiterer Bautrupp verfügbar ist. */
  slotTownhallLevels: [3, 6, 10] as readonly number[],
  helpSeconds: 1,
  /** XP je Bau: factor * Kostenwert^exponent. */
  xpFactor: 1.6,
  xpExponent: 0.42,
} as const;

export const PRODUCTION = {
  /** Leistung = min + span * Zufriedenheit/100. */
  happinessMin: 0.75,
  happinessSpan: 0.5,
  unpaidPenalty: 0.35,
  cheerBonus: 0.5,
  cheerDuration: 60,
  cheerCooldown: 240,
  rushBonus: 0.25,
  trainingBonus: 0.06,
  maxTraining: 10,
  /** Ausbildungskosten Stufe 1 und Wachstum. */
  trainingCost: { gold: 120, tools: 4 } as Cost,
  trainingGrowth: 1.95,
} as const;

export const POPULATION = {
  foodPerMin: 1.6,
  waterPerMin: 1.2,
  /** Nährwert höherwertiger Speisen und maximaler Anteil am Speiseplan. */
  bread: { value: 4, share: 0.3 },
  meat: { value: 3, share: 0.2 },
  /** Brot/Fleisch wird nur gegessen, wenn das Lager über diesem Füllgrad liegt. */
  luxuryReserve: 0.1,
  growthBase: 4,
  growthPerFree: 0.12,
  growthPerPop: 0.015,
  minHappinessForGrowth: 30,
  declineBelowHappiness: 18,
  declineBelowFood: 0.25,
  declinePerMin: 0.03,
  /** Unter diesen Anteil der Wohnkapazität sinkt die Bevölkerung nie. */
  floorShare: 0.4,
  minimum: 3,
  smoothing: 1 / 60,
} as const;

export const HAPPINESS: {
  base: number;
  factorAge: Record<HappinessFactorId, AgeIndex>;
  range: Record<HappinessFactorId, { min: number; max: number }>;
  tax: Record<TaxLevel, number>;
  beautyCap: number;
  /** Anteil freier Bürger trotz offener Stellen, ab dem die Stimmung leidet. */
  idleShare: number;
  securityPerPop: number;
} = {
  base: 50,
  /** Ab diesem Zeitalter hat die Bevölkerung diesen Anspruch. */
  factorAge: { food: 0, housing: 0, taxes: 0, work: 0, religion: 1, entertainment: 1, security: 1, health: 2 },
  range: {
    food: { min: -22, max: 12 },
    housing: { min: -8, max: 6 },
    taxes: { min: -18, max: 10 },
    security: { min: -6, max: 8 },
    religion: { min: -4, max: 8 },
    entertainment: { min: -4, max: 8 },
    health: { min: -5, max: 8 },
    work: { min: -14, max: 8 },
  },
  tax: { 0: 10, 1: 5, 2: 0, 3: -8, 4: -18 },
  beautyCap: 12,
  idleShare: 0.35,
  securityPerPop: 0.6,
};

export const ECONOMY = {
  taxPerPop: 0.9,
  taxMultiplier: [0, 0.5, 1, 1.55, 2.2] as readonly number[],
  taxNames: ['Keine', 'Niedrig', 'Normal', 'Hoch', 'Drückend'] as readonly string[],
  /** Löhne und Unterhalt werden erst ab diesem Zeitalter fällig. */
  wagesFromAge: 1 as AgeIndex,
  historyMinutes: 60,
  /** Kassenbuch: Sekunden je Seite und aufbewahrte Seiten (zusammen eine Stunde). */
  bookPage: 300,
  bookPages: 12,
} as const;

export const FESTIVAL = {
  duration: 600,
  cooldown: 1800,
  happiness: 12,
  goldPerPop: 3,
  foodPerPop: 2,
  alePerPop: 0.4,
} as const;

export const PROGRESSION = {
  xpBase: 40,
  xpGrowth: 1.27,
  /** Gold-Belohnung je Aufstieg = level * factor * growth^level. */
  levelGold: 15,
  levelGoldGrowth: 1.16,
} as const;

export const RESEARCH = { baseQueue: 2, xpPerMinute: 4 } as const;

export const GATHER = {
  critChance: 0.05,
  critPower: 5,
  /** Ertrag = base * (1 + tool) * growth^tool + Sekundenanteil der Produktion. */
  toolGrowth: 1.07,
  maxTool: 25,
  productionSeconds: 0.2,
  zealPerTap: 2.5,
  zealDecay: 1.5,
  rushDuration: 25,
  rushMultiplier: 2,
} as const;
