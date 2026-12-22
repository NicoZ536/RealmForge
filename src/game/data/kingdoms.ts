import type { KingdomDef, KingdomId } from '../types';

export const KINGDOMS: readonly KingdomDef[] = [
  {
    id: 'aldermark', name: 'Aldermark', ruler: 'Königin Adelheid II.', temperament: 'Besonnen und wortgetreu', age: 3,
    description: 'Seit acht Generationen regiert das Haus der Löwen über Kornkammern und ehrwürdige Burgen. Wer hier sein Wort gibt, hält es.',
    requires: [{ metric: 'building.count.embassy', min: 1 }],
    power: 700,
    buys: ['bread', 'cloth', 'tools', 'books', 'glass'], sells: ['grain', 'meat', 'hides', 'leather'], likes: ['books', 'bread', 'ale', 'marble'],
    treatyEffects: [{ mod: 'trade.sell', add: 0.05 }, { mod: 'pop.growth', add: 0.15 }],
    allianceEffects: [{ mod: 'prod.cat.production', add: 0.1 }, { mod: 'happiness.flat', add: 3 }],
    crest: { bg: '#8c2f39', fg: '#f2c14e', symbol: 'lion' },
  },
  {
    id: 'veyra', name: 'Veyra', ruler: 'Dogin Serafina Moro', temperament: 'Geschäftstüchtig und charmant', age: 3,
    description: 'Eine Seerepublik auf tausend Pfählen, deren Flotte jede Küste kennt. In Veyra ist alles käuflich, nur kein schlechter Ruf.',
    requires: [{ metric: 'building.count.embassy', min: 1 }, { metric: 'counter.traded.gold', min: 6000 }],
    power: 550,
    buys: ['cloth', 'leather', 'planks', 'medicine', 'jewelry', 'brocade'], sells: ['sand', 'fiber', 'copper', 'ale'], likes: ['glass', 'cloth', 'gems', 'jewelry'],
    treatyEffects: [{ mod: 'trade.capacity', add: 0.2 }, { mod: 'trade.buy', add: 0.05 }],
    allianceEffects: [{ mod: 'trade.routes', add: 1 }, { mod: 'trade.sell', add: 0.08 }],
    crest: { bg: '#1f6f8b', fg: '#e8f1f2', symbol: 'ship' },
  },
  {
    id: 'thornwall', name: 'Thornwall', ruler: 'Fürst Rurik Dornfaust', temperament: 'Stolz und leicht reizbar', age: 3,
    description: 'Im Fürstentum hinter Dornenhecken und schwarzen Mauern zählt nur, wer sich behaupten kann. Thornwall fordert viel und achtet Stärke.',
    requires: [{ metric: 'building.level.embassy', min: 2 }, { metric: 'region.claimed', min: 2 }],
    power: 900,
    buys: ['weapons', 'iron', 'meat', 'ale', 'leather'], sells: ['iron_ore', 'coal', 'stone', 'marble'], likes: ['weapons', 'ale', 'meat', 'iron'],
    treatyEffects: [{ mod: 'prod.building.mine', add: 0.15 }, { mod: 'military.defense', add: 0.08 }],
    allianceEffects: [{ mod: 'military.attack', add: 0.15 }, { mod: 'security.flat', add: 40 }],
    crest: { bg: '#3d405b', fg: '#81b29a', symbol: 'thorn' },
  },
  {
    id: 'sunhold', name: 'Sunhold', ruler: 'Sonnenkönigin Nadira', temperament: 'Prachtliebend und gelehrt', age: 4,
    description: 'Unter goldenen Kuppeln messen Sterndeuter den Lauf der Welt. Sunhold öffnet seine Tore nur jenen, die Kunst und Wissen ehren.',
    requires: [{ metric: 'building.level.embassy', min: 3 }, { metric: 'tech.total', min: 30 }],
    power: 1300,
    buys: ['marble', 'medicine', 'books', 'cloth', 'rare_herbs', 'regalia'], sells: ['glass', 'gems', 'gold_ore', 'copper_ore'], likes: ['medicine', 'jewelry', 'marble', 'rare_herbs'],
    treatyEffects: [{ mod: 'research.speed', add: 0.08 }, { mod: 'prod.res.glass', add: 0.2 }],
    allianceEffects: [{ mod: 'research.speed', add: 0.12 }, { mod: 'prod.res.gems', add: 0.25 }, { mod: 'happiness.health', add: 2 }],
    crest: { bg: '#d98324', fg: '#fff3d6', symbol: 'sun' },
  },
  {
    id: 'frostgard', name: 'Frostgard', ruler: 'Jarl Hrodgar Eisbart', temperament: 'Rau, aber herzlich', age: 4,
    description: 'Wo der Winter neun Monate dauert, wärmen lange Tafeln und längere Geschichten. Ein Freund in Frostgard ist ein Freund fürs Leben.',
    requires: [{ metric: 'building.level.embassy', min: 4 }, { metric: 'region.claimed', min: 4 }],
    power: 1100,
    buys: ['bread', 'cloth', 'planks', 'grain', 'tools'], sells: ['hides', 'silver_ore', 'silver', 'leather'], likes: ['ale', 'cloth', 'weapons', 'gold_bars'],
    treatyEffects: [{ mod: 'prod.res.silver', add: 0.15 }, { mod: 'military.upkeep', add: -0.1 }],
    allianceEffects: [{ mod: 'expedition.loot', add: 0.2 }, { mod: 'build.speed', add: 0.12 }],
    crest: { bg: '#4a6fa5', fg: '#f4fbff', symbol: 'snow' },
  },
];

export const KINGDOM_MAP = Object.fromEntries(KINGDOMS.map((t) => [t.id, t])) as Record<KingdomId, KingdomDef>;
export const KINGDOM_IDS: readonly KingdomId[] = ['aldermark', 'veyra', 'thornwall', 'sunhold', 'frostgard'];
