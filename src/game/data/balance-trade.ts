import type { AgeIndex, KingdomId, RegionId, ResourceId } from '../types';

/** Balancing für Markt, Händlerangebote, Aufträge und Handelsrouten. */
export const MARKET = {
  /** Anteil des Marktwerts beim Verkauf bzw. Aufschlag beim Einkauf (vor Boni). */
  sellSpread: 0.7,
  buySpread: 1.3,
  /** Einkaufspreise liegen immer mindestens um diesen Faktor über den Verkaufspreisen. */
  minSpreadRatio: 1.05,
  /** Warenwert in Gold, der den Nachfrage-Index um den Faktor e verschiebt – je Zeitalter. */
  depthByAge: [250, 500, 1100, 2400, 5500, 13000, 30000] as readonly number[],
  depthPerLevel: 0.12,
  /** Zeitkonstante (s), mit der sich die Nachfrage dem Gleichgewicht nähert. */
  recovery: 1200,
  demandMin: 0.15,
  demandMax: 3,
  equilibriumMin: 0.4,
  equilibriumMax: 2.2,
  /** Nachfrage und Fristen werden in diesem Takt (s) nachgeführt. */
  updateInterval: 10,
  historyInterval: 300,
  historyPoints: 24,
  /** Verschiebungen des Gleichgewichts. */
  treatyShift: 0.08,
  allianceShift: 0.06,
  regionShift: -0.06,
  /** Größter Abschlag durch eigene Überproduktion und Referenzfenster in Minuten. */
  surplusMax: 0.25,
  surplusMinutes: 10,
  /** Dauer (s) einer durch Ereignisse ausgelösten Marktlage. */
  shiftDuration: 1800,
} as const;

export const OFFERS = {
  max: 3,
  interval: [420, 780] as const,
  lifetime: 2700,
  /** Warenwert relativ zur Markttiefe. */
  size: [0.12, 0.3] as const,
  /** Gegenwert je Goldwert der Gabe. */
  barter: [1.02, 1.3] as const,
  goods: [1, 1.2] as const,
  gold: [0.95, 1.15] as const,
  /** Kein Angebot verlangt mehr als diesen Anteil des Vorrats oder füllt mehr als diesen Anteil des Lagers. */
  stockShare: 0.6,
  capacityShare: 0.35,
  minValue: 20,
  /** Angebote unter diesem Anteil der geplanten Größe lohnen die Reise nicht; der nächste Händler kommt dann früher. */
  minShare: 0.25,
  retry: 120,
} as const;

export const CONTRACTS = {
  max: 3,
  interval: [420, 840] as const,
  lifetime: [7200, 14400] as const,
  /** Umfang in Minuten der eigenen Produktion. */
  minutes: [6, 14] as const,
  /** Unter- und Obergrenze des Warenwerts relativ zur Markttiefe. */
  minDepth: 0.08,
  maxDepth: 0.6,
  capacityShare: 0.45,
  goldShare: 0.5,
  premium: [1.2, 1.5] as const,
  /** Anteil des Bonus trade.sell, der auf Auftragsprämien wirkt. */
  sellModShare: 0.5,
  xpFactor: 3,
  xpExponent: 0.42,
  bonusChance: 0.3,
  bonusValue: [0.1, 0.2] as const,
  bonusGoods: ['tools', 'rare_herbs', 'books', 'medicine', 'marble', 'gems', 'gold_bars', 'crystals'] as readonly ResourceId[],
} as const;

export const ROUTES = {
  baseCount: 1,
  /** Warenwert je Fahrt auf Stufe 1 des Handelshauses und Wachstum je Stufe. */
  capacityValue: 400,
  capacityGrowth: 1.42,
  regionTravel: 720,
  kingdomTravel: 900,
  roadSpeed: 0.12,
  allianceSpeed: 0.15,
  minTravel: 240,
  /** Preisfaktoren bezogen auf den eigenen Marktpreis bei ausgeglichener Nachfrage. */
  liked: 1.35,
  neutral: 1,
  ownGoods: 0.75,
  cheap: 0.8,
  /** Preisvorteil bei Beziehung 100. */
  relationBonus: 0.1,
  /** Derselbe Partner verkauft nie billiger, als er einkauft. */
  minRatio: 1.05,
  /** Mindestfüllung einer Fahrt; darunter wartet die Karawane und versucht es erneut. */
  minLoad: 0.25,
  retry: 60,
  /** Dieser Anteil des Lagers bleibt bei Lebensmitteln immer im Reich. */
  reserve: { food: 0.25, water: 0.25 } as Partial<Record<ResourceId, number>>,
} as const;

