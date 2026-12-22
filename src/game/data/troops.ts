import type { Effect, ExpeditionDef, Requirement, TroopDef, TroopId } from '../types';

const tech = (id: string): Requirement[] => [{ metric: `tech.${id}`, min: 1 }];
const fx = (...list: [string, number][]): Effect[] => list.map(([mod, add]) => ({ mod, add }));

/**
 * Konter: Speerträger → Ritter → Bogenschützen → Speerträger.
 * Kampfmagier brechen Ritter, die Miliz überrennt Kampfmagier.
 */
export const TROOPS: readonly TroopDef[] = [
  {
    id: 'militia', name: 'Miliz', age: 2, attack: 3, defense: 4, supply: 0.3, trainTime: 20, strongVs: 'battlemage',
    description: 'Bauern mit Mistgabeln und Bäcker mit Nudelhölzern. Kein Zauberer kann auf so viele wütende Nachbarn zugleich zielen.',
    cost: { food: 50, wood: 20, gold: 35 },
  },
  {
    id: 'spearman', name: 'Speerträger', age: 2, requires: tech('formation_training'), attack: 6, defense: 9, supply: 0.45, trainTime: 45, strongVs: 'knight',
    description: 'Schulter an Schulter, Schild an Schild. Vor einem Wald aus Speerspitzen scheut jedes Pferd.',
    cost: { food: 80, planks: 12, iron: 6, gold: 110 },
  },
  {
    id: 'archer', name: 'Bogenschützen', age: 2, requires: tech('archery'), attack: 10, defense: 5, supply: 0.45, trainTime: 60, strongVs: 'spearman',
    description: 'Sie schießen, bevor man ihre Gesichter erkennt. Langsame Schildreihen sind ihr liebstes Ziel.',
    cost: { food: 80, planks: 20, leather: 5, gold: 140 },
  },
  {
    id: 'knight', name: 'Ritter', age: 4, requires: tech('chivalry'), attack: 18, defense: 14, supply: 0.8, trainTime: 150, strongVs: 'archer',
    description: 'Stahl, Ehre und eine halbe Tonne Pferd. Bogenschützen bleibt genau ein Schuss, dann wird es laut.',
    cost: { food: 250, weapons: 4, leather: 12, iron: 20, gold: 800 },
  },
  {
    id: 'battlemage', name: 'Kampfmagier', age: 5, requires: tech('battle_magic'), attack: 36, defense: 18, supply: 1, trainTime: 300, strongVs: 'knight',
    description: 'Ihre Funken suchen sich das Metall von allein. Ritter erkennt man danach am Glühen.',
    cost: { food: 600, books: 8, cloth: 40, gems: 1, gold: 9000 },
  },
];

export const TROOP_MAP = Object.fromEntries(TROOPS.map((t) => [t.id, t])) as Record<TroopId, TroopDef>;
export const TROOP_IDS: readonly TroopId[] = ['militia', 'spearman', 'archer', 'knight', 'battlemage'];

