import type { EventDef } from '../../types';
import { act, at, boon, dare, gift, has, lose, market, mood, people, plus, wisdom } from './helpers';

/** Siedlerzeit und Dorfzeitalter. */
export const EARLY_EVENTS: readonly EventDef[] = [
  {
    id: 'great_harvest', name: 'Die große Ernte', illustration: 'harvest', tone: 'good', age: 0, weight: 10, requires: [has('farm')],
    text: 'Die Halme biegen sich, die Körbe reichen nicht, und auf dem Feld steht ein Kürbis, auf dem drei Kinder reiten. So ein Jahr gab es noch nie. Die Schnitter fragen, was mit dem Überfluss geschehen soll.',
    choices: [
      act('Alles in die Speicher', 'Bis tief in die Nacht rollen die Karren. Der Kürbis passt nicht durch das Tor und wird vor Ort zu Suppe verarbeitet.', [plus('food', 6, 80)]),
      act('Ein Erntefest feiern', 'Lange Tische, müde Arme, volle Bäuche. Irgendwer findet eine Fiedel, irgendwer verliert einen Schuh.', [plus('food', 2, 25), mood(8)]),
      act('Den Überschuss verkaufen', 'Ein fahrender Händler zahlt gern. Er behauptet, der Kürbis werde in der Fremde ausgestellt.', [plus('gold', 5, 50)]),
    ],
  },
  {
    id: 'bad_harvest', name: 'Magere Ähren', illustration: 'drought', tone: 'bad', age: 0, weight: 7, requires: [has('farm'), at('counter.events', 2)],
    text: 'Ein später Frost hat die Blüten geknickt. Zwischen den Reihen gehen die Bauern in die Hocke, zerreiben eine Ähre und schütteln den Kopf. Es wird reichen, sagen sie. Knapp.',
    choices: [
      act('Den Gürtel enger schnallen', 'Es gibt dünne Suppe und dicke Bücher über bessere Zeiten. Das Murren hält sich in Grenzen.', [lose('food', 0.1), mood(-3)]),
      act('Sofort neu aussäen', 'Alle packen mit an, sogar der Schmied. Vier Wochen später schieben sich grüne Spitzen aus der Erde, zahlreicher als zuvor.', [lose('food', 0.04), boon('Zweite Saat', 12, ['prod.building.farm', 0.25])], { gold: 30, water: 40 }),
      dare('Im Wald nach Essbarem suchen', 0.6, 'Pilze, Haselnüsse und ein verwilderter Obstgarten, den niemand gepflanzt haben will. Die Körbe kommen voll zurück.', [plus('food', 3, 50)], 'Viele Pilze, aber niemand traut sich, den ersten zu essen. Der Hund war klüger und blieb daheim.', [lose('food', 0.1)]),
    ],
  },
  {
    id: 'wandering_craftsmen', name: 'Wandernde Gesellen', illustration: 'craftsmen', tone: 'good', age: 0, weight: 9,
    text: 'Drei Zimmerleute in weiten Hosen klopfen an, jeder mit einem Bündel und einer Redensart. Sie bleiben nirgends länger als einen Mond, aber wo sie waren, stehen die Dächer gerade.',
    choices: [
      act('Sie auf die Baustellen schicken', 'Die drei streiten über jeden Balken und liegen am Ende immer richtig. Deine Leute schauen genau zu.', [boon('Hilfe der Wandergesellen', 15, ['build.speed', 0.35])], { food: 30 }),
      act('Um Unterricht bitten', 'Abends am Feuer zeigen sie Kniffe, die in keinem Buch stehen. Einer der Lehrlinge schreibt heimlich mit.', [boon('Kniffe der Gesellen', 15, ['worker.efficiency', 0.1]), wisdom(12)], { gold: 25 }),
      act('Bretter gegen ein Nachtlager', 'Sie zahlen mit dem, was sie haben, und das ist gutes Holz. Am Morgen ist das Bettzeug ordentlicher gefaltet als vorher.', [plus('wood', 5, 60)]),
    ],
  },
  {
    id: 'new_settlers', name: 'Stimmen auf dem Weg', illustration: 'settlers', tone: 'good', age: 0, weight: 9,
    text: 'Ein Karren mit schiefem Rad, dahinter zwei Familien und eine Ziege, die offensichtlich das Sagen hat. Sie haben vom Rauch deiner Schornsteine gehört und fragen, ob noch Platz sei.',
    choices: [
      act('Herzlich willkommen!', 'Noch vor dem Abend hängt fremde Wäsche auf vertrauten Leinen. Die Ziege hat bereits einen Stammplatz.', [people(3), mood(2)], { food: 25 }),
      act('Nur wer ein Handwerk kann', 'Ein Böttcher und eine Seilerin bleiben. Die anderen ziehen weiter, nicht ohne dir ein paar Vorräte dazulassen.', [people(1), boon('Geschickte Hände', 12, ['worker.efficiency', 0.08])]),
      act('Mit Proviant weiterschicken', 'Du gibst ihnen Brot und den Rat, dem Fluss zu folgen. Eine Woche später kommt ein Kiepenkerl mit einem Dankesgruß und einem Beutel Münzen.', [plus('gold', 3, 35)], { food: 15 }),
    ],
  },
  {
    id: 'peddler', name: 'Der Mann mit den hundert Taschen', illustration: 'merchant', tone: 'neutral', age: 0, weight: 8,
    text: 'Sein Mantel klimpert bei jedem Schritt. „Nadeln, Nägel, Neuigkeiten!“, ruft er und breitet auf der Wiese ein Tuch aus, das größer ist als sein Karren. Heute sei alles billig, sagt er. Gestern habe er das auch gesagt.',
    choices: [
      act('Stein und Lehm kaufen', 'Unter dem Tuch liegt tatsächlich ein halber Steinbruch. Wie er den gezogen hat, bleibt sein Geheimnis.', [plus('stone', 6, 60), plus('clay', 5, 40)], { gold: 35 }),
      act('Ihm Holz verkaufen', 'Er zahlt anständig und schnitzt dir zum Abschied eine kleine Eule. Sie schaut etwas beleidigt.', [plus('gold', 5, 55)], { wood: 45 }),
      act('Nur die Neuigkeiten, bitte', 'Zwei Stunden später weißt du, wer im Nachbartal heiratet, wer nicht und warum. Etwas Nützliches war auch dabei.', [wisdom(15)]),
    ],
  },
  {
    id: 'lost_child', name: 'Das Kind im Wald', illustration: 'discovery', tone: 'neutral', age: 0, maxAge: 2, weight: 6,
    text: 'Beim Abendessen bleibt ein Platz leer. Die kleine Mina wollte nur Beeren holen, und nun steigt der Nebel zwischen den Bäumen. Ihre Mutter hat die Laterne schon in der Hand.',
    choices: [
      act('Alle suchen, jede Arbeit ruht', 'Kurz vor Mitternacht findet man sie schlafend unter einer Eiche, einen fremden Hund im Arm. Beide werden heimgetragen. Beide bleiben.', [mood(10), boon('Lange Suchnacht', 4, ['prod.all', -0.1])]),
      act('Fackeln an den Waldrand stellen', 'Mina folgt dem Licht und kommt von allein heraus, den Korb voller Beeren. Sie versteht die Aufregung nicht.', [mood(4), gift('food', 15)], { wood: 30 }),
      dare('Den alten Fährtenleser schicken', 0.7, 'Er ist in einer Stunde zurück, das Kind auf den Schultern, und hat nebenbei eine Quelle gefunden, die in keiner Karte steht.', [mood(6), plus('water', 6, 80)], 'Er verläuft sich. Mina findet ihn am nächsten Morgen und bringt ihn nach Hause.', [mood(2)]),
    ],
  },
  {
    id: 'stream_find', name: 'Fund am Bachbett', illustration: 'treasure', tone: 'good', age: 0, maxAge: 2, weight: 7,
    text: 'Das Schmelzwasser hat die Böschung aufgerissen. Darunter liegt eine Schicht aus glattem Lehm, durchsetzt mit Steinen, als hätte jemand dort eine Mauer bauen wollen und es sich anders überlegt.',
    choices: [
      act('Den Lehm stechen', 'Bis zu den Knien im Schlamm, aber die Eimer sind voll. Die Kinder bauen aus dem Rest eine Armee.', [plus('clay', 7, 70)]),
      act('Die Steine bergen', 'Gleichmäßig, trocken, wie bestellt. Der Maurer streicht darüber wie über ein Pferd.', [plus('stone', 7, 70)]),
      dare('Weitergraben', 0.45, 'Zwei Ellen tiefer stößt der Spaten auf eine verrostete Truhe. Der Boden ist durch, der Inhalt ist noch da.', [plus('gold', 8, 120)], 'Zwei Ellen tiefer stößt der Spaten auf Wasser. Sehr viel Wasser. Immerhin ist es klar.', [plus('water', 5, 60)]),
    ],
  },
  {
    id: 'summer_storm', name: 'Der Sturm aus Westen', illustration: 'storm', tone: 'bad', age: 0, weight: 7, requires: [at('counter.events', 1)],
    text: 'Zuerst verstummen die Vögel. Dann färbt sich der Himmel wie ein alter Bluterguss, und das erste Fass rollt allein über den Platz. Dir bleibt vielleicht eine halbe Stunde.',
    choices: [
      act('Vorräte sichern', 'Seile, Planen, schwere Steine. Der Sturm reißt wütend daran und zieht schließlich beleidigt weiter.', [mood(2)], { wood: 25, stone: 15 }),
      act('Alle in Sicherheit bringen', 'Dicht gedrängt im Rathaus erzählt man sich Geschichten. Draußen fliegt ein Teil des Holzstapels davon, drinnen fehlt niemand.', [lose('wood', 0.08), mood(4)]),
      act('Aussitzen', 'Am Morgen liegt eine Tür im Bach und der Bach auf dem Weg. Es hätte schlimmer kommen können.', [lose('wood', 0.08), lose('food', 0.06)]),
    ],
  },
  {
    id: 'old_milestone', name: 'Der alte Meilenstein', illustration: 'discovery', tone: 'good', age: 0, weight: 6,
    text: 'Unter Efeu und Moos steht ein Stein mit einer Zahl und einem Pfeil. Die Zahl kann niemand lesen, der Pfeil zeigt genau auf dein Rathaus. Dabei steht es dort noch gar nicht lange.',
    choices: [
      act('Ihn aufrichten und schmücken', 'Bald legen Reisende dort Blumen ab, bald auch Münzen. Niemand hat das eingeführt, es ist einfach so.', [mood(5), plus('gold', 3, 30)]),
      act('Die Zeichen abschreiben lassen', 'Drei Leute streiten einen Abend lang über einen einzigen Strich. Klüger sind sie danach trotzdem.', [wisdom(20), boon('Neugier geweckt', 15, ['research.speed', 0.15])]),
      act('Guter Stein ist guter Stein', 'Er ergibt eine hervorragende Türschwelle. Der Pfeil zeigt nun auf den Herd.', [plus('stone', 6, 60)]),
    ],
  },
  {
    id: 'solstice_fire', name: 'Sonnwendfeuer', illustration: 'festival', tone: 'good', age: 0, weight: 8,
    text: 'Die längste Nacht des Jahres steht bevor. Die Alten wollen ein Feuer, das man bis hinter die Hügel sieht. Die Jungen wollen darüberspringen. Beide sehen dich erwartungsvoll an.',
    choices: [
      act('Ein Feuer bis zum Himmel', 'Die Funken mischen sich unter die Sterne. Noch Wochen später riechen alle Umhänge nach Rauch und guter Laune.', [mood(12)], { wood: 70 }),
      act('Ein kleines Feuer, ein großer Topf', 'Eintopf für alle, Geschichten für die Kinder und für die Alten eine Decke. Genau richtig.', [mood(7)], { wood: 15, food: 30 }),
      act('Morgen wird gearbeitet', 'Man seufzt, geht früh zu Bett und steht früh auf. Die Arbeit geht gut voran, die Gesichter bleiben lang.', [mood(-3), boon('Früh aus den Federn', 10, ['worker.efficiency', 0.1])]),
    ],
  },
  {
    id: 'bee_swarm', name: 'Der Schwarm im Rathausgiebel', illustration: 'harvest', tone: 'neutral', age: 0, maxAge: 3, weight: 5,
    text: 'Es summt. Erst leise, dann so, dass die Ratssitzung unter dem Tisch weitergeführt wird. Ein Bienenvolk hat den Giebel bezogen und zeigt keinerlei Absicht, Miete zu zahlen.',
    choices: [
      act('Körbe flechten und umsiedeln', 'Die alte Hedda trägt den Schwarm mit bloßen Händen hinaus und summt dabei mit. Im Herbst gibt es Honig.', [boon('Fleißige Bienen', 20, ['prod.building.farm', 0.15])], { wood: 20 }),
      act('Sie bleiben, der Rat zieht um', 'Die Sitzungen finden nun im Freien statt und dauern nur noch halb so lang. Das Dorf hält das für deine beste Entscheidung.', [mood(5)]),
      dare('Den Honig sofort ernten', 0.5, 'Zwei Eimer Gold, das man essen kann. Der Schmied hat nur sechs Stiche und trägt sie wie Orden.', [plus('food', 4, 70)], 'Die Bienen haben eine eigene Meinung. Man findet dich am Abend im Teich, bis zur Nase im Wasser.', [mood(-3)]),
    ],
  },
  {
    id: 'fox_in_henhouse', name: 'Ein Fuchs im Hühnerstall', illustration: 'bandits', tone: 'bad', age: 0, maxAge: 1, weight: 5, requires: [at('counter.events', 1)],
    text: 'Federn auf dem Hof, Empörung im Stall. Der Fuchs kommt jede Nacht durch dasselbe Loch und schließt es, so schwört die Bäuerin, hinter sich wieder.',
    choices: [
      act('Den Stall ausbessern', 'Neue Bretter, ein Riegel, ein sehr enttäuschter Fuchs. Die Hühner legen vor Erleichterung doppelt.', [plus('food', 2, 30)], { wood: 20 }),
      act('Ihm einen Teil überlassen', 'Du stellst jeden Abend einen Napf an den Waldrand. Der Fuchs hält sich an die Abmachung, das Dorf an dich.', [lose('food', 0.05), mood(4)]),
    ],
  },
  // ── ab Dorfzeitalter ──
  {
    id: 'timber_trade', name: 'Ein Floß voller Fragen', illustration: 'caravan', tone: 'neutral', age: 1, weight: 7,
    text: 'Am Ufer legt ein Flößer an, breit wie sein Gefährt. Stromabwärts werde gebaut, sagt er, und dort zahle man für Bretter, als wären sie aus Silber. Er nehme alles. Aber er fahre heute.',
    choices: [
      act('Bretter verladen', 'Er zählt schnell, zahlt genau und winkt, bis das Floß hinter der Biegung verschwindet.', [plus('gold', 9, 260)], { planks: 30 }),
      act('Lieber Rundholz verkaufen', 'Weniger Arbeit, weniger Münzen, dafür schwimmt Rundholz ganz von selbst mit.', [plus('gold', 5, 130)], { wood: 90 }),
      act('Selbst die Preise hochhalten', 'Du verkaufst nichts, und bald weiß jeder Händler, dass Bretter knapp sind. Auf dem Markt schnellt der Preis nach oben.', [market('planks', 1.6)]),
    ],
  },
  {
    id: 'roof_fire', name: 'Feuer im Dachstuhl', illustration: 'storm', tone: 'bad', age: 1, weight: 6,
    text: 'Eine vergessene Kerze, ein trockenes Dach, und plötzlich ist die Nacht taghell. Die Glocke schlägt Alarm, während der Wind schon überlegt, welches Haus er als nächstes besucht.',
    choices: [
      act('Eimerkette vom Brunnen', 'Von Hand zu Hand, eine Stunde lang. Am Ende bleiben ein schwarzer Balken und lauter Nachbarn, die einander nun beim Vornamen nennen.', [mood(5)], { water: 120 }),
      act('Eine Schneise schlagen', 'Du opferst einen Schuppen und rettest die Straße. Der Besitzer des Schuppens bekommt einen neuen, einen besseren.', [mood(1)], { wood: 60, planks: 10 }),
      act('Retten, was zu retten ist', 'Menschen zuerst, dann das Vieh, dann der Rest. Vom Rest ist nicht viel übrig, aber niemand fehlt.', [lose('planks', 0.1), lose('wood', 0.1), mood(-2)]),
    ],
  },
  {
    id: 'wandering_scholar', name: 'Die Gelehrte mit dem Eselskarren', illustration: 'council', tone: 'good', age: 1, weight: 7, requires: [has('library')],
    text: 'Ihr Esel heißt Magister, ihr Karren ächzt unter Schriftrollen. Meisterin Ilsebill sucht ein Dach, ein Pult und jemanden, der ihr widerspricht. Vor allem Letzteres sei schwer zu finden.',
    choices: [
      act('Ihr die beste Kammer geben', 'Drei Wochen lang brennt Licht in der Bibliothek. Danach passen auf eine einzige Tafel sieben Lösungen für Probleme, die niemand kannte.', [boon('Meisterin Ilsebills Lektionen', 20, ['research.speed', 0.35])], { gold: 80, food: 60 }),
      act('Zum öffentlichen Streitgespräch bitten', 'Der Müller behauptet, die Erde sei eine Scheibe. Vier Stunden später behauptet er es noch immer, aber mit deutlich besseren Argumenten.', [mood(5), wisdom(35)]),
      act('Eine Abschrift kaufen', 'Sie trennt sich nur ungern, aber der Esel hat Hunger. Die Rolle enthält eine sehr brauchbare Tabelle über Steuern.', [boon('Bessere Bücher im Kontor', 20, ['tax.income', 0.15])], { gold: 60 }),
    ],
  },
  {
    id: 'river_flood', name: 'Der Fluss nimmt sich Raum', illustration: 'storm', tone: 'bad', age: 1, weight: 6,
    text: 'Seit Tagen regnet es in den Bergen, und nun trägt der Fluss ganze Bäume vorbei. Das Wasser steht zwei Handbreit unter der Uferkante. Die Fischer haben ihre Boote bereits in den Bäumen festgebunden.',
    choices: [
      act('Sandsäcke und Steine', 'Die ganze Nacht wächst der Wall schneller als der Fluss. Bei Sonnenaufgang gibt das Wasser auf.', [mood(4)], { stone: 90 }),
      act('Den Fluss gewähren lassen', 'Das Wasser holt sich, was am Ufer lagerte, und hinterlässt eine Handbreit schwarzen, fruchtbaren Schlamm.', [lose('clay', 0.12), lose('wood', 0.08), boon('Fruchtbarer Schlamm', 20, ['prod.building.farm', 0.2])]),
      dare('Einen Graben ziehen', 0.6, 'Der Graben hält, das Wasser schießt vorbei und füllt nebenbei alle Zisternen bis zum Rand.', [plus('water', 8, 200), mood(3)], 'Der Graben ist ein sehr guter Graben, nur führt er leider ins Dorf.', [lose('food', 0.08), mood(-3)]),
    ],
  },
  {
    id: 'boundary_quarrel', name: 'Streit am Grenzstein', illustration: 'council', tone: 'neutral', age: 1, weight: 6,
    text: 'Zwei Bauern, ein Birnbaum. Er steht genau auf der Grenze, die Äste ragen nach links, die Birnen fallen nach rechts. Seit drei Generationen redet man nicht miteinander, und heute reden sie beide gleichzeitig.',
    choices: [
      act('Den Baum beiden zusprechen', 'Jeder erntet jedes zweite Jahr. In den ungeraden Jahren gibt es seither auffallend viel Birnenmost, bei beiden.', [mood(6)]),
      act('Zum Gemeindebaum erklären', 'Beide Bauern sind gleichermaßen empört und damit erstmals einer Meinung. Das Dorf isst Birnen.', [plus('food', 3, 60), mood(1)]),
      act('Eine Abgabe auf Grenzbäume', 'Die Schreiber sind begeistert, sonst niemand. Es stellt sich heraus, dass es erstaunlich viele Grenzbäume gibt.', [plus('gold', 7, 150), mood(-5)]),
    ],
  },
  {
    id: 'the_bard', name: 'Der Spielmann ohne Schuhe', illustration: 'festival', tone: 'good', age: 1, weight: 7,
    text: 'Er hat eine Laute, drei Saiten und keinerlei Schuhe. Für ein Paar Stiefel, sagt er, singe er ein Lied über dieses Dorf. Für ein gutes Abendessen reime es sich sogar.',
    choices: [
      act('Stiefel und ein Festmahl', 'Das Lied hat neunzehn Strophen und einen Refrain, den man nicht mehr loswird. Bald pfeifen ihn Fremde auf der Landstraße.', [mood(6), boon('Ein Lied geht um', 20, ['pop.growth', 0.3])], { gold: 60, food: 50 }),
      act('Für die Arbeiter spielen lassen', 'Die Sägen finden den Takt, die Hämmer den Gegentakt. Nur der Steinmetz haut weiterhin daneben, aber nun mit Schwung.', [boon('Arbeit im Takt', 15, ['prod.cat.processing', 0.2])], { food: 40 }),
      act('Ihm dein eigenes Lied vorsingen', 'Er hört höflich zu. Dann schenkt er dir seine letzte Münze und bittet dich aufzuhören.', [gift('gold', 30), mood(3)]),
    ],
  },
  {
    id: 'two_villages_wedding', name: 'Zwei Dörfer, eine Hochzeit', illustration: 'feast', tone: 'good', age: 1, weight: 6,
    text: 'Die Tochter des Müllers und der Sohn der Nachbarschultheißin haben sich auf dem Markt um denselben Käse gestritten. Nun wollen sie heiraten. Zwei Dörfer brauchen einen Festplatz, und alle schauen zu dir.',
    choices: [
      act('Ausrichten wie für die eigenen Kinder', 'Man tanzt, bis der Boden nachgibt. Mehrere Gäste stellen am nächsten Morgen fest, dass sie gar nicht mehr heimwollen.', [people(4), mood(8)], { food: 120, gold: 80 }),
      act('Den Platz stellen, mehr nicht', 'Jeder bringt etwas mit, und am Ende bleibt so viel übrig, dass deine Speicher profitieren. Den Käse hebt das Paar auf.', [mood(4), plus('food', 2, 50)]),
      act('Um eine Mitgift verhandeln', 'Die Schultheißin feilscht wie eine Große, und du feilschst zurück. Beide Seiten nennen es später den schönsten Teil des Festes.', [plus('wood', 5, 130), plus('stone', 4, 90)]),
    ],
  },
  {
    id: 'hidden_jar', name: 'Der Krug unter der Türschwelle', illustration: 'treasure', tone: 'good', age: 1, weight: 6,
    text: 'Beim Ausbessern eines Hauses klirrt es unter der Schwelle. Ein Tonkrug, versiegelt mit Wachs, voll alter Münzen mit dem Gesicht einer Königin, die in keiner Chronik steht. Der Hausherr schwört, er habe von nichts gewusst.',
    choices: [
      act('Redlich mit ihm teilen', 'Er kauft davon eine Kuh und nennt sie nach dir. Du beschließt, das als Ehre zu betrachten.', [plus('gold', 6, 160), mood(4)]),
      act('Alles für die Schatzkammer', 'Recht ist Recht, sagt der Schreiber. Der Hausherr sagt nichts, aber er sagt es sehr laut.', [plus('gold', 10, 280), mood(-4)]),
      act('Die Münzen erforschen', 'Jede trägt am Rand ein winziges Wort. Aneinandergereiht ergeben sie ein Rezept für Mörtel, der unter Wasser hart wird.', [wisdom(40), boon('Mörtel der Alten', 20, ['build.speed', 0.25])]),
    ],
  },
  {
    id: 'shadows_at_the_fence', name: 'Schatten am Palisadenzaun', illustration: 'bandits', tone: 'bad', age: 1, weight: 6,
    text: 'Zwei Nächte in Folge haben die Hunde angeschlagen. Am Zaun fand man Fußabdrücke, einen Haken an einem Seil und, etwas peinlich für den Besitzer, einen Hut mit eingesticktem Namen.',
    choices: [
      act('Nachtwachen bezahlen', 'Laternen, Losungsworte, sehr wache Wachen. In der dritten Nacht holt ein kleinlauter Mann seinen Hut ab.', [boon('Wachsame Nächte', 30, ['security.flat', 12])], { gold: 90 }),
      dare('Eine Falle stellen', 0.6, 'Um Mitternacht hängen drei Diebe kopfüber im Apfelbaum. Ihr Beutesack stammt aus vier anderen Dörfern, und eines davon zahlt Finderlohn.', [plus('gold', 6, 170), mood(4)], 'Die Falle funktioniert tadellos. Gefangen ist der Nachtwächter, und der Speicher ist derweil etwas leerer.', [lose('gold', 0.06), lose('food', 0.05)]),
      act('Speicher verriegeln und hoffen', 'Es wird schon nichts passieren, sagt der Lagermeister. Es passiert ein wenig.', [lose('food', 0.07), lose('gold', 0.04)]),
    ],
  },
];
