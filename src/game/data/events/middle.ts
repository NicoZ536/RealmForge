import type { EventDef } from '../../types';
import { act, at, boon, dare, favor, gift, has, lose, market, mood, people, plus, wisdom } from './helpers';

/** Mittelalter und Handelszeitalter. */
export const MIDDLE_EVENTS: readonly EventDef[] = [
  {
    id: 'masters_feud', name: 'Meister gegen Meister', illustration: 'craftsmen', tone: 'neutral', age: 2, weight: 7, requires: [has('smithy')],
    text: 'Schmiedemeister Orm behauptet, Zimmermeisterin Gerlind habe seine Lehrlinge abgeworben. Gerlind behauptet, die Lehrlinge seien vor seinem Gesang geflohen. Beide drohen, die Werkstatt zu schließen.',
    choices: [
      act('Für Orm entscheiden', 'Der Hammer dröhnt vor Genugtuung durch die Gassen. Gerlind zieht wortlos die Tür zu, etwas fester als nötig.', [boon('Orms Genugtuung', 20, ['prod.building.smithy', 0.3], ['prod.building.sawmill', -0.1])]),
      act('Für Gerlind entscheiden', 'Die Lehrlinge jubeln, die Sägen kreischen, Orm singt aus Trotz noch lauter.', [boon('Gerlinds Triumph', 20, ['prod.building.sawmill', 0.3], ['prod.building.smithy', -0.1])]),
      act('Einen Wettstreit ausrufen', 'Drei Tage, zwei Meister, ein ganzes Dorf als Jury. Es endet unentschieden und mit gegenseitigem Schulterklopfen. Der Gesang bleibt umstritten.', [mood(6), gift('tools', 8), gift('planks', 60)], { gold: 250 }),
    ],
  },
  {
    id: 'autumn_fever', name: 'Das Herbstfieber', illustration: 'plague', tone: 'bad', age: 2, weight: 6,
    text: 'Es beginnt mit Husten in der Schankstube und ist nach einer Woche in jedem dritten Haus. Gefährlich sei es nicht, sagen die Heiler, sofern man es ernst nehme. Und sofern man ihnen endlich mehr Kräuter gebe.',
    choices: [
      act('Kräuter für alle', 'Der Tee schmeckt nach Moos und schlechtem Gewissen, aber er wirkt. Nach zehn Tagen hustet nur noch der Bürgermeister, und der hustet immer.', [mood(6)], { rare_herbs: 8, water: 200 }),
      act('Drei Tage strenge Ruhe', 'Die Werkstätten schweigen, die Fensterläden bleiben zu. Langweilig, sagen die Kinder. Weise, sagen die Heiler.', [boon('Verordnete Bettruhe', 6, ['prod.all', -0.15]), mood(2)]),
      act('Suppe und Zuversicht', 'Es dauert länger als nötig. Einige Familien ziehen für den Winter lieber zu Verwandten aufs Land.', [people(-2), mood(-5)]),
    ],
  },
  {
    id: 'glitter_in_the_shaft', name: 'Ein Glitzern im Stollen', illustration: 'treasure', tone: 'good', age: 2, weight: 7, requires: [has('mine')],
    text: 'Der Vorarbeiter kommt schwarz vom Kopf bis zu den Stiefeln in dein Arbeitszimmer und hinterlässt Spuren auf dem Teppich. Er legt einen Brocken auf den Tisch. „Da ist mehr“, sagt er. „Viel mehr.“',
    choices: [
      act('Die Ader sofort abbauen', 'Drei Schichten, zwei Loren, ein unermüdliches Muli. Die Halden wachsen schneller, als man sie verladen kann.', [plus('iron_ore', 8, 160), plus('coal', 5, 80)]),
      act('Behutsam erschließen', 'Stützbalken zuerst, dann die Spitzhacke. An dieser Ader wird man noch lange Freude haben.', [boon('Reiche Ader', 25, ['prod.building.mine', 0.35])], { planks: 60, tools: 4 }),
      act('Schürfrechte verkaufen', 'Ein Konsortium aus drei sehr nervösen Herren zahlt sofort und in bar. Den Teppich ersetzen sie auch.', [plus('gold', 10, 700)]),
    ],
  },
  {
    id: 'ring_tournament', name: 'Das Ringstechen', illustration: 'battle', tone: 'good', age: 2, weight: 6, requires: [has('barracks')],
    text: 'Die Garnison langweilt sich, und eine gelangweilte Garnison poliert Dinge, die nicht poliert werden müssen. Die Hauptfrau schlägt ein Turnier vor. Mit Bannern, Pferden und möglichst wenigen Zähnen im Sand.',
    choices: [
      act('Ein Turnier für das ganze Land', 'Die Tribünen biegen sich. Eine unbekannte Reiterin gewinnt alles, nimmt den Helm ab und ist die Bäckerin von gegenüber.', [mood(9), boon('Turnierfieber', 25, ['military.recruitSpeed', 0.4], ['happiness.entertainment', 2])], { gold: 350, food: 300 }),
      act('Nur Übungskämpfe', 'Keine Zuschauer, viele blaue Flecken, sichtbare Fortschritte.', [boon('Harte Übung', 30, ['military.attack', 0.12], ['military.defense', 0.12])], { food: 120 }),
      act('Eintritt verlangen', 'Man zahlt, man murrt, man kommt trotzdem. Der Kassenwart lächelt zum ersten Mal seit Menschengedenken.', [plus('gold', 7, 450), mood(1)]),
    ],
  },
  {
    id: 'long_drought', name: 'Der Sommer ohne Regen', illustration: 'drought', tone: 'bad', age: 2, weight: 6,
    text: 'Der Bach ist nur noch ein Gerücht, und die Kühe stehen im Teich, weil dort wenigstens der Schlamm feucht ist. Jeden Abend sehen alle nach Westen. Jeden Abend ist der Himmel höflich blau.',
    choices: [
      act('Tiefere Brunnen graben', 'In dreißig Ellen Tiefe wird der Sand dunkel, dann nass, dann laut. Der ganze Platz trinkt aus demselben Eimer.', [boon('Tiefe Brunnen', 30, ['prod.building.well', 0.3])], { stone: 200, tools: 3 }),
      act('Wasser gerecht zuteilen', 'Jeder bekommt gleich viel, auch du. Vor allem dieser Teil spricht sich herum.', [lose('water', 0.12), lose('grain', 0.08), mood(3)]),
      dare('Den Wettermacher rufen', 0.4, 'Er tanzt, er trommelt, er verlangt sein Geld im Voraus. Kaum ist er um die Ecke, beginnt es zu schütten. Reiner Zufall, sagt der Priester.', [plus('water', 15, 700), plus('grain', 6, 250), mood(8)], 'Er tanzt, er trommelt, er verlangt sein Geld im Voraus. Dann ist er weg, und der Himmel ist blau.', [lose('water', 0.12), lose('grain', 0.1), mood(-2)], { gold: 120 }),
    ],
  },
  {
    id: 'the_pilgrims', name: 'Pilger auf dem Weg nach Osten', illustration: 'settlers', tone: 'neutral', age: 2, weight: 6,
    text: 'Vierzig Menschen in grauen Mänteln, jeder mit einem Stab und einer Muschel am Hut. Sie suchen Herberge für eine Nacht. Ihre Füße sehen aus, als dürften es auch drei Nächte sein.',
    choices: [
      act('Türen auf, Betten bezogen', 'Am Morgen sind die Höfe gefegt, die Zäune geflickt und die Reste gespült. Einige Pilger haben ihr Ziel, wie sie sagen, bereits gefunden.', [people(4), mood(5)], { food: 250, water: 150 }),
      act('Quartier gegen eine Spende', 'Fromme Münzen klingen genau wie andere. Der Kapellan segnet die Kasse vorsichtshalber.', [plus('gold', 6, 380)]),
      act('Ihre Geschichten aufschreiben', 'Vierzig Wege, vierzig Leben, eine sehr müde Schreiberin. Eine der Geschichten enthält eine brauchbare Landkarte.', [wisdom(120), boon('Neue Wege', 25, ['expedition.speed', 0.25])], { food: 80 }),
    ],
  },
  {
    id: 'spoiled_barrel', name: 'Das misslungene Fass', illustration: 'feast', tone: 'neutral', age: 2, weight: 5, requires: [has('tavern')],
    text: 'Dem Wirt ist beim Brauen ein Ziegenglöckchen in den Sud gefallen, und vielleicht auch etwas von der Ziege. Er wollte das Fass wegkippen. Doch die drei, die gekostet haben, singen seither zweistimmig.',
    choices: [
      act('Als Spezialität ausschenken', '„Klingelbräu“ wird ein Erfolg. Wer es bestellt, muss dabei läuten.', [mood(6), plus('gold', 5, 320)]),
      act('An die Händler verkaufen', 'Sie nehmen alles und fragen nicht nach der Rezeptur. Auf dem Markt will plötzlich jeder Bier.', [market('ale', 1.8), gift('ale', 40)]),
      act('Wegkippen, sicher ist sicher', 'Das Fass wandert in den Bach. Flussabwärts melden Angler ungewöhnlich gut gelaunte Forellen.', [plus('food', 4, 220)]),
    ],
  },
  {
    id: 'driverless_wagon', name: 'Der Wagen ohne Kutscher', illustration: 'caravan', tone: 'good', age: 2, weight: 6,
    text: 'Zwei Ochsen ziehen seelenruhig einen beladenen Wagen über den Marktplatz und bleiben vor der Tränke stehen. Kein Kutscher, kein Brief, nur Fracht unter einer Plane und ein Siegel, das man in der Gegend nicht kennt.',
    choices: [
      act('Den Besitzer suchen lassen', 'Er kommt nach acht Tagen angehumpelt, umarmt zuerst die Ochsen und dann dich. Seine Zunft vergisst dir das nicht.', [boon('Guter Ruf bei den Fuhrleuten', 30, ['trade.capacity', 0.2], ['trade.sell', 0.06]), mood(3)], { gold: 60 }),
      act('Die Ladung einlagern', 'Werkzeug, Eisen und eine Kiste Knöpfe. Wer sein Zeug behalten will, sagst du, sollte daneben sitzen bleiben.', [gift('tools', 10), gift('iron', 25)]),
      act('Ladung versteigern', 'Der halbe Markt bietet mit. Die Ochsen gehen an eine Witwe, die behauptet, sie hätten ihr zugezwinkert.', [plus('gold', 8, 550), mood(2)]),
    ],
  },
  // ── ab Handelszeitalter ──
  {
    id: 'empty_handed_envoy', name: 'Der Gesandte mit leeren Händen', illustration: 'diplomacy', tone: 'neutral', age: 3, weight: 8, requires: [has('embassy')],
    text: 'Er verbeugt sich tief und wird dabei sehr rot. Das Gastgeschenk seiner Herrschaft sei unterwegs in einen Fluss gefallen, sagt er, mitsamt der Kutsche. Seine Stiefel schmatzen bei jedem Schritt.',
    choices: [
      act('Trockene Kleider und ein Ehrenplatz', 'Beim dritten Gang erzählt er, was in seinem Brief gestanden hätte. Beim fünften schreibt er einen neuen, viel freundlicheren.', [favor('random', 10)], { gold: 900, food: 300 }),
      act('Ihm ein Gegengeschenk mitgeben', 'Er kommt mit mehr zurück, als er verloren hat, und erzählt am heimischen Hof nur von dir.', [favor('random', 16)], { cloth: 80, books: 4 }),
      act('Lachen, bis die Fenster klirren', 'Der Hof lacht mit. Der Gesandte lacht nicht mit. Die Geschichte ist trotzdem monatelang unterhaltsam.', [mood(7), favor('random', -7)]),
    ],
  },
  {
    id: 'the_twelve_ledgers', name: 'Das Kontor der Zwölf', illustration: 'merchant', tone: 'good', age: 3, weight: 7, requires: [has('tradehouse')],
    text: 'Zwölf Kauffrauen, zwölf Kassenbücher, eine gemeinsame Kutsche. Sie suchen einen Ort für ihre Winterbörse. Dein Tal liegt günstig, sagt die Älteste, und der Kuchen sei auch nicht schlecht.',
    choices: [
      act('Das Handelshaus zur Börse machen', 'Drei Tage lang wechseln Vermögen den Besitzer, leise und mit sehr spitzen Federn. Ein Teil davon bleibt bei dir hängen.', [boon('Winterbörse', 30, ['trade.sell', 0.12], ['trade.capacity', 0.3])], { gold: 1200, bread: 80 }),
      act('Eine Beteiligung verlangen', 'Zwölf Augenbrauen heben sich gleichzeitig. Dann nickt die Älteste, beinahe anerkennend.', [plus('gold', 14, 4500)]),
      act('Um Rat für die Steuerbücher bitten', 'Sie finden bis zum Mittag siebzehn Fehler und einen Betrüger. Der Betrüger ist erleichtert, dass es vorbei ist.', [boon('Zwölf prüfende Blicke', 40, ['tax.income', 0.2])], { gold: 600 }),
    ],
  },
  {
    id: 'false_coins', name: 'Falsche Münzen', illustration: 'treasure', tone: 'bad', age: 3, weight: 6, requires: [has('market')],
    text: 'Der Bäcker beißt auf ein Goldstück, und das Goldstück gibt nach. Bis zum Mittag hat man vierzig weitere gefunden. Dein Porträt darauf ist, zugegeben, schmeichelhafter als das echte.',
    choices: [
      act('Alle Münzen kostenlos umtauschen', 'Es kostet dich ein kleines Vermögen und gewinnt dir ein großes: das Vertrauen der Leute in deine Münze.', [mood(7), boon('Ehrliches Gold', 40, ['trade.sell', 0.08])], { gold: 2500 }),
      dare('Den Fälscher aufspüren', 0.55, 'Die Spur führt zu einer Kupferstecherin mit ruhiger Hand und schlechtem Gewissen. Sie arbeitet jetzt für dich, zu deutlich besseren Bedingungen.', [plus('gold', 8, 2600), boon('Meisterliche Prägung', 30, ['tax.income', 0.12])], 'Die Spur führt in ein leeres Zimmer. Auf dem Tisch liegt eine Münze mit deinem Gesicht. Es zwinkert.', [lose('gold', 0.06)], { gold: 400 }),
      act('Die Sache totschweigen', 'Schweigen ist Gold, heißt es. In diesem Fall leider nur vergoldetes Blei.', [lose('gold', 0.08), mood(-4)]),
    ],
  },
  {
    id: 'at_the_barrier', name: 'Flüchtlinge am Schlagbaum', illustration: 'settlers', tone: 'neutral', age: 3, weight: 7,
    text: 'Ihr Dorf lag zwischen zwei Heeren, und nun liegt es nirgends mehr. Hundert Menschen stehen im Regen vor dem Schlagbaum, sehr still. Der Zollwächter hat die Schranke geöffnet, ohne zu fragen, und sieht dich jetzt an.',
    choices: [
      act('Sie aufnehmen und versorgen', 'Man rückt zusammen. Im Frühjahr steht am Rand der Stadt eine Straße, die den Namen des verlorenen Dorfes trägt.', [people(12), mood(4)], { food: 900, cloth: 40 }),
      act('Ihnen Land am Rand geben', 'Sie bauen schnell und schweigsam. Dann eröffnet eine von ihnen eine Garküche, und das Schweigen ist vorbei.', [people(7), boon('Neue Felder', 30, ['prod.building.farm', 0.15])], { planks: 200 }),
      act('Proviant und Geleit zum nächsten Reich', 'Es ist anständig, und es ist traurig. Beides stimmt. Das Nachbarreich weiß die Mühe zu schätzen.', [lose('food', 0.05), favor('random', 6), mood(-3)]),
    ],
  },
  {
    id: 'cloth_craze', name: 'Alle Welt trägt Blau', illustration: 'merchant', tone: 'good', age: 3, weight: 6, requires: [has('weaver')],
    text: 'Eine Herzogin in der Ferne hat sich in blauem Tuch malen lassen, und seither ist kein Ballen mehr sicher. Händler stehen vor der Weberei Schlange. Einer hat angefangen, um deine Vorhänge zu verhandeln.',
    choices: [
      act('Preise hochtreiben', 'Wer Blau tragen will, soll Blau bezahlen. Der Markt spielt für eine Weile verrückt.', [market('cloth', 2)]),
      act('Einen Großauftrag annehmen', 'Die Webstühle glühen, die Finger auch. Die Bezahlung ist fürstlich, buchstäblich.', [plus('gold', 12, 4200)], { cloth: 120 }),
      act('Das eigene Volk einkleiden', 'Für einen Sommer sieht deine Stadt aus wie ein Stück Himmel. Reisende bleiben stehen und staunen.', [mood(10), boon('Die blaue Stadt', 30, ['pop.growth', 0.25])], { cloth: 90 }),
    ],
  },
  {
    id: 'two_quills', name: 'Der Schreiber mit zwei Federn', illustration: 'council', tone: 'bad', age: 3, weight: 5, requires: [has('embassy')],
    text: 'Eine Feder für deine Briefe, die andere für die Abschriften, die nachts über die Mauer wandern. Man hat ihn erwischt, weil seine Handschrift in beiden Fassungen denselben Rechtschreibfehler macht.',
    choices: [
      act('Ihn falsche Briefe schreiben lassen', 'Bald glaubt der fremde Hof, dein Heer habe vierhundert Elefanten. Man wird dort spürbar höflicher.', [favor('random', 5), boon('Vierhundert Elefanten', 40, ['security.flat', 60])]),
      act('Ihn entlassen, Schlösser tauschen', 'Er geht leise, die Schlösser kosten laut. Danach schläft es sich besser.', [mood(2)], { gold: 1100, iron: 15 }),
      act('Eine Beschwerde schicken', 'Die Antwort ist empört, dreiseitig und enthält denselben Rechtschreibfehler.', [favor('random', -5), plus('gold', 4, 1200)]),
    ],
  },
  {
    id: 'bridge_dispute', name: 'Eine Brücke, zwei Banner', illustration: 'diplomacy', tone: 'neutral', age: 3, weight: 6, requires: [has('embassy')],
    text: 'Zwei Nachbarn beanspruchen dieselbe Brücke. Auf jeder Seite steht ein Heerlager, in der Mitte steht eine Ziege. Beide Seiten haben dich als Schiedsrichter vorgeschlagen, hauptsächlich, weil sonst niemand wollte.',
    choices: [
      act('Gemeinsamen Zoll vorschlagen', 'Halb und halb, und die Ziege bekommt Wegerecht. Es ist so einfach, dass alle beleidigt sind, nicht selbst darauf gekommen zu sein.', [favor('random', 12), wisdom(300)], { gold: 1500 }),
      act('Die Brücke selbst übernehmen', 'Neutraler Boden, sagst du. Neutrale Einnahmen, denkst du. Beides ist wahr.', [plus('gold', 10, 3200), favor('random', -6)], undefined, [at('army.power', 200)]),
      act('Ablehnen und Glück wünschen', 'Die Ziege löst das Problem, indem sie beide Fahnen frisst.', [mood(4)]),
    ],
  },
  {
    id: 'guildless_inventor', name: 'Eine Maschine ohne Namen', illustration: 'craftsmen', tone: 'good', age: 3, weight: 6,
    text: 'Sie hat Zahnräder, einen Blasebalg und einen Hebel, an dem ein Zettel mit „Bitte nicht“ hängt. Ihre Erfinderin, eine junge Frau mit angesengten Brauen, ist überzeugt, dass sie etwas Großartiges tut. Nur was genau, sei noch offen.',
    choices: [
      dare('Am Hebel ziehen', 0.6, 'Es rattert, es pfeift, und plötzlich schmiedet die Maschine Nägel. Hunderte. Sie hört erst auf, als ihr das Eisen ausgeht.', [gift('tools', 40), boon('Die Nagelmaschine', 25, ['prod.cat.processing', 0.2])], 'Es rattert, es pfeift, und dann regnet es Zahnräder bis zum Marktplatz. „Aha“, sagt die Erfinderin und schreibt etwas auf.', [wisdom(250), mood(2)], { iron: 40 }),
      act('Ihr eine Werkstatt einrichten', 'Sie arbeitet drei Wochen ohne ein Wort. Dann wissen alle, was eine Übersetzung ist.', [boon('Geistesblitze', 35, ['research.speed', 0.3])], { gold: 1600, planks: 120 }),
      act('Die Maschine behutsam zerlegen', 'Manche Dinge kommen zu früh. Die Erfinderin rollt seufzend ihre Pläne ein, und die Einzelteile lassen sich immerhin verwenden.', [gift('iron', 45), gift('copper', 30)]),
    ],
  },
];