export const EXPEDITIONS: readonly ExpeditionDef[] = [
  // ── Mittelalter ──
  {
    id: 'wolf_hunt', name: 'Wölfe am Waldrand', illustration: 'battle', age: 2, region: 'green_valley', repeatable: true, duration: 240,
    description: 'Drei Nächte lang fehlte je ein Schaf, in der vierten fehlte der Hund. Das Rudel ist hungrig und klug, aber es hat noch nie eine Laterne gesehen, hinter der jemand steht.',
    supplies: { food: 80 }, enemy: { militia: 6 }, enemyQuality: 0.9,
    reward: { minutes: [{ res: 'food', minutes: 2, floor: 90 }], resources: { hides: 25, gold: 60 }, xp: 25 },
  },
  {
    id: 'bandit_camp', name: 'Räuberlager am Hohlweg', illustration: 'bandits', age: 2, region: 'dark_forest', repeatable: true, duration: 480,
    description: 'Wo der Weg am schmalsten ist, wird er am teuersten. Eine Bande hat sich zwischen den Wurzeln eingegraben und lebt von dem, was andere auf ihren Wagen hatten.',
    supplies: { food: 160 }, enemy: { militia: 8, archer: 3 }, enemyQuality: 1,
    reward: { minutes: [{ res: 'gold', minutes: 4, floor: 220 }, { res: 'planks', minutes: 3, floor: 60 }], resources: { leather: 12 }, xp: 60 },
  },
  {
    id: 'grain_escort', name: 'Geleit für die Kornwagen', illustration: 'caravan', age: 2, region: 'fertile_plains', repeatable: true, duration: 600,
    description: 'Zwölf Wagen, vierundzwanzig Ochsen und eine Ebene ohne jede Deckung. Die Plünderer reiten schon seit dem Morgen am Horizont mit.',
    supplies: { food: 220, water: 120 }, enemy: { militia: 9, spearman: 5 }, enemyQuality: 0.95,
    reward: { minutes: [{ res: 'grain', minutes: 5, floor: 260 }, { res: 'gold', minutes: 3, floor: 180 }], resources: { bread: 40 }, xp: 75 },
  },
  {
    id: 'false_toll', name: 'Die Zöllner ohne König', illustration: 'bandits', age: 2, region: 'mountains', repeatable: false, duration: 900,
    description: 'Am Pass steht ein Schlagbaum, daneben hängt ein gefälschtes Siegel, und dahinter wartet eine Mannschaft, die erstaunlich gut bewaffnet ist. Wer nicht zahlt, geht zu Fuß weiter. Barfuß.',
    supplies: { food: 300, planks: 30 }, enemy: { militia: 6, spearman: 6, archer: 2 }, enemyQuality: 1.05,
    reward: { resources: { gold: 900, iron: 70, tools: 15 }, xp: 180, effects: { name: 'Freier Pass', effects: fx(['trade.sell', 0.05], ['prod.cat.production', 0.08]), duration: 3600 } },
  },
  // ── Handelszeitalter ──
  {
    id: 'smugglers_cove', name: 'Die Schmugglerbucht', illustration: 'ship', age: 3, region: 'coast', repeatable: true, duration: 900,
    description: 'Bei Neumond brennt in der Bucht ein einzelnes blaues Licht. Bei Ebbe erkennt man die Kisten, bei Flut die Bogenschützen auf den Felsen. Leider kommst du bei Flut.',
    supplies: { food: 600, planks: 80 }, enemy: { militia: 10, archer: 12, spearman: 4 }, enemyQuality: 1,
    reward: { minutes: [{ res: 'gold', minutes: 6, floor: 1200 }, { res: 'cloth', minutes: 4, floor: 70 }], resources: { ale: 60 }, xp: 220 },
  },
  {
    id: 'mist_torches', name: 'Fackeln im Nebelforst', illustration: 'battle', age: 3, region: 'dark_forest', repeatable: true, duration: 1080,
    description: 'Zwanzig Fackeln ziehen jede Nacht durch den Nebel, und keine Spur bleibt zurück. Der Hauptmann sagt: Geister. Der Fährtenleser sagt: Stiefel, Größe vierundvierzig.',
    supplies: { food: 700 }, enemy: { militia: 20, archer: 16 }, enemyQuality: 1,
    reward: { minutes: [{ res: 'wood', minutes: 6, floor: 900 }, { res: 'gold', minutes: 4, floor: 900 }], resources: { rare_herbs: 18, leather: 40 }, xp: 260 },
  },
  {
    id: 'robber_knight', name: 'Der Raubritter von Grauenfels', illustration: 'castle', age: 3, region: 'mountains', repeatable: false, duration: 1500,
    description: 'Kunrad von Grauenfels hat einen Turm, einen Titel und keinerlei Skrupel. Er bietet dir ein Duell an, sofern du allein kommst. Du bietest ihm ein Heer an, sofern er zu Hause ist.',
    supplies: { food: 1000, planks: 200, ale: 40 }, enemy: { spearman: 12, knight: 6 }, enemyQuality: 1.1,
    reward: { resources: { gold: 6500, weapons: 30, marble: 25, books: 10 }, xp: 700, effects: { name: 'Sichere Bergstraßen', effects: fx(['prod.building.mine', 0.15], ['tax.income', 0.08]), duration: 5400 } },
  },
  // ── Königreich ──
  {
    id: 'red_riders', name: 'Reiter im roten Sand', illustration: 'battle', age: 4, region: 'desert', repeatable: true, duration: 1500,
    description: 'Sie kommen mit der Abendsonne im Rücken, damit man sie erst sieht, wenn man sie schon hört. Ihr Anführer trägt einen Mantel aus den Bannern besiegter Karawanen.',
    supplies: { food: 2200, water: 2500 }, enemy: { archer: 14, knight: 16 }, enemyQuality: 1,
    reward: { minutes: [{ res: 'gold', minutes: 8, floor: 8000 }, { res: 'glass', minutes: 5, floor: 250 }], resources: { gems: 8 }, xp: 800 },
  },
  {
    id: 'lost_caravan', name: 'Die Karawane der Verlorenen', illustration: 'caravan', age: 4, region: 'desert', repeatable: false, duration: 2400,
    description: 'Vor dreißig Jahren verschwanden neunzig Kamele samt Brautschatz einer Prinzessin. Nun sind sie wieder da. Sie laufen im Kreis, und die Wächter an ihrer Seite werfen keinen Schatten.',
    supplies: { food: 3500, water: 4500, medicine: 20 }, enemy: { spearman: 20, knight: 12, battlemage: 3 }, enemyQuality: 1.1,
    reward: { resources: { gold: 55000, gems: 35, silver: 40, cloth: 600 }, xp: 2600, effects: { name: 'Dank der Wüstenprinzessin', effects: fx(['trade.sell', 0.08], ['diplomacy.gain', 0.15]), duration: 7200 } },
  },
  {
    id: 'frost_giants', name: 'Riesen am gefrorenen Fluss', illustration: 'battle', age: 4, region: 'northlands', repeatable: true, duration: 1800,
    description: 'Der Fluss ist die Grenze, sagen die Riesen. Im Winter ist der Fluss zugefroren, sagen die Riesen. Also gibt es im Winter keine Grenze. Dagegen lässt sich schlecht argumentieren, aber gut marschieren.',
    supplies: { food: 2800, ale: 120 }, enemy: { spearman: 30, knight: 18 }, enemyQuality: 1.05,
    reward: { minutes: [{ res: 'gold', minutes: 7, floor: 9000 }, { res: 'hides', minutes: 6, floor: 300 }], resources: { silver: 18, leather: 150 }, xp: 1000 },
  },
  {
    id: 'ice_dragon', name: 'Der Drache vom Eiszahn', illustration: 'dragon', age: 4, region: 'northlands', repeatable: false, duration: 3000,
    description: 'Er schläft seit den Tagen deiner Urgroßmutter, und um seinen Hort hat sich ein Kult aus Eiszauberern und abgehalfterten Rittern gebildet. Der Plan: leise hinein, leise hinaus. Der zweite Plan: alles, was du hast.',
    supplies: { food: 5000, ale: 200, medicine: 40 }, enemy: { knight: 10, battlemage: 12 }, enemyQuality: 1.4,
    reward: { resources: { gold: 90000, gold_bars: 30, gems: 45, silver: 80 }, xp: 5000, effects: { name: 'Drachenbezwinger', effects: fx(['happiness.flat', 6], ['military.attack', 0.1], ['prod.all', 0.06]), duration: 7200 } },
  },
  // ── Imperium ──
  {
    id: 'stone_guardians', name: 'Wächter aus Stein', illustration: 'discovery', age: 5, region: 'ruins', repeatable: true, duration: 2400,
    description: 'Tagsüber sind es Statuen. Nachts zählt man sie noch einmal und kommt auf eine andere Zahl. Hinter ihnen liegt eine Kammer, die seit tausend Jahren niemand gelüftet hat.',
    supplies: { food: 9000, tools: 80 }, enemy: { spearman: 50, battlemage: 22 }, enemyQuality: 1.3,
    reward: { minutes: [{ res: 'gold', minutes: 8, floor: 45000 }], resources: { artifacts: 4, books: 60, marble: 80 }, xp: 3500 },
  },
  {
    id: 'black_fleet', name: 'Die Schwarze Flotte', illustration: 'ship', age: 5, region: 'coast', repeatable: true, duration: 3000,
    description: 'Vierzehn Segel ohne Flagge kreuzen vor der Bernsteinküste. Ihre Kapitänin lässt ausrichten, dass sie gegen eine kleine Gebühr abdrehe. Die kleine Gebühr ist dein Hafen.',
    supplies: { food: 12000, planks: 3000 }, enemy: { archer: 90, knight: 50 }, enemyQuality: 1.35,
    reward: { minutes: [{ res: 'gold', minutes: 12, floor: 80000 }, { res: 'meat', minutes: 6, floor: 2500 }], resources: { gold_bars: 35, gems: 20, jewelry: 3 }, xp: 5000 },
  },
  {
    id: 'ash_circle', name: 'Der Zirkel der Asche', illustration: 'magic', age: 5, region: 'magic_highlands', repeatable: false, duration: 3600,
    description: 'Vierzig Magier haben geschworen, die Quellen des Hochlands auf einmal zu öffnen, um zu sehen, was geschieht. Die Gelehrten sind sich einig, was geschieht. Es gäbe danach keine Gelehrten mehr.',
    supplies: { food: 14000, medicine: 150, cloth: 800 }, enemy: { militia: 60, battlemage: 40 }, enemyQuality: 1.45,
    reward: { resources: { gold: 350000, crystals: 45, essence: 25, books: 300 }, xp: 16000, effects: { name: 'Gebändigte Quellen', effects: fx(['prod.res.essence', 0.2], ['prod.res.crystals', 0.2], ['research.speed', 0.1]), duration: 10800 } },
  },
  // ── Goldenes Zeitalter ──
  {
    id: 'last_horde', name: 'Die letzte Horde', illustration: 'battle', age: 6, region: 'northlands', repeatable: true, duration: 3600,
    description: 'Alle, die du je besiegt hast, haben Brüder, Cousins und ein langes Gedächtnis. Zum ersten Mal reiten sie gemeinsam. Zum letzten Mal, wenn es nach dir geht.',
    supplies: { food: 45000, ale: 3000, medicine: 250 }, enemy: { archer: 100, knight: 120, battlemage: 30 }, enemyQuality: 1.9,
    reward: { minutes: [{ res: 'gold', minutes: 15, floor: 600000 }], resources: { gold_bars: 150, jewelry: 15, silver: 200 }, xp: 22000 },
  },
  {
    id: 'mountain_king', name: 'Der König unter dem Berg', illustration: 'dynasty', age: 6, region: 'mountains', repeatable: false, duration: 5400,
    description: 'Er war der letzte Herrscher von Aelthar, und niemand hat ihm gesagt, dass sein Reich gefallen ist. In den Hallen unter dem Gebirge exerziert seine Garde bis heute. Er fordert keinen Kampf. Er fordert seine Krone zurück, und die trägst du.',
    supplies: { food: 60000, books: 600, medicine: 400 }, enemy: { spearman: 60, knight: 90, battlemage: 50 }, enemyQuality: 2.1,
    reward: { resources: { gold: 2500000, artifacts: 40, crystals: 120, essence: 80, jewelry: 40 }, xp: 90000, effects: { name: 'Zwei Kronen, ein Reich', effects: fx(['prod.all', 0.15], ['happiness.flat', 8], ['legacy.gain', 0.05]), duration: 14400 } },
  },
];

export const EXPEDITION_MAP: Record<string, ExpeditionDef | undefined> = Object.fromEntries(EXPEDITIONS.map((t) => [t.id, t]));
