import type { Cost, Effect, WonderDef, WonderId } from '../types';

export const WONDERS: readonly WonderDef[] = [
  {
    id: 'lighthouse', name: 'Der Ewige Leuchtturm',
    description: 'Ein Licht, das jede Karawane und jedes Schiff nach Hause führt, selbst durch Nebel, Sturm und Zeit.',
    requires: [],
    stages: [
      { name: 'Fundament im Fels', time: 36000, cost: { stone: 410000, bricks: 81000, marble: 5800, gold: 630000 }, effects: [{ mod: 'trade.capacity', add: 0.2 }, { mod: 'trade.sell', add: 0.05 }] },
      { name: 'Der weiße Schaft', time: 54000, cost: { stone: 580000, marble: 13000, iron: 52000, gold: 1200000 }, effects: [{ mod: 'trade.routes', add: 1 }, { mod: 'expedition.speed', add: 0.15 }] },
      { name: 'Die Kristalllinse', time: 72000, cost: { glass: 70000, copper: 52000, crystals: 700, gold: 2100000 }, effects: [{ mod: 'research.speed', add: 0.15 }, { mod: 'expedition.loot', add: 0.15 }] },
      { name: 'Das nie verlöschende Feuer', time: 110000, cost: { coal: 170000, marble: 29000, gold_bars: 5200, essence: 520, gold: 5200000 }, effects: [{ mod: 'prod.res.gold', add: 0.25 }, { mod: 'trade.sell', add: 0.15 }] },
      { name: 'Stern der Meere', time: 140000, cost: { marble: 58000, jewelry: 1400, crystals: 3500, artifacts: 460, gold: 14000000 }, effects: [{ mod: 'trade.routes', add: 2 }, { mod: 'trade.capacity', add: 0.5 }, { mod: 'offline.cap', add: 2 }] },
    ],
  },
  {
    id: 'sky_cathedral', name: 'Die Himmelskathedrale',
    description: 'Ihre Türme beginnen dort, wo andere enden. An klaren Tagen wirft sie ihren Schatten über drei Provinzen.',
    requires: [{ metric: 'building.count.cathedral', min: 1 }],
    stages: [
      { name: 'Krypta der Könige', time: 36000, cost: { stone: 460000, bricks: 100000, marble: 7000, gold: 700000 }, effects: [{ mod: 'happiness.flat', add: 3 }, { mod: 'pop.cap', add: 0.05 }] },
      { name: 'Der Säulenwald', time: 54000, cost: { planks: 140000, marble: 15000, silver: 2900, gold: 1400000 }, effects: [{ mod: 'happiness.religion', add: 3 }, { mod: 'tax.income', add: 0.12 }] },
      { name: 'Schwebende Gewölbe', time: 72000, cost: { glass: 75000, silver: 5200, crystals: 870, gold: 2400000 }, effects: [{ mod: 'pop.cap', add: 0.1 }, { mod: 'worker.efficiency', add: 0.08 }] },
      { name: 'Glocken aus Himmelssilber', time: 110000, cost: { copper: 93000, silver: 10000, gold_bars: 5800, gold: 5600000 }, effects: [{ mod: 'happiness.flat', add: 5 }, { mod: 'research.speed', add: 0.15 }] },
      { name: 'Krone der Wolken', time: 140000, cost: { marble: 70000, gems: 5200, jewelry: 1700, essence: 1400, gold: 16000000 }, effects: [{ mod: 'pop.cap', add: 0.2 }, { mod: 'legacy.gain', add: 0.25 }] },
    ],
  },
  {
    id: 'world_tree', name: 'Der Weltenbaum',
    description: 'Aus einem Samen, älter als die Reiche der Menschen, wächst ein Baum, der das ganze Land nährt.',
    requires: [{ metric: 'building.count.magetower', min: 1 }],
    stages: [
      { name: 'Der schlafende Same', time: 36000, cost: { water: 520000, rare_herbs: 2900, essence: 230, gold: 770000 }, effects: [{ mod: 'prod.cat.production', add: 0.12 }] },
      { name: 'Wurzeln im Tal', time: 54000, cost: { clay: 520000, rare_herbs: 5800, essence: 520, gold: 1500000 }, effects: [{ mod: 'storage.all', add: 0.15 }, { mod: 'prod.building.farm', add: 0.3 }] },
      { name: 'Stamm der Zeitalter', time: 72000, cost: { wood: 640000, crystals: 930, essence: 810, gold: 2600000 }, effects: [{ mod: 'prod.all', add: 0.12 }, { mod: 'build.speed', add: 0.1 }] },
      { name: 'Das leuchtende Blütendach', time: 110000, cost: { rare_herbs: 13000, medicine: 29000, essence: 1900, gold: 6000000 }, effects: [{ mod: 'pop.growth', add: 0.5 }, { mod: 'happiness.health', add: 4 }, { mod: 'worker.efficiency', add: 0.1 }] },
      { name: 'Herz der Welt', time: 140000, cost: { crystals: 4600, gems: 4600, essence: 4600, artifacts: 700, gold: 18000000 }, effects: [{ mod: 'prod.all', add: 0.25 }, { mod: 'gather.all', add: 1 }, { mod: 'offline.cap', add: 2 }] },
    ],
  },
];

export const WONDER_MAP = Object.fromEntries(WONDERS.map((t) => [t.id, t])) as Record<WonderId, WonderDef>;
export const WONDER_IDS: readonly WonderId[] = ['lighthouse', 'sky_cathedral', 'world_tree'];

/** Endloses Ruhmesprojekt des Goldenen Zeitalters. */
export const GLORY: { cost: Cost; growth: number; effectsPerLevel: Effect[] } = {
  cost: { gold: 5_000_000, marble: 3000, crystals: 250, brocade: 120, regalia: 25 },
  growth: 1.35,
  effectsPerLevel: [{ mod: 'prod.all', add: 0.02 }],
};
