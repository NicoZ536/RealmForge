import type { Effect, ModKey, TalentBranch, TalentDef } from '../types';

const e = (mod: ModKey, add: number): Effect => ({ mod, add });

const t = (
  branch: TalentBranch, id: string, name: string, row: number, maxRank: number, effectsPerRank: Effect[], description: string, requires?: string,
): TalentDef => ({ id, name, description, branch, row, maxRank, effectsPerRank, ...(requires ? { requires } : {}) });

export const TALENT_BRANCH_NAMES: Record<TalentBranch, string> = { diligence: 'Fleiß', prosperity: 'Wohlstand', wisdom: 'Weisheit' };
export const TALENT_BRANCH_TEXTS: Record<TalentBranch, string> = {
  diligence: 'Für Herrscher, die selbst mit anpacken: stärkeres Sammeln, Glückstreffer und Fleißrausch.',
  prosperity: 'Für Baumeister und Krämer: mehr Ertrag, größere Lager, bessere Geschäfte.',
  wisdom: 'Für Denker und Diplomaten: schnelle Forschung, treues Volk und ein Erbe, das bleibt.',
};

/** Pro Königreichslevel gibt es einen Punkt; ein Zweig allein kostet rund 30 Punkte. */
export const TALENTS: readonly TalentDef[] = [
  // ═════════ Fleiß ═════════
  t('diligence', 'strong_hands', 'Kräftige Hände', 0, 5, [e('gather.all', 0.15)],
    'Schwielen sind der Schmuck der Tüchtigen. Alles, was du selbst sammelst, bringt mehr ein.'),
  t('diligence', 'keen_eye', 'Geübter Blick', 1, 5, [e('gather.crit', 0.02)],
    'Du siehst die Maserung im Holz und den Riss im Stein. Glückstreffer gelingen häufiger.', 'strong_hands'),
  t('diligence', 'wood_and_stone', 'Axt und Hacke', 1, 4, [e('gather.wood', 0.2), e('gather.stone', 0.2), e('gather.clay', 0.2)],
    'Die groben Arbeiten liegen dir. Holz, Stein und Lehm gehen dir leichter von der Hand.', 'strong_hands'),
  t('diligence', 'master_strike', 'Meisterschlag', 2, 5, [e('gather.critPower', 0.2)],
    'Ein einziger Hieb, genau am richtigen Punkt. Glückstreffer fallen gewaltiger aus.', 'keen_eye'),
  t('diligence', 'golden_touch', 'Goldenes Händchen', 2, 4, [e('gather.gold', 0.25), e('gather.food', 0.2), e('gather.fiber', 0.2)],
    'Niemand kassiert so freundlich wie du. Abgaben, Beeren und Flachs füllen den Korb schneller.', 'wood_and_stone'),
  t('diligence', 'burning_zeal', 'Flammender Eifer', 3, 5, [e('gather.rush', 0.1)],
    'Einmal in Fahrt, bist du kaum zu bremsen. Der Fleißrausch füllt sich schneller und hält länger an.', 'master_strike'),
  t('diligence', 'shining_example', 'Leuchtendes Vorbild', 4, 3, [e('worker.efficiency', 0.04), e('gather.all', 0.2)],
    'Wenn die Krone selbst die Ärmel hochkrempelt, will niemand zurückstehen. Auch alle Arbeiter werden tüchtiger.', 'burning_zeal'),

  // ═════════ Wohlstand ═════════
  t('prosperity', 'rich_soil', 'Gesegnetes Land', 0, 5, [e('prod.cat.production', 0.04)],
    'Unter deiner Hand tragen Äcker, Wälder und Gruben reicher als anderswo.'),
  t('prosperity', 'skilled_trades', 'Goldener Boden', 1, 5, [e('prod.cat.processing', 0.04)],
    'Das Handwerk hat ihn, sagt man. Sägen, Öfen und Webstühle liefern mehr.', 'rich_soil'),
  t('prosperity', 'deep_cellars', 'Tiefe Keller', 1, 4, [e('storage.all', 0.07)],
    'Unter jedem Haus ein Gewölbe, unter jedem Gewölbe noch eins. Alle Lager fassen mehr.', 'rich_soil'),
  t('prosperity', 'haggler', 'Feilschkunst', 2, 5, [e('trade.sell', 0.025), e('trade.buy', 0.015)],
    'Yseult behauptet, sie habe dir alles beigebracht. Die Preise geben euch beiden recht.', 'deep_cellars'),
  t('prosperity', 'born_builder', 'Baumeisterblut', 2, 5, [e('build.speed', 0.06), e('build.cost', -0.015)],
    'Du siehst das fertige Haus schon, wenn noch die Schnur gespannt wird. Bauten werden schneller und günstiger.', 'skilled_trades'),
  t('prosperity', 'open_gates', 'Offene Tore', 3, 4, [e('pop.cap', 0.03), e('tax.income', 0.04)],
    'Es spricht sich herum, wo es sich gut lebt. Mehr Wohnraum, mehr Steuerzahler.', 'born_builder'),
  t('prosperity', 'golden_harvest', 'Blütezeit', 4, 3, [e('prod.all', 0.04)],
    'Alles greift ineinander: Mühle, Markt und Mine. Das ganze Reich produziert mehr.', 'open_gates'),

  // ═════════ Weisheit ═════════
  t('wisdom', 'curiosity', 'Wissbegier', 0, 5, [e('research.speed', 0.05)],
    'Warum? Und warum nicht? Deine Fragen halten die Gelehrten auf Trab, die Forschung geht rascher voran.'),
  t('wisdom', 'mentor', 'Geborener Lehrer', 1, 5, [e('xp.gain', 0.04), e('quest.reward', 0.03)],
    'Aus jeder Aufgabe lernst du etwas, und manchmal sogar das Volk. Mehr Erfahrung und bessere Belohnungen.', 'curiosity'),
  t('wisdom', 'kind_heart', 'Mildes Herz', 1, 4, [e('happiness.flat', 1)],
    'Du kennst die Namen der Kinder am Brunnen. Das Volk ist zufriedener.', 'curiosity'),
  t('wisdom', 'thrifty_scholar', 'Sparsame Gelehrte', 2, 4, [e('research.cost', -0.03)],
    'Pergament lässt sich zweimal beschreiben, Kerzen lassen sich halbieren. Forschung kostet weniger.', 'mentor'),
  t('wisdom', 'silver_tongue', 'Silberzunge', 2, 4, [e('diplomacy.gain', 0.08), e('event.luck', 0.03)],
    'Du findest Worte, wo andere nach dem Schwert greifen. Beziehungen wachsen schneller, Wagnisse glücken öfter.', 'kind_heart'),
  t('wisdom', 'strategist', 'Feldherrnkunst', 3, 5, [e('military.attack', 0.04), e('military.defense', 0.04), e('expedition.loot', 0.04)],
    'Schlachten werden am Kartentisch gewonnen. Deine Truppen kämpfen stärker und bringen reichere Beute heim.', 'silver_tongue'),
  t('wisdom', 'long_memory', 'Langes Gedächtnis', 4, 3, [e('legacy.gain', 0.05), e('offline.cap', 1)],
    'Was du begonnen hast, läuft auch ohne dich weiter. Mehr Vermächtnispunkte und je Rang eine Stunde mehr Offline-Fortschritt.', 'strategist'),
];

export const TALENT_MAP: Record<string, TalentDef | undefined> = Object.fromEntries(TALENTS.map((d) => [d.id, d]));
