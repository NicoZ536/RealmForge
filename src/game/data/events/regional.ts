import type { EventDef } from '../../types';
import { act, at, boon, dare, favor, gift, has, lose, market, mood, people, plus, wisdom } from './helpers';

/** Ereignisse aus erschlossenen Regionen. */
export const REGIONAL_EVENTS: readonly EventDef[] = [
  {
    id: 'light_between_trunks', name: 'Das Licht zwischen den Stämmen', illustration: 'magic', tone: 'neutral', age: 2, region: 'dark_forest', weight: 7,
    text: 'Die Holzfäller im Dunklen Wald haben die Arbeit eingestellt. Seit gestern schwebt ein blaues Licht zwischen den ältesten Bäumen und weicht jedes Mal zurück, wenn jemand die Axt hebt. Senkt er sie, kommt es näher.',
    choices: [
      act('Die alten Bäume verschonen', 'Das Licht umkreist die Äxte einmal, dann erlischt es. Am Morgen liegt der Waldboden voller Kräuter, als hätte jemand sie sortiert.', [gift('rare_herbs', 16), mood(3)]),
      dare('Dem Licht folgen', 0.65, 'Es führt die Leute zu einem umgestürzten Riesen, hohl und trocken. Darin lagert das Winterversteck einer Räuberbande, die längst weitergezogen ist.', [plus('gold', 8, 700), gift('leather', 25)], 'Es führt den Trupp sehr gründlich im Kreis. Beim dritten Mal entdeckt man frische Fußspuren. Es sind die eigenen.', [wisdom(80)]),
      act('Trotzdem weiterschlagen', 'Das Holz ist hervorragend. Nachts knarren die Stapel, und niemand meldet sich freiwillig als Wache.', [plus('wood', 10, 900), mood(-4)]),
    ],
  },
  {
    id: 'buried_shaft', name: 'Der verschüttete Stollen', illustration: 'craftsmen', tone: 'bad', age: 2, region: 'mountains', weight: 6,
    text: 'Ein Grollen, dann Staub, dann eine Stille, die niemand mag. Im Grauen Gebirge ist ein Stollen eingebrochen. Dahinter klopfen elf Bergleute, und sie klopfen im Takt eines ziemlich unanständigen Liedes. Es geht ihnen also gut. Noch.',
    choices: [
      act('Alles stehen lassen und graben', 'Nach vierzehn Stunden schüttelt dir der erste die Hand, schwarz wie die Nacht, und fragt nach Bier. Er bekommt ein Fass.', [mood(12), boon('Verschnaufpause der Mineure', 8, ['prod.building.r_iron_mine', -0.4])], { planks: 120, tools: 5 }),
      act('Durch den alten Lüftungsschacht', 'Eng, steil, voller Fledermäuse, aber offen. Unterwegs entdecken die Retter eine Kohleschicht, die auf keiner Karte steht.', [mood(5), plus('coal', 8, 200)], { gold: 300 }),
      act('Der Bergmeister wird es richten', 'Er richtet es, langsam und ohne Dank. Der Stollen bleibt eine Weile geschlossen, und das Lied hat eine neue Strophe über dich.', [mood(-6), boon('Gesperrter Stollen', 15, ['prod.building.r_iron_mine', -0.3])]),
    ],
  },
  {
    id: 'locusts_over_the_grain', name: 'Heuschrecken über dem Korn', illustration: 'drought', tone: 'bad', age: 2, region: 'fertile_plains', weight: 6,
    text: 'Die Wolke über der Goldenen Ebene bewegt sich gegen den Wind. Sie knistert. Die Hirten treiben bereits ihre Tiere zusammen und rufen dir zu, du hättest etwa eine Stunde, höchstens.',
    choices: [
      act('Rauchfeuer entzünden', 'Der Qualm beißt, die Wolke dreht ab. Alle stinken nach nassem Stroh und umarmen sich trotzdem.', [mood(4)], { wood: 350 }),
      dare('Hühner. Alle Hühner.', 0.65, 'Vierhundert Hühner erleben den besten Tag ihres Lebens. Die Eier sind noch wochenlang riesig.', [plus('food', 6, 500), mood(6)], 'Vierhundert Hühner sind nach zehn Minuten satt und schauen gemeinsam zu.', [lose('grain', 0.1)]),
      act('Ernten, was noch steht', 'Sicheln, Sensen, bloße Hände. Ein guter Teil ist gerettet, der Rest knistert davon.', [lose('grain', 0.1), plus('food', 2, 120)]),
    ],
  },
  {
    id: 'stranded_ship', name: 'Das gestrandete Schiff', illustration: 'ship', tone: 'good', age: 3, region: 'coast', weight: 7,
    text: 'Es liegt schräg auf der Sandbank vor der Bernsteinküste, die Segel noch gesetzt, und an Bord ist nur ein Papagei. Er kennt drei Sätze. Zwei davon sind Flüche, der dritte lautet: „Ladung gut verzurrt!“',
    choices: [
      act('Die Ladung bergen', 'Der Papagei hatte recht. Tuch, Glas und ein Fass Gewürze, alles knochentrocken.', [gift('cloth', 90), gift('glass', 50), plus('gold', 4, 1200)]),
      act('Das Schiff wieder flottmachen', 'Mit der Springflut hebt es sich ächzend aus dem Sand. Unter neuer Flagge fährt es nun für dich. Der Papagei ist Kapitän ehrenhalber.', [boon('Ein Schiff mehr', 60, ['trade.capacity', 0.3], ['trade.sell', 0.05])], { planks: 350, cloth: 40 }),
      act('Die Eigner ausfindig machen', 'Eine Reederei jenseits des Meeres hatte es längst aufgegeben. Der Finderlohn kommt mit einem sehr langen Brief und einer sehr kurzen Liste neuer Freunde.', [plus('gold', 8, 2800), favor('random', 8)]),
    ],
  },
  {
    id: 'the_white_whale', name: 'Der weiße Wal', illustration: 'ship', tone: 'neutral', age: 3, region: 'coast', weight: 5, requires: [has('r_harbor')],
    text: 'Er ist so lang wie die Mole und so weiß wie Kreide, und er liegt seit dem Morgen im Hafenbecken, als hätte er einen Termin. Die Fischer nehmen die Mützen ab. Die Harpuniere nehmen etwas anderes in die Hand.',
    choices: [
      act('Ihn hinausgeleiten', 'Vierzig Boote mit Laternen, ein Wal in der Mitte. Draußen schlägt er einmal mit der Flosse, und die Netze sind wochenlang voll.', [mood(8), boon('Segen des Wals', 40, ['prod.building.r_harbor', 0.3], ['prod.building.fisher', 0.3])], { gold: 700 }),
      act('Den Hafen zur Schau öffnen', 'Aus dem ganzen Land kommen Leute, um zu staunen. Der Wal staunt zurück. Nach fünf Tagen hat er genug gesehen.', [plus('gold', 9, 2600), mood(3)]),
      act('Die Harpuniere gewähren lassen', 'Er ist schneller, als er aussieht. Zwei Boote kentern, niemand ertrinkt, und in den Tavernen spricht man leiser als sonst.', [plus('food', 5, 900), mood(-7)]),
    ],
  },
  {
    id: 'nameless_oasis', name: 'Die Oase ohne Namen', illustration: 'discovery', tone: 'good', age: 4, region: 'desert', weight: 7,
    text: 'Eine Karawane in der Glutwüste ist vom Weg abgekommen und dort gelandet, wo auf allen Karten nichts ist. Das Nichts hat Palmen, einen See und eine alte Frau, die Tee ausschenkt. Sie habe schon mit Gästen gerechnet, sagt sie, allerdings gestern.',
    choices: [
      act('Ihren Tee trinken und zuhören', 'Drei Schalen, drei Geschichten. In der dritten kommt ein Berg vor, in dem rote Steine wachsen, und eine recht genaue Wegbeschreibung.', [gift('gems', 12), wisdom(900)]),
      act('Einen Rastplatz errichten', 'Die alte Frau hat nichts dagegen, solange der Tee ihre Sache bleibt. Bald führt jede Route hier vorbei.', [boon('Rast unter Palmen', 60, ['trade.capacity', 0.25], ['expedition.speed', 0.2])], { planks: 900, cloth: 90 }),
      act('Wasser mitnehmen und Dank dalassen', 'Die Schläuche sind voll, die Kamele besänftigt. Als sich die Karawane umdreht, ist da wieder nichts.', [plus('water', 15, 5000), mood(4)]),
    ],
  },
  {
    id: 'sun_caravan', name: 'Sänften aus dem Süden', illustration: 'caravan', tone: 'neutral', age: 4, region: 'desert', weight: 6,
    text: 'Zwölf Sänften, vergoldet und verhangen, und aus der ersten weht es auf rätselhafte Weise kühl. Der Hof von Sunhold reist durch deine Wüste und hat, wie der Haushofmeister gequält mitteilt, das Salz vergessen.',
    choices: [
      act('Salz, Wein und Schatten', 'Man speist unter Baldachinen, bis die Sterne herauskommen. Die Sonnenkönigin lässt dir ihren zweitbesten Fächer da.', [favor('sunhold', 14)], { meat: 250, ale: 120 }),
      act('Das Salz teuer verkaufen', 'Der Haushofmeister zahlt, ohne mit der Wimper zu zucken. Eine Wimper zuckt später doch, in einem Brief.', [plus('gold', 10, 13000), favor('sunhold', -4)]),
      act('Eine Handvoll Glas zum Tausch', 'Wüstenglas gegen Seide. Beide Seiten halten sich für den klaren Sieger.', [gift('cloth', 260), favor('sunhold', 4)], { glass: 120 }),
    ],
  },
  {
    id: 'early_winter', name: 'Der Winter klopft früher an', illustration: 'storm', tone: 'bad', age: 4, region: 'northlands', weight: 6,
    text: 'Aus den Nordlanden kommt ein Reiter mit Eis im Bart. Die Pässe schließen sich vier Wochen zu früh, die Vorräte im Pelzkontor reichen für zwei. Man sei nicht besorgt, richtet er aus. Man frage nur sehr höflich.',
    choices: [
      act('Schlitten beladen, sofort', 'Die Kolonne kommt mit dem letzten Tageslicht durch. In Hrimgard brennt zum Dank ein Feuer, das man bis zum Grenzturm sieht.', [mood(6), boon('Dank des Nordens', 50, ['prod.building.r_fur_post', 0.3], ['prod.building.r_silver_mine', 0.2])], { food: 3500, coal: 400 }),
      act('Die Siedler heimholen', 'Sie bringen Pelze mit, rote Wangen und eine Vorliebe für Schnee, die niemand sonst teilt.', [people(5), gift('hides', 220), boon('Leere Lager im Norden', 15, ['prod.building.r_fur_post', -0.4])]),
      act('„Ihr schafft das schon“', 'Sie schaffen es. Sie erwähnen es seither in jedem Brief.', [mood(-5), lose('hides', 0.1)]),
    ],
  },
  {
    id: 'jarls_wager', name: 'Die Wette des Jarls', illustration: 'feast', tone: 'neutral', age: 4, region: 'northlands', weight: 5,
    text: 'Jarl Hrodgar Eisbart steht unangemeldet in der Halle, stellt ein Horn von der Größe eines Kalbes auf den Tisch und verkündet, niemand aus dem Süden könne es in einem Zug leeren. Alle Blicke wandern zu dir.',
    choices: [
      dare('Das Horn leeren', 0.5, 'Danach erinnerst du dich an wenig. Man erzählt, du habest den Jarl beim Armdrücken besiegt und seinen Bart geflochten. Seither behandelt er dich wie ein Mitglied der Familie.', [favor('frostgard', 16), mood(8)], 'Nach der Hälfte wird es dunkel. Als du aufwachst, trägst du einen Bärenpelz und das ehrliche Mitgefühl des ganzen Nordens.', [favor('frostgard', 5), gift('hides', 60)], { ale: 60 }),
      act('Die Wirtin vom Marktplatz vorschicken', 'Sie leert es, wischt sich den Mund ab und fragt, ob das alles sei. Der Jarl macht ihr einen Heiratsantrag.', [favor('frostgard', 10), mood(6)], { ale: 60, gold: 4000 }, [has('tavern')]),
      act('Höflich ablehnen', 'Er nickt, leert es selbst und gibt dir ein Fell gegen die Kälte. Welche Kälte er meint, bleibt offen.', [favor('frostgard', -3), gift('hides', 90)]),
    ],
  },
  {
    id: 'the_listening_door', name: 'Die Tür, die zuhört', illustration: 'discovery', tone: 'neutral', age: 5, region: 'ruins', weight: 7,
    text: 'In den Ruinen von Aelthar hat man eine Tür ohne Griff freigelegt. Spricht man mit ihr, öffnet sie sich einen Fingerbreit. Schweigt man, schließt sie sich wieder. Die Gelehrten sind heiser, und die Öffnung misst bislang eine Handbreit.',
    choices: [
      act('Ihr alte Chroniken vorlesen', 'Beim vierten Band schwingt sie lautlos auf. Dahinter steht ein leeres Regal, genau so lang wie die vier Bände. Und daneben sechs volle.', [gift('books', 90), gift('artifacts', 2), wisdom(5000)], { books: 25 }),
      dare('Ein Geheimnis verraten', 0.6, 'Du flüsterst es, so leise du kannst. Die Tür schweigt einen Moment, dann gibt sie den Weg frei. Sie wird es nicht weitersagen. Vermutlich.', [gift('artifacts', 5), gift('gold_bars', 15)], 'Die Tür lacht. Es ist ein sehr altes, sehr trockenes Lachen, und es dauert den ganzen Nachmittag.', [mood(4), wisdom(2500)]),
      act('Die Tür mitnehmen', 'Sie hängt nun im Ratssaal. Seither fassen sich alle Redner erstaunlich kurz.', [boon('Die Ratstür', 60, ['build.speed', 0.15], ['research.speed', 0.15])], { tools: 150 }),
    ],
  },
  {
    id: 'the_singing_stone', name: 'Der Stein, der singt', illustration: 'magic', tone: 'good', age: 5, region: 'magic_highlands', weight: 7,
    text: 'Hirten aus dem Magischen Hochland bringen einen Findling auf einem Ochsenkarren. Er summt. Bei Regen in Moll, bei Sonne in Dur, und wenn der Steuereintreiber vorbeigeht, hört er demonstrativ auf.',
    choices: [
      act('Ihn auf dem Marktplatz aufstellen', 'Ein Konzert, das niemals endet. Paare tanzen darunter, Diebe kommen ins Grübeln.', [boon('Der singende Stein', 90, ['happiness.flat', 6], ['security.flat', 80])]),
      act('Von den Magiern spalten lassen', 'Er zerfällt in zwei Hälften, die nun zweistimmig singen. Aus dem Kern rinnen Kristalle wie Sand.', [gift('crystals', 12), gift('essence', 4)], { tools: 200 }),
      act('Zurückbringen, wo er hingehört', 'Als er wieder im Kreis steht, antworten die anderen. Einen ganzen Tag lang klingt das Hochland wie eine Orgel.', [boon('Dank des Hochlands', 60, ['prod.building.r_crystal_grotto', 0.35], ['prod.building.r_essence_spring', 0.35]), wisdom(4000)], { food: 3000 }),
    ],
  },
  {
    id: 'salt_and_silver', name: 'Der Preis des Salzes', illustration: 'merchant', tone: 'neutral', age: 3, region: 'coast', weight: 5, requires: [has('r_saltworks')],
    text: 'Sämtliche Salzvögte der Nachbarhäfen liegen mit Mumps im Bett. Für ein paar Wochen gibt es Salz nur bei dir. Die Aufkäufer stehen bis zum Strand und tragen auffällig schwere Beutel.',
    choices: [
      act('Fleisch pökeln und teuer verkaufen', 'Gepökeltes ist plötzlich mehr wert als Gebratenes. Die Metzger tragen neue Hüte.', [market('meat', 1.9), market('leather', 1.4)]),
      act('Zum alten Preis verkaufen', 'Man glaubt es erst nicht. Dann erzählt man es weiter, in jedem Hafen, auf jedem Schiff.', [favor('random', 9), plus('gold', 4, 1300)]),
      act('Die Lager leeren, solange es geht', 'Bis zum Abend sind die Schuppen besenrein und deine Truhen das Gegenteil davon.', [plus('gold', 11, 3600), mood(-2)], { meat: 60 }),
    ],
  },
  {
    id: 'homecoming_at_the_dike', name: 'Der Bruder des Müllers', illustration: 'settlers', tone: 'good', age: 1, region: 'green_valley', weight: 5,
    text: 'Vor zwanzig Jahren ging er los, um Zucker zu holen. Heute steht er wieder in der Tür der Mühle, braun gebrannt, mit einem Ohrring und einem Säckchen in der Hand. „Es gab eine Schlange“, sagt er.',
    choices: [
      act('Ihn erzählen lassen', 'Er braucht vier Abende. Am letzten sitzt das ganze Tal in der Mühle, und niemand hustet.', [mood(7), wisdom(30)]),
      act('Nach seinen Handelswegen fragen', 'Er zeichnet Karten mit Mehl auf den Tisch. Der Schreiber überträgt sie, bevor jemand niest.', [boon('Karten aus Mehl', 25, ['trade.sell', 0.08], ['expedition.speed', 0.15])], { food: 40 }),
      act('Den Zucker kosten', 'Er ist ein einziger harter Klumpen und schmeckt nach Meer. Die Kinder halten ihn für das Beste, was je geschehen ist.', [mood(5), gift('gold', 60)]),
    ],
  },
  {
    id: 'smoke_signals', name: 'Rauch auf dem Grauhorn', illustration: 'bandits', tone: 'neutral', age: 3, region: 'mountains', weight: 5, requires: [at('army.size', 1)],
    text: 'Auf dem Grauhorn steigt Rauch auf, dreimal kurz, einmal lang. Deine Wachen kennen kein solches Zeichen. Der Koch kennt es: So rief man im Nachbartal früher die Hebamme.',
    choices: [
      act('Einen Trupp samt Hebamme schicken', 'Zwillinge. Der Vater, ein Einsiedler mit bewegter Vergangenheit, zeigt deinen Leuten zum Dank seine geheimen Pfade und sein altes Waffenversteck.', [gift('iron', 90), boon('Geheime Pfade', 40, ['expedition.speed', 0.25], ['military.defense', 0.08])], { food: 200, medicine: 3 }),
      act('Antwortrauch geben', 'Dreimal lang, einmal kurz. Niemand weiß, was das heißt, aber drüben hört man Lachen. Am nächsten Tag stehen frische Käselaibe am Grenzstein.', [plus('food', 5, 800), mood(3)], { wood: 200 }),
      act('Die Wachen verdoppeln', 'Es kommt niemand. Die Wachen stehen dafür sehr dekorativ im Abendrot.', [boon('Doppelte Wachen', 40, ['security.flat', 30])]),
    ],
  },
];
