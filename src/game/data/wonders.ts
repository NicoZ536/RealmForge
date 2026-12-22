import type { Cost, Effect, WonderDef, WonderId } from '../types';

export const WONDERS: readonly WonderDef[] = [
  {
    id: 'lighthouse', name: 'Der Ewige Leuchtturm',
    description: 'Ein Licht, das jede Karawane und jedes Schiff nach Hause führt, selbst durch Nebel, Sturm und Zeit.',
    requires: [],
    stages: [
      { name: 'Fundament im Fels', time: 7200, cost: { stone: 70000, bricks: 14000, marble: 1000, gold: 180000 }, effects: [{ mod: 'trade.capacity', add: 0.2 }, { mod: 'trade.sell', add: 0.05 }] },
      { name: 'Der weiße Schaft', time: 10800, cost: { stone: 100000, marble: 2200, iron: 9000, gold: 350000 }, effects: [{ mod: 'trade.routes', add: 1 }, { mod: 'expedition.speed', add: 0.15 }] },
      { name: 'Die Kristalllinse', time: 14400, cost: { glass: 12000, copper: 9000, crystals: 120, gold: 600000 }, effects: [{ mod: 'research.speed', add: 0.15 }, { mod: 'expedition.loot', add: 0.15 }] },
      { name: 'Das nie verlöschende Feuer', time: 21600, cost: { coal: 30000, marble: 5000, gold_bars: 900, essence: 90, gold: 1500000 }, effects: [{ mod: 'prod.res.gold', add: 0.25 }, { mod: 'trade.sell', add: 0.15 }] },
      { name: 'Stern der Meere', time: 28800, cost: { marble: 10000, jewelry: 250, crystals: 600, artifacts: 80, gold: 4000000 }, effects: [{ mod: 'trade.routes', add: 2 }, { mod: 'trade.capacity', add: 0.5 }, { mod: 'offline.cap', add: 2 }] },
    ],
  },
  {
    id: 'sky_cathedral', name: 'Die Himmelskathedrale',
    description: 'Ihre Türme beginnen dort, wo andere enden. An klaren Tagen wirft sie ihren Schatten über drei Provinzen.',
    requires: [{ metric: 'building.count.cathedral', min: 1 }],
    stages: [
      { name: 'Krypta der Könige', time: 7200, cost: { stone: 80000, bricks: 18000, marble: 1200, gold: 200000 }, effects: [{ mod: 'happiness.flat', add: 3 }, { mod: 'pop.cap', add: 0.05 }] },
      { name: 'Der Säulenwald', time: 10800, cost: { planks: 24000, marble: 2600, silver: 500, gold: 400000 }, effects: [{ mod: 'happiness.religion', add: 3 }, { mod: 'tax.income', add: 0.12 }] },
      { name: 'Schwebende Gewölbe', time: 14400, cost: { glass: 13000, silver: 900, crystals: 150, gold: 700000 }, effects: [{ mod: 'pop.cap', add: 0.1 }, { mod: 'worker.efficiency', add: 0.08 }] },
      { name: 'Glocken aus Himmelssilber', time: 21600, cost: { copper: 16000, silver: 1800, gold_bars: 1000, gold: 1600000 }, effects: [{ mod: 'happiness.flat', add: 5 }, { mod: 'research.speed', add: 0.15 }] },
      { name: 'Krone der Wolken', time: 28800, cost: { marble: 12000, gems: 900, jewelry: 300, essence: 250, gold: 4500000 }, effects: [{ mod: 'pop.cap', add: 0.2 }, { mod: 'legacy.gain', add: 0.25 }] },
    ],
  },
  {
    id: 'world_tree', name: 'Der Weltenbaum',
    description: 'Aus einem Samen, älter als die Reiche der Menschen, wächst ein Baum, der das ganze Land nährt.',
    requires: [{ metric: 'building.count.magetower', min: 1 }],
    stages: [
      { name: 'Der schlafende Same', time: 7200, cost: { water: 90000, rare_herbs: 500, essence: 40, gold: 220000 }, effects: [{ mod: 'prod.cat.production', add: 0.12 }] },
      { name: 'Wurzeln im Tal', time: 10800, cost: { clay: 90000, rare_herbs: 1000, essence: 90, gold: 420000 }, effects: [{ mod: 'storage.all', add: 0.15 }, { mod: 'prod.building.farm', add: 0.3 }] },
      { name: 'Stamm der Zeitalter', time: 14400, cost: { wood: 110000, crystals: 160, essence: 140, gold: 750000 }, effects: [{ mod: 'prod.all', add: 0.12 }, { mod: 'build.speed', add: 0.1 }] },
      { name: 'Das leuchtende Blütendach', time: 21600, cost: { rare_herbs: 2200, medicine: 5000, essence: 320, gold: 1700000 }, effects: [{ mod: 'pop.growth', add: 0.5 }, { mod: 'happiness.health', add: 4 }, { mod: 'worker.efficiency', add: 0.1 }] },
      { name: 'Herz der Welt', time: 28800, cost: { crystals: 800, gems: 800, essence: 800, artifacts: 120, gold: 5000000 }, effects: [{ mod: 'prod.all', add: 0.25 }, { mod: 'gather.all', add: 1 }, { mod: 'offline.cap', add: 2 }] },
    ],
  },
];

export const WONDER_MAP = Object.fromEntries(WONDERS.map((t) => [t.id, t])) as Record<WonderId, WonderDef>;
export const WONDER_IDS: readonly WonderId[] = ['lighthouse', 'sky_cathedral', 'world_tree'];

/** Endloses Ruhmesprojekt des Goldenen Zeitalters. */
export const GLORY: { cost: Cost; growth: number; effectsPerLevel: Effect[] } = {
  cost: { gold: 5_000_000, marble: 3000, jewelry: 120, crystals: 250 },
  growth: 1.35,
  effectsPerLevel: [{ mod: 'prod.all', add: 0.02 }],
};
