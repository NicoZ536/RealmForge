import type { HeritageDef, PerkDef } from '../types';

/**
 * Vermächtnisse. `effectsPerRank` wirken dauerhaft; `start` gilt je Rang sofort beim Kauf und
 * erneut bei jeder Gründung. Bei `start.techs` schaltet Rang n die n-te Technologie der Liste frei.
 */
export const PERKS: readonly PerkDef[] = [
  { id: 'heir_labour', name: 'Erbe der Arbeit', description: 'Fleiß liegt deiner Familie im Blut. Alle Betriebe stellen mehr her.', maxRank: 10, cost: 2, costGrowth: 1.3, effectsPerRank: [{ mod: 'prod.all', add: 0.2 }] },
  { id: 'full_coffers', name: 'Gefüllte Truhen', description: 'Die Ahnen haben vorgesorgt: Du beginnst mit Vorräten und etwas mehr Lagerraum.', maxRank: 5, cost: 1, costGrowth: 1.6, effectsPerRank: [{ mod: 'storage.all', add: 0.1 }], start: { resources: { wood: 120, stone: 100, food: 80, gold: 120, clay: 40, planks: 40, bricks: 30 } } },
  { id: 'master_plans', name: 'Pläne der Baumeister', description: 'Vergilbte Pergamente zeigen, wie man mit weniger Material auskommt.', maxRank: 5, cost: 2, costGrowth: 1.55, effectsPerRank: [{ mod: 'build.cost', add: -0.05 }] },
  { id: 'nimble_hands', name: 'Flinke Gesellen', description: 'Deine Bautrupps kennen jeden Handgriff und jede Abkürzung.', maxRank: 6, cost: 2, costGrowth: 1.3, effectsPerRank: [{ mod: 'build.speed', add: 0.25 }] },
  { id: 'second_crew', name: 'Eine Kelle mehr', description: 'Ein weiterer Bautrupp schwört deinem Haus die Treue.', maxRank: 2, cost: 12, costGrowth: 2.5, requires: 'nimble_hands', effectsPerRank: [{ mod: 'build.slots', add: 1 }] },
  { id: 'old_library', name: 'Bibliothek der Ahnen', description: 'Randnotizen kluger Vorfahren beschleunigen jede Forschung.', maxRank: 8, cost: 2, costGrowth: 1.3, effectsPerRank: [{ mod: 'research.speed', add: 0.25 }] },
  { id: 'handed_down', name: 'Überliefertes Wissen', description: 'Was einmal erforscht wurde, geht nicht verloren: Du beginnst mit Flachsanbau, dann auch mit Köhlerei, Kupferbergbau und Schafzucht.', maxRank: 4, cost: 3, costGrowth: 1.5, requires: 'old_library', effectsPerRank: [], start: { techs: ['flax', 'charcoal', 'copper_mining', 'sheep_breeding'] } },
  { id: 'loyal_families', name: 'Treue Familien', description: 'Alte Weggefährten folgen dir ins neue Tal und rücken gern etwas zusammen.', maxRank: 6, cost: 2, costGrowth: 1.45, effectsPerRank: [{ mod: 'pop.cap', add: 0.05 }], start: { population: 1 } },
  { id: 'trade_seal', name: 'Siegel der Kaufleute', description: 'Ein Name, der in jedem Kontor Kredit hat.', maxRank: 6, cost: 2, costGrowth: 1.45, effectsPerRank: [{ mod: 'trade.sell', add: 0.04 }, { mod: 'trade.capacity', add: 0.1 }] },
  { id: 'night_watch', name: 'Wache am Kamin', description: 'Dein Reich arbeitet eine Stunde länger weiter, während du fort bist.', maxRank: 8, cost: 1, costGrowth: 1.5, effectsPerRank: [{ mod: 'offline.cap', add: 1 }] },
  { id: 'grandfathers_axe', name: 'Großvaters Axt', description: 'Dreimal der Stiel erneuert, zweimal die Klinge, und immer noch die beste.', maxRank: 5, cost: 1, costGrowth: 1.5, effectsPerRank: [{ mod: 'gather.all', add: 0.2 }, { mod: 'gather.critPower', add: 0.1 }] },
  { id: 'deep_cellars', name: 'Tiefe Gewölbe', description: 'Unter jedem Haus liegt ein Keller, unter jedem Keller noch einer.', maxRank: 6, cost: 2, costGrowth: 1.4, effectsPerRank: [{ mod: 'storage.all', add: 0.15 }] },
  { id: 'fair_wages', name: 'Goldene Buchführung', description: 'Sorgsam geführte Bücher senken Löhne und Unterhalt.', maxRank: 5, cost: 2, costGrowth: 1.45, effectsPerRank: [{ mod: 'wages', add: -0.05 }, { mod: 'upkeep', add: -0.05 }] },
  { id: 'beloved_house', name: 'Geliebtes Herrscherhaus', description: 'Man erzählt den Kindern gern von deiner Familie.', maxRank: 5, cost: 3, costGrowth: 1.5, effectsPerRank: [{ mod: 'happiness.flat', add: 1.5 }] },
  { id: 'old_friends', name: 'Alte Freundschaften', description: 'Briefe mit deinem Wappen werden an fremden Höfen zuerst geöffnet.', maxRank: 5, cost: 2, costGrowth: 1.4, effectsPerRank: [{ mod: 'diplomacy.gain', add: 0.12 }, { mod: 'expedition.loot', add: 0.05 }] },
  { id: 'veteran_guard', name: 'Garde der Veteranen', description: 'Narben, Geschichten und ein sicherer Schwertarm.', maxRank: 6, cost: 2, costGrowth: 1.45, effectsPerRank: [{ mod: 'military.attack', add: 0.06 }, { mod: 'military.defense', add: 0.06 }] },
  { id: 'stewards_oath', name: 'Eid der Vögte', description: 'Erfahrene Vögte verteilen freie Bewohner vom ersten Tag an selbst auf offene Arbeitsplätze.', maxRank: 1, cost: 5, costGrowth: 1, effectsPerRank: [{ mod: 'feature.autoAssign', add: 1 }] },
  { id: 'eternal_chronicle', name: 'Ewige Chronik', description: 'Jede Heldentat wird aufgeschrieben. Künftige Dynastien hinterlassen mehr Vermächtnispunkte.', maxRank: 6, cost: 4, costGrowth: 1.5, effectsPerRank: [{ mod: 'legacy.gain', add: 0.06 }] },
];
export const PERK_MAP: Record<string, PerkDef | undefined> = Object.fromEntries(PERKS.map((t) => [t.id, t]));

