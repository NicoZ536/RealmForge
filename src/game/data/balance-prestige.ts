/** Balancing für Dynastiewechsel, Weltwunder und Ruhmesprojekte. */
export const PRESTIGE = {
  minAge: 4,
  /** Sockelpunkte je erreichtem Zeitalter. */
  agePoints: [0, 0, 0, 0, 8, 22, 44] as readonly number[],
  /** Punkte = Faktor * Wert^Exponent. */
  level: { factor: 0.6, exponent: 0.6 },
  techs: { factor: 0.32, exponent: 0.65 },
  regions: { factor: 0.75, exponent: 0.8 },
  population: { factor: 0.09, exponent: 0.5 },
  wonders: { factor: 3, exponent: 0.55 },
  glory: { factor: 2, exponent: 0.5 },
  /** Punkte = Faktor * log10(1 + Wert / Basis) für den hergestellten Warenwert in Gold. */
  produced: { factor: 1.3, base: 50000 },
  nameLength: 24,
  heritageOffers: 3,
} as const;

export const WONDER = {
  minCostFactor: 0.4,
  xpPerStage: [2500, 5000, 9000, 16000, 30000] as readonly number[],
  gloryAge: 6,
  gloryXp: 8000,
  /** Kosten wachsen bis zu diesem Vielfachen der Grundkosten bzw. diesem Anteil der Lagerkapazität. */
  gloryBaseCap: 4,
  gloryCapacityShare: 0.9,
} as const;
