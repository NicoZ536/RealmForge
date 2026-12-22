/** Balancing für Regionen, Militär und Ereignisse. */
import type { Cost, Effect, ResourceId, TroopId } from '../types';

export const REGION = {
  maxRoad: 3,
  maxOutpost: 5,
  /** Kostenmultiplikator je bereits gebauter Stufe. */
  roadGrowth: 2.3,
  outpostGrowth: 1.9,
  /** Anzeigewerte; die Verrechnung liegt in engine/derived.ts (regionBonus). */
  roadBonus: 0.1,
  outpostBonus: 0.08,
  /** Erfahrung je Zeitalter der Region. */
  exploreXp: [20, 40, 120, 420, 1600, 6000, 20000] as readonly number[],
  claimXpFactor: 2,
  challengeXpFactor: 3,
  roadXpFactor: 0.4,
  outpostXpFactor: 0.4,
  /** Reichsweite Wirkung je Außenpostenstufe (Summe über alle Regionen). */
  outpostEffectsPerLevel: [{ mod: 'security.flat', add: 4 }, { mod: 'storage.all', add: 0.01 }] as readonly Effect[],
} as const;

export const MILITARY = {
  /** Truppenplätze je Kaserne: base + perLevel * (Stufe - 1). */
  capacityBase: 10,
  capacityPerLevel: 5,
  /** Schnellere Ausbildung je Stufe der besten Kaserne. */
  trainSpeedPerLevel: 0.08,
  maxQueue: 5,
  /** Sold in Gold pro Minute. */
  pay: { militia: 0.4, spearman: 0.9, archer: 1, knight: 2.6, battlemage: 6 } as Record<TroopId, number>,
  /** Bonus gegen den Typ, den eine Einheit kontert. */
  counterBonus: 0.5,
  reportLimit: 20,
  /** Entlassene Truppen geben einen Teil der Ausrüstung zurück. */
  dismissRefund: 0.25,
} as const;

export const EQUIPMENT = {
  max: 10,
  /** Kampfkraft je Stufe. */
  bonus: 0.08,
  capByAge: [0, 0, 2, 4, 6, 8, 10] as readonly number[],
  cost: { gold: 250, iron: 25, leather: 15 } as Cost,
  growth: 1.75,
  goldGrowth: 2.1,
  /** Ab der dritten Stufe (Handelszeitalter) braucht es echte Schmiedewaffen. */
  weapons: 8,
  weaponsFrom: 2,
} as const;

export const BATTLE = {
  /** Schlachtenglück: gleichverteilt in [1-luck, 1+luck]. */
  luck: 0.1,
  victoryLoss: 0.16,
  defeatLoss: 0.3,
  lossExponent: 1.4,
  minLoss: 0.01,
  maxVictoryLoss: 0.2,
  maxDefeatLoss: 0.45,
  /** Anteil der Erfahrung bei einer Niederlage. */
  defeatXp: 0.25,
} as const;

export const SUPPLY = {
  effectName: 'Leere Proviantkammer',
  effects: [{ mod: 'military.attack', add: -0.25 }, { mod: 'military.defense', add: -0.25 }] as Effect[],
  duration: 120,
  /** Unter diesem versorgten Anteil gelten die Truppen als hungrig. */
  threshold: 0.6,
} as const;

export const RAID = {
  fromAge: 2,
  /** Erster Überfall frühestens nach so vielen Sekunden im Mittelalter. */
  firstDelay: 3600,
  interval: [3600, 6600] as readonly [number, number],
  /** Vorwarnung durch Späher. */
  warning: 300,
  /** Grundstärke je Zeitalter bei halb gefüllten Lagern. */
  strength: [0, 0, 45, 210, 800, 2600, 7000] as readonly number[],
  variance: 0.15,
  wealthMin: 0.7,
  wealthSpan: 0.6,
  /** Anteil der Sicherheit, der als Verteidigung zählt. */
  securityFactor: 0.5,
  defenseFactor: 1.4,
  attackFactor: 0.4,
  outpostDefense: 6,
  targets: ['gold', 'food', 'wood', 'stone', 'grain', 'clay'] as readonly ResourceId[],
  stolenKinds: 3,
  minLoss: 0.02,
  maxLoss: 0.06,
  rewardGoldMinutes: 2,
  rewardGold: [0, 0, 60, 300, 1800, 9000, 40000] as readonly number[],
  xp: [0, 0, 30, 120, 450, 1600, 5000] as readonly number[],
} as const;

export const EVENT = {
  /** Frühestes erstes Ereignis (s). */
  firstDelay: 320,
  interval: [240, 540] as readonly [number, number],
  maxPending: 3,
  recentLimit: 16,
  /** Höchstens dieser Anteil aller möglichen Ereignisse ist durch Wiederholungsschutz gesperrt. */
  recentShare: 0.65,
  /** Kosten und feste Mengen wachsen je Zeitalter über dem des Ereignisses. */
  ageScale: 3.2,
  popScale: 2,
  /** Kosten übersteigen nie diesen Anteil des Lagers. */
  costCapacityShare: 0.5,
  /** Verluste übersteigen nie diesen Anteil des Bestands. */
  maxLossShare: 0.15,
  moodDuration: 600,
  xp: [6, 14, 40, 130, 450, 1500, 4500] as readonly number[],
} as const;