export const HERITAGES: readonly HeritageDef[] = [
  { id: 'pioneers', name: 'Blut der Pioniere', description: 'Deine Vorfahren rodeten den ersten Acker mit bloßen Händen.', effects: [{ mod: 'gather.all', add: 0.75 }, { mod: 'prod.cat.production', add: 0.12 }] },
  { id: 'merchant_princes', name: 'Haus der Handelsfürsten', description: 'In deiner Familie lernt man das Feilschen vor dem Laufen.', effects: [{ mod: 'trade.sell', add: 0.12 }, { mod: 'trade.capacity', add: 0.35 }, { mod: 'trade.routes', add: 1 }] },
  { id: 'scholars', name: 'Linie der Gelehrten', description: 'Neben jeder Wiege stand ein Bücherregal.', effects: [{ mod: 'research.speed', add: 0.25 }, { mod: 'research.queue', add: 1 }] },
  { id: 'master_builders', name: 'Zunft der Dombaumeister', description: 'Was deine Ahnen errichteten, steht noch heute.', effects: [{ mod: 'build.speed', add: 0.25 }, { mod: 'build.cost', add: -0.08 }] },
  { id: 'smith_kings', name: 'Schmiedekönige', description: 'Ein Hammer im Wappen und Ruß unter den Fingernägeln.', effects: [{ mod: 'prod.cat.processing', add: 0.18 }, { mod: 'input.all', add: -0.08 }] },
  { id: 'peoples_crown', name: 'Krone des Volkes', description: 'Vom Volk gewählt, vom Volk geliebt.', effects: [{ mod: 'happiness.flat', add: 5 }, { mod: 'pop.cap', add: 0.1 }, { mod: 'pop.growth', add: 0.25 }] },
  { id: 'dragon_banner', name: 'Unter dem Drachenbanner', description: 'Wo dieses Banner weht, senken Feinde die Speere.', effects: [{ mod: 'military.attack', add: 0.2 }, { mod: 'military.defense', add: 0.2 }, { mod: 'expedition.loot', add: 0.25 }] },
  { id: 'moonborn', name: 'Kinder des Mondes', description: 'In stillen Nächten arbeitet das Glück für dich.', effects: [{ mod: 'offline.cap', add: 3 }, { mod: 'event.luck', add: 0.15 }, { mod: 'prod.cat.special', add: 0.25 }] },
];
export const HERITAGE_MAP: Record<string, HeritageDef | undefined> = Object.fromEntries(HERITAGES.map((t) => [t.id, t]));
