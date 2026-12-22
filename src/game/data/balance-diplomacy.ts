import type { Cost, KingdomId, KingdomState } from '../types';

export type MissionType = NonNullable<KingdomState['mission']>['type'];

export interface MissionDef {
  id: MissionType;
  name: string;
  description: string;
  duration: number;
  /** Beziehungsgewinn vor Boni. */
  gain: number;
  /** Kosten in Zeitalter 3; Gold und Waren wachsen mit eigenen Faktoren. */
  cost: Cost;
}

/** Werte je Zeitalter; Diplomatie beginnt in Zeitalter 3. */
const perAge = (a3: number, a4: number, a5: number, a6: number): readonly number[] => [a3, a3, a3, a3, a4, a5, a6];

export const DIPLOMACY = {
  minAge: 3,
  discoverInterval: 30,
  treatyRelation: 30,
  allianceRelation: 70,
  /** Unterhalb dieser Werte zerbrechen Abkommen (nur durch Konflikte und Ereignisse erreichbar). */
  treatyBreak: 0,
  allianceBreak: 30,
  /** Tägliche Politik: Die Beziehung treibt langsam auf ihren Ruhewert zu (Punkte pro Stunde). */
  driftPerHour: 1.5,
  treatyFloor: 25,
  allianceFloor: 60,
  goldFactor: perAge(1, 5, 30, 120),
  goodsFactor: perAge(1, 2.5, 8, 18),
  xp: { gift: 12, treaty: 150, alliance: 500, mission: 40, conflict: 60 },
  xpFactor: perAge(1, 2.5, 6, 14),
  /** Gesandtschaften gleichzeitig: 1 + je N Botschaftsstufen eine weitere. */
  missionSlotLevels: 4,
} as const;

export const GIFT = {
  cooldown: 1800,
  /** Warenwert, der für ein ordentliches Geschenk erwartet wird. */
  reference: perAge(600, 4000, 25000, 100000),
  /** Beziehungsgewinn bei genau diesem Wert; wächst mit der Wurzel. */
  base: 5,
  max: 12,
  liked: 1.6,
  gold: 1,
  other: 0.75,
  minGain: 0.5,
  /** Vorgeschlagene Geschenkgrößen als Vielfaches des Referenzwerts. */
  sizes: [0.25, 1, 3] as readonly number[],
} as const;

export const MISSIONS: readonly MissionDef[] = [
  { id: 'envoy', name: 'Gesandtschaft', description: 'Ein redegewandter Gesandter reist an den fremden Hof.', duration: 1200, gain: 8, cost: { gold: 400 } },
  { id: 'festival', name: 'Freundschaftsfest', description: 'Drei Tage Musik, Tanz und volle Krüge – auf unsere Rechnung.', duration: 3600, gain: 18, cost: { gold: 1200, ale: 40, bread: 60 } },
  { id: 'mediation', name: 'Vermittlung', description: 'Unterhändler legen den Streit bei, bevor Schwerter sprechen. Solange sie verhandeln, ruht das Ultimatum.', duration: 1800, gain: 8, cost: { gold: 500, books: 2 } },
];

export const CONFLICT = {
  checkInterval: 600,
  /** Wahrscheinlichkeit je Prüfung bei Aggression 1 und tiefster Beziehung. */
  chance: 0.12,
  /** Ab dieser Beziehung oder schlechter drohen Forderungen. */
  relation: -10,
  deadline: 14400,
  quiet: 10800,
  powerFactor: perAge(0.5, 1, 2.2, 4),
  powerSpread: [0.85, 1.15] as const,
  /** Forderung in Minuten des Goldeinkommens, mindestens dieser Wert. */
  minutes: 8,
  floor: perAge(400, 2000, 12000, 50000),
  goldCapacityShare: 0.25,
  goodsShare: 0.12,
  payGain: 10,
  winGain: 4,
  loseGain: -8,
  /** Plünderung nach verlorener Kraftprobe: Anteil an Gold und bis zu zwei Warenvorräten. */
  lossShare: 0.05,
} as const;

/** Grundhaltung und Streitlust der Reiche. */
export const KINGDOM_MOOD: Record<KingdomId, { baseline: number; aggression: number }> = {
  aldermark: { baseline: 15, aggression: 0 },
  veyra: { baseline: 5, aggression: 0.2 },
  thornwall: { baseline: -16, aggression: 1 },
  sunhold: { baseline: 0, aggression: 0.35 },
  frostgard: { baseline: -6, aggression: 0.7 },
};

/** Abkommenskosten in Zeitalter-3-Gold; steigen über goldFactor mit dem Zeitalter. */
export const TREATY_COST: Record<KingdomId, number> = { aldermark: 1500, veyra: 2200, thornwall: 2600, sunhold: 2800, frostgard: 2600 };
export const ALLIANCE_COST: Record<KingdomId, Cost> = {
  aldermark: { gold: 6000, bread: 200, books: 10 },
  veyra: { gold: 9000, cloth: 200, glass: 120 },
  thornwall: { gold: 8000, weapons: 40, ale: 200 },
  sunhold: { gold: 9000, marble: 40, medicine: 40 },
  frostgard: { gold: 8000, cloth: 250, ale: 250 },
};