/** Waren, die in den erschlossenen Regionen begehrt sind. */
export const REGION_WANTS: Record<RegionId, readonly ResourceId[]> = {
  green_valley: [],
  dark_forest: ['tools', 'bread', 'ale', 'iron'],
  mountains: ['food', 'meat', 'ale', 'cloth', 'leather'],
  fertile_plains: ['tools', 'planks', 'bricks', 'leather'],
  coast: ['cloth', 'planks', 'glass', 'iron'],
  desert: ['water', 'bread', 'leather', 'medicine', 'planks'],
  ruins: ['tools', 'books', 'medicine', 'ale'],
  northlands: ['bread', 'cloth', 'ale', 'weapons', 'grain'],
  magic_highlands: ['glass', 'books', 'jewelry', 'silver', 'copper'],
};

/** Reisezeit-Faktor je Region (Entfernung zur Hauptstadt). */
export const REGION_DISTANCE: Record<RegionId, number> = {
  green_valley: 1, dark_forest: 0.75, mountains: 0.9, fertile_plains: 0.8, coast: 1, desert: 1.25, ruins: 1.3, northlands: 1.35, magic_highlands: 1.5,
};
export const KINGDOM_DISTANCE: Record<KingdomId, number> = { aldermark: 0.8, veyra: 1, thornwall: 0.95, sunhold: 1.3, frostgard: 1.35 };

export const MERCHANT_NAMES: readonly { name: string; age: AgeIndex }[] = [
  { name: 'Hausierer Tilo', age: 1 }, { name: 'Kräuterfrau Mechthild', age: 1 }, { name: 'Kesselflicker Jobst', age: 1 },
  { name: 'Krämerin Ilsebill', age: 1 }, { name: 'Bruder Anselm vom Bergkloster', age: 1 }, { name: 'Pferdehändler Wendel', age: 1 },
  { name: 'Tuchhändlerin Rosamund', age: 2 }, { name: 'Flößer Hinnerk', age: 2 }, { name: 'Erzhändler Grimbert', age: 2 },
  { name: 'Kapitänin Livia Moretti', age: 3 }, { name: 'Karawanenführer Yusuf', age: 3 }, { name: 'Gewürzhändler Balthasar', age: 3 },
  { name: 'Kontorherrin Agneta Fugger', age: 4 }, { name: 'Juwelier Salomon von Sunhold', age: 4 },
  { name: 'Magister Quirin, Händler für Absonderliches', age: 5 }, { name: 'Die verschleierte Händlerin', age: 5 },
];

export const CONTRACT_CLIENTS: readonly { name: string; age: AgeIndex }[] = [
  { name: 'Müllerin Gerlinde', age: 1 }, { name: 'Dorfschulze Ruprecht', age: 1 }, { name: 'Abtei Sankt Morwen', age: 1 },
  { name: 'Fährmeister Oswin', age: 1 }, { name: 'Wirt „Zum Roten Eber“', age: 1 }, { name: 'Zunftmeisterin Adelgund', age: 2 },
  { name: 'Burgherr von Falkenstein', age: 2 }, { name: 'Baumeister Hartwig', age: 2 }, { name: 'Freie Stadt Lindau am See', age: 3 },
  { name: 'Reederei Silberanker', age: 3 }, { name: 'Gräfin Isolde von Rabenau', age: 3 }, { name: 'Orden der Morgenröte', age: 4 },
  { name: 'Hofmarschall zu Hohenfels', age: 4 }, { name: 'Akademie der Sterndeuter', age: 5 }, { name: 'Kaiserlicher Hoflieferant Valerius', age: 5 },
];
