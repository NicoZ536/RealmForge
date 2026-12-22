import type { AgeIndex, GatherId } from '../types';

export const QUEST = {
  /** Sekunden Simulationszeit zwischen zwei Prüfungen. */
  checkInterval: 3,
  maxSideActive: 4,
  dailyCount: 3,
  weeklyCount: 3,
  /** Erfahrung für Tages- und Wochenaufgaben als Anteil des nächsten Levelaufstiegs. */
  dailyXpShare: 0.12,
  weeklyXpShare: 0.4,
  /** Zielwerte fürs Sammeln überschreiten nie dieses Vielfache des Lagers. */
  gatherCapacityLimit: 1.5,
} as const;

/**
 * Skalierung der Tages- und Wochenziele. Ausgangspunkt ist immer `target` aus der Vorlage.
 *  growth   Faktor je Zeitalter oberhalb des Zeitalters, ab dem die Aufgabe erscheint
 *  minutes  mindestens so viele Minuten der aktuellen Produktion der Ware
 *  taps     mindestens so viele Handgriffe der aktuellen Sammelkraft
 */
export interface ChallengeScale {
  fromAge: AgeIndex;
  growth?: number;
  minutes?: number;
  taps?: { gather: GatherId; count: number };
}

export const CHALLENGE_SCALE: Record<string, ChallengeScale> = {
  // ── Täglich ──
  d_wood: { fromAge: 0, taps: { gather: 'wood', count: 90 } },
  d_stone: { fromAge: 0, taps: { gather: 'stone', count: 90 } },
  d_food: { fromAge: 0, taps: { gather: 'food', count: 90 } },
  d_gold: { fromAge: 0, taps: { gather: 'gold', count: 80 } },
  d_clay: { fromAge: 0, taps: { gather: 'clay', count: 90 } },
  d_taps: { fromAge: 0, growth: 1.05 },
  d_rushes: { fromAge: 0, growth: 1 },
  d_help: { fromAge: 0, growth: 1.1 },
  d_upgrade: { fromAge: 0, growth: 0.88 },
  d_planks: { fromAge: 1, growth: 2.6, minutes: 25 },
  d_bread: { fromAge: 2, growth: 2.6, minutes: 25 },
  d_tools: { fromAge: 2, growth: 2.4, minutes: 25 },
  d_cheer: { fromAge: 1, growth: 1.1 },
  d_contracts: { fromAge: 1, growth: 1.1 },
  d_trade: { fromAge: 1, growth: 4.6 },
  d_spend: { fromAge: 1, growth: 5 },
  d_victory: { fromAge: 2, growth: 1 },
  // ── Wöchentlich ──
  w_wood: { fromAge: 0, taps: { gather: 'wood', count: 400 } },
  w_taps: { fromAge: 0, growth: 1.05 },
  w_rushes: { fromAge: 0, growth: 1.05 },
  w_upgrade: { fromAge: 0, growth: 0.9 },
  w_cheer: { fromAge: 1, growth: 1.1 },
  w_tools: { fromAge: 2, growth: 2.4, minutes: 180 },
  w_contracts: { fromAge: 1, growth: 1.1 },
  w_trade: { fromAge: 1, growth: 4.8 },
  w_spend: { fromAge: 1, growth: 5 },
  w_expeditions: { fromAge: 2, growth: 1.1 },
  w_routes: { fromAge: 3, growth: 1.3 },
};
