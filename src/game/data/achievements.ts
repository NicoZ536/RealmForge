import type { AchievementDef, Effect, MetricKey, ModKey } from '../types';

const e = (mod: ModKey, add: number): Effect => ({ mod, add });

const a = (id: string, name: string, metric: MetricKey, tiers: number[], effectsPerTier: Effect[], description: string): AchievementDef =>
  ({ id, name, description, metric, tiers, effectsPerTier });

/** „lifetime.“ zählt über alle Dynastien hinweg; die Boni bleiben auch nach einem Dynastiewechsel. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ── Mit eigenen Händen ──
  a('hands_wood', 'Späne im Haar', 'lifetime.gathered.wood', [250, 5_000, 100_000, 2_000_000], [e('gather.wood', 0.1)], 'Schlage {n} Holz mit eigener Hand.'),
  a('hands_stone', 'Staub auf der Krone', 'lifetime.gathered.stone', [200, 4_000, 80_000, 1_500_000], [e('gather.stone', 0.1)], 'Brich {n} Stein mit eigener Hand.'),
  a('hands_food', 'Blaue Finger', 'lifetime.gathered.food', [200, 4_000, 80_000, 1_500_000], [e('gather.food', 0.1)], 'Pflücke Beeren für insgesamt {n} Nahrung.'),
  a('hands_gold', 'Von Tür zu Tür', 'lifetime.gathered.gold', [150, 5_000, 150_000, 4_000_000], [e('gather.gold', 0.1)], 'Sammle persönlich {n} Gold an Abgaben ein.'),
  a('taps', 'Keine Angst vor Schwielen', 'lifetime.taps', [250, 2_500, 12_000, 40_000], [e('gather.all', 0.05)], 'Packe {n} Mal selbst mit an.'),
  a('rushes', 'Wie im Rausch', 'lifetime.rushes', [5, 40, 200, 800], [e('gather.rush', 0.03)], 'Verfalle {n} Mal in den Fleißrausch.'),
  a('tools', 'Gutes Gerät', 'lifetime.toolUpgrades', [3, 20, 60, 150], [e('gather.crit', 0.01)], 'Verbessere {n} Mal eines deiner Werkzeuge.'),
  a('helper', 'Viele Hände, schnelles Ende', 'lifetime.helped', [25, 400, 2_500, 10_000], [e('build.speed', 0.01)], 'Hilf {n} Mal auf einer Baustelle mit.'),
  a('cheers', 'Hoch, hoch, hoch!', 'lifetime.cheered', [10, 100, 400, 1_500], [e('worker.efficiency', 0.005)], 'Feuere {n} Mal deine Arbeiter an.'),

  // ── Bauen und Wohnen ──
  a('builder', 'Stein auf Stein', 'lifetime.built', [10, 40, 120, 400], [e('build.speed', 0.02)], 'Errichte {n} Gebäude.'),
  a('upgrader', 'Noch ein Stockwerk', 'lifetime.upgraded', [10, 75, 300, 1_000], [e('build.cost', -0.005)], 'Baue {n} Mal ein Gebäude weiter aus.'),
  a('population', 'Es wird voll im Tal', 'pop', [25, 120, 450, 1_200, 3_000], [e('pop.cap', 0.01)], 'Beherberge {n} Bewohner.'),
  a('immigrants', 'Willkommen, willkommen', 'lifetime.immigrants', [60, 500, 3_000, 12_000], [e('pop.growth', 0.03)], 'Empfange {n} Neuankömmlinge am Tor.'),
  a('happiness', 'Lachen auf den Gassen', 'happiness', [65, 75, 85, 95], [e('happiness.flat', 0.5)], 'Erreiche eine Zufriedenheit von {n}.'),
  a('security', 'Ruhige Nächte', 'security', [30, 150, 800, 4_000], [e('military.defense', 0.01)], 'Bringe es auf {n} Sicherheit.'),
  a('festivals', 'Das nächste Fass, bitte', 'lifetime.festivals', [1, 8, 30, 100], [e('happiness.entertainment', 0.25)], 'Richte {n} Volksfeste aus.'),
  a('trainer', 'Lehrjahre sind keine Herrenjahre', 'lifetime.trained', [5, 20, 50, 120], [e('worker.efficiency', 0.01)], 'Schließe {n} Ausbildungen ab.'),

  // ── Wachsen und Wissen ──
  a('level', 'Ein Name mit Klang', 'level', [5, 12, 20, 30, 40], [e('xp.gain', 0.01)], 'Erreiche Königreichslevel {n}.'),
  a('ages', 'Zeitenwende', 'age', [2, 3, 4, 5, 6], [e('prod.all', 0.01)], 'Steige in einer Dynastie {n} Mal in ein neues Zeitalter auf.'),
  a('researcher', 'Licht in der Schreibstube', 'lifetime.researched', [5, 30, 90, 250], [e('research.speed', 0.02)], 'Schließe {n} Forschungen ab.'),
  a('scholar_king', 'Der gelehrte Thron', 'tech.total', [15, 35, 55, 75], [e('research.cost', -0.01)], 'Beherrsche {n} Technologien in einer Dynastie.'),
  a('quests', 'Ein Wort, ein Handschlag', 'lifetime.questsDone', [10, 50, 150, 500], [e('quest.reward', 0.03)], 'Schließe {n} Aufgaben ab.'),

  // ── Werkstätten ──
  a('make_planks', 'Der Duft von Harz', 'lifetime.produced.planks', [500, 10_000, 200_000, 3_000_000], [e('prod.res.planks', 0.02)], 'Säge {n} Bretter.'),
  a('make_bricks', 'Gebrannte Geduld', 'lifetime.produced.bricks', [500, 10_000, 200_000, 3_000_000], [e('prod.res.bricks', 0.02)], 'Brenne {n} Ziegel.'),
  a('make_iron', 'Rot, gelb, weiß', 'lifetime.produced.iron', [200, 5_000, 80_000, 1_000_000], [e('prod.res.iron', 0.02)], 'Schmelze {n} Eisen.'),
  a('make_tools', 'Ragnars Lehrlinge', 'lifetime.produced.tools', [100, 2_000, 30_000, 400_000], [e('prod.res.tools', 0.02)], 'Schmiede {n} Werkzeuge.'),
  a('make_bread', 'Unser täglich Brot', 'lifetime.produced.bread', [250, 5_000, 80_000, 1_000_000], [e('prod.res.bread', 0.02)], 'Backe {n} Brote.'),
  a('make_cloth', 'Samt und Zwirn', 'lifetime.produced.cloth', [200, 4_000, 60_000, 800_000], [e('prod.res.cloth', 0.02)], 'Webe {n} Ballen Stoff.'),
  a('make_ale', 'Schaumkronen', 'lifetime.produced.ale', [200, 3_000, 40_000, 500_000], [e('prod.res.ale', 0.02)], 'Braue {n} Krüge Bier.'),
  a('make_glass', 'Fenster zur Welt', 'lifetime.produced.glass', [200, 4_000, 60_000, 800_000], [e('prod.res.glass', 0.02)], 'Blase {n} Glas.'),
  a('make_books', 'Tinte an den Ärmeln', 'lifetime.produced.books', [50, 800, 10_000, 120_000], [e('prod.res.books', 0.02)], 'Vervielfältige {n} Bücher.'),
  a('make_marble', 'Weiße Adern', 'lifetime.produced.marble', [100, 2_000, 25_000, 300_000], [e('prod.res.marble', 0.02)], 'Gewinne {n} Marmor.'),
  a('make_jewelry', 'Funkeln im Schaukasten', 'lifetime.produced.jewelry', [25, 300, 3_000, 30_000], [e('prod.res.jewelry', 0.02)], 'Fertige {n} Schmuckstücke.'),
  a('make_regalia', 'Der Glanz der Krone', 'lifetime.produced.regalia', [10, 200, 2_000, 20_000], [e('prod.res.regalia', 0.02), e('prod.res.brocade', 0.02)], 'Fertige {n} Reichsinsignien.'),

  // ── Handel ──
  a('trade_gold', 'Klingende Kassen', 'lifetime.traded.gold', [5_000, 100_000, 2_500_000, 50_000_000], [e('trade.sell', 0.005)], 'Bewege {n} Gold im Handel.'),
  a('contracts', 'Auf Yseult ist Verlass', 'lifetime.contracts', [5, 40, 180, 700], [e('xp.gain', 0.01)], 'Erfülle {n} Aufträge.'),
  a('routes', 'Radspuren bis ans Meer', 'lifetime.routesRun', [10, 150, 1_000, 6_000], [e('trade.capacity', 0.03)], 'Schicke {n} Karawanen ans Ziel.'),
  a('merchants', 'Ein gutes Geschäft', 'lifetime.merchantDeals', [3, 25, 100, 400], [e('trade.buy', 0.005)], 'Schlage {n} Mal bei fahrenden Händlern ein.'),
  a('spender', 'Mit vollen Händen', 'lifetime.spent.gold', [5_000, 250_000, 10_000_000, 250_000_000], [e('prod.res.gold', 0.01)], 'Gib {n} Gold für dein Reich aus.'),

  // ── Jenseits der Grenzen ──
  a('explorer', 'Weiße Flecken', 'lifetime.explored', [1, 4, 8, 24], [e('expedition.speed', 0.02)], 'Erkunde {n} Regionen.'),
  a('claims', 'Unter einem Banner', 'region.claimed', [1, 3, 5, 8], [e('prod.cat.regional', 0.02)], 'Erschließe in einer Dynastie {n} Regionen.'),
  a('expeditions', 'Schlamm an den Stiefeln', 'lifetime.expeditions', [3, 20, 80, 300], [e('expedition.loot', 0.02)], 'Schließe {n} Feldzüge ab.'),
  a('victories', 'Banner im Wind', 'lifetime.victories', [3, 25, 100, 350], [e('military.attack', 0.01)], 'Erringe {n} Siege.'),
  a('defender', 'Nicht durch dieses Tor', 'lifetime.raidsRepelled', [1, 10, 40, 150], [e('military.defense', 0.01)], 'Wehre {n} Überfälle ab.'),
  a('army', 'Der Boden bebt', 'army.power', [150, 1_200, 6_000, 25_000], [e('military.upkeep', -0.01)], 'Stelle ein Heer mit Stärke {n} auf.'),
  a('envoys', 'Mit Brief und Siegel', 'lifetime.gifts', [3, 20, 80, 250], [e('diplomacy.gain', 0.02)], 'Überreiche fremden Höfen {n} Geschenke.'),
  a('alliances', 'Freunde in fünf Hallen', 'kingdom.alliances', [1, 3, 5], [e('happiness.flat', 0.5), e('diplomacy.gain', 0.02)], 'Schmiede in einer Dynastie {n} Bündnisse.'),

  // ── Schicksal und Ewigkeit ──
  a('events', 'Nie ein langweiliger Tag', 'lifetime.events', [5, 50, 200, 700], [e('event.luck', 0.01)], 'Triff {n} Entscheidungen, wenn das Schicksal anklopft.'),
  a('wonders', 'Für tausend Jahre', 'lifetime.wonderStages', [1, 5, 12, 30], [e('build.speed', 0.02), e('legacy.gain', 0.01)], 'Vollende {n} Etappen eines Weltwunders.'),
  a('dynasties', 'Der Stammbaum wächst', 'prestige.count', [1, 3, 7, 15], [e('legacy.gain', 0.03), e('prod.all', 0.02)], 'Begründe {n} Mal eine neue Dynastie.'),
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef | undefined> = Object.fromEntries(ACHIEVEMENTS.map((d) => [d.id, d]));
