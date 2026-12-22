import type { EventDef } from '../../types';
import { act, at, boon, dare, favor, gift, has, lose, market, mood, people, plus, wisdom } from './helpers';

/** Königreich, Imperium und Goldenes Zeitalter. */
export const LATE_EVENTS: readonly EventDef[] = [
  {
    id: 'royal_feast', name: 'Das Bankett der hundert Gänge', illustration: 'feast', tone: 'good', age: 4, weight: 8, requires: [has('castle')],
    text: 'Der Hofkoch hat einen Traum. Der Traum hat hundert Gänge, darunter einen Schwan aus Zucker und einen Hecht, der Musik macht. Der Schatzmeister hat ebenfalls einen Traum. In dem kommt der Hofkoch nicht vor.',
    choices: [
      act('Hundert Gänge, ohne Abstriche', 'Der Hecht spielt falsch, aber mit Gefühl. Gesandte aus drei Reichen weinen beim Nachtisch und unterschreiben beim Käse.', [mood(12), favor('random', 12)], { gold: 14000, food: 4000, ale: 200 }),
      act('Ein Fest für das Volk statt für den Hof', 'Statt hundert Gängen gibt es hundert Feuer in den Straßen. Der Hofkoch rührt in jedem Topf einmal und weint vor Glück.', [mood(16)], { food: 6000, ale: 300 }),
      act('Suppe', 'Eine sehr gute Suppe. Der Schatzmeister nimmt dreimal nach und erhöht vor lauter Rührung die Rücklagen.', [plus('gold', 6, 7000), mood(-2)]),
    ],
  },
  {
    id: 'petition_of_nobles', name: 'Die Bittschrift der Barone', illustration: 'council', tone: 'neutral', age: 4, weight: 7,
    text: 'Das Pergament ist zwei Ellen lang und mit elf Siegeln behängt. Zusammengefasst: Die Barone möchten weniger zahlen, mehr zu sagen haben und beim Festzug weiter vorne reiten.',
    choices: [
      act('Den Baronen entgegenkommen', 'Elf zufriedene Verbeugungen. Die Barone investieren in ihre Ländereien, und ein Teil davon ist messbar.', [boon('Gunst des Adels', 45, ['tax.income', -0.1], ['prod.all', 0.12])]),
      act('Dem Volk den Vorrang geben', 'Beim nächsten Festzug reiten die Bäcker vorn. Die Straßen toben, die Barone zählen Wolken.', [mood(10), boon('Schmollende Barone', 30, ['tax.income', -0.08])]),
      act('Ein höfliches Nein mit Gegenrechnung', 'Du listest auf, was die Krone in den letzten zehn Jahren für die Barone gebaut hat. Drei von ihnen zahlen auf der Stelle Rückstände.', [plus('gold', 12, 16000)], undefined, [at('army.power', 700)]),
    ],
  },
  {
    id: 'east_wing_cradle', name: 'Die Wiege im Ostflügel', illustration: 'dynasty', tone: 'good', age: 4, weight: 6, requires: [has('castle')],
    text: 'Seit dem frühen Morgen läuten alle Glocken, auch die, die eigentlich kaputt ist. Im Ostflügel schreit ein neues Mitglied deines Hauses mit einer Stimme, die Regimenter befehligen wird. Das Reich wartet auf ein Zeichen.',
    choices: [
      act('Einen Feiertag ausrufen', 'Jedes Kind, das heute geboren wurde, bekommt einen Silberlöffel und einen Paten im Schloss. Es sind erstaunlich viele Kinder.', [mood(14), people(6)], { gold: 9000 }),
      act('Eine Stiftung für Schulen', 'Die Gelehrten beugen sich über die Wiege und einigen sich darauf, dass dieses Kind ausgesprochen klug aussehe.', [boon('Stiftung der Krone', 60, ['research.speed', 0.25])], { gold: 12000, books: 20 }),
      act('Geschenke der Nachbarn annehmen', 'Ein Pony, sechs Rasseln aus Gold und ein lebender Pfau. Der Pfau bleibt nicht im Ostflügel.', [gift('gold_bars', 8), favor('random', 5), plus('gold', 5, 7000)]),
    ],
  },
  {
    id: 'farmers_at_the_gate', name: 'Die Bauern vor dem Tor', illustration: 'council', tone: 'bad', age: 4, weight: 6,
    text: 'Es sind viele, sie haben Fackeln dabei, und vorneweg geht eine alte Frau mit einem leeren Korb. Sie stellt ihn vor deinen Füßen ab. „Der war mal voll“, sagt sie. Mehr sagt sie nicht.',
    choices: [
      act('Den Korb eigenhändig füllen', 'Und den nächsten, und den übernächsten. Es dauert bis zum Abend. Danach tragen sie die Fackeln nur noch, um den Heimweg zu finden.', [mood(12)], { food: 5000, bread: 250 }),
      act('Ein Jahr lang niedrigere Abgaben', 'Die Schreiber rechnen mit blassen Gesichtern. Die Felder aber werden bestellt wie nie zuvor.', [boon('Milde Abgaben', 40, ['tax.income', -0.2], ['prod.cat.production', 0.15]), mood(6)]),
      act('Auf Verhandlungen vertagen', 'Man einigt sich darauf, sich später zu einigen. Die alte Frau lässt den Korb stehen. Er steht noch immer dort.', [mood(-7), lose('food', 0.05)]),
    ],
  },
  {
    id: 'comet_over_the_keep', name: 'Der Komet über dem Bergfried', illustration: 'comet', tone: 'neutral', age: 4, weight: 6,
    text: 'Seit drei Nächten steht er dort, ein Kratzer aus Licht am Himmel. Die Priester sehen ein Versprechen, die Astrologin sieht eine Warnung, und der Wirt hat bereits ein Bier danach benannt.',
    choices: [
      act('Als Glückszeichen verkünden', 'Weil alle daran glauben, gelingt plötzlich vieles. Vielleicht war das schon immer der Trick.', [boon('Im Zeichen des Kometen', 45, ['event.luck', 0.3], ['gather.crit', 0.05], ['happiness.flat', 4])]),
      act('Seine Bahn berechnen lassen', 'Nach elf Nächten und zwei zerbrochenen Linsen steht fest: Er kommt in 76 Jahren wieder. Die Astrologin trägt es in den Kalender ein.', [wisdom(1400), boon('Himmelsmechanik', 40, ['research.speed', 0.25])], { glass: 90, books: 10 }),
      dare('Den herabgefallenen Splitter suchen', 0.5, 'In einem Krater hinter dem Obstgarten liegt er, noch warm. Drinnen glitzert es in Farben, für die der Goldschmied keine Preise hat. Er denkt sich welche aus.', [gift('gems', 14), plus('gold', 8, 9000)], 'Der Krater stellt sich als Dachsbau heraus. Der Dachs ist nicht erfreut.', [mood(2)], { tools: 30 }),
    ],
  },
  {
    id: 'wings_at_dusk', name: 'Schwingen in der Dämmerung', illustration: 'dragon', tone: 'bad', age: 4, weight: 5,
    text: 'Erst hält man es für eine Wolke. Dann dreht die Wolke um. Auf der Südweide fehlen sechs Kühe, und auf dem Kirchendach sitzt etwas sehr Großes und betrachtet interessiert den Wetterhahn.',
    choices: [
      act('Ihm eine Herde überlassen', 'Er frisst mit bemerkenswerten Tischmanieren, rülpst eine kleine Flamme und fliegt nach Norden. Zurück bleibt eine Schuppe, so groß wie ein Schild.', [lose('meat', 0.1), lose('food', 0.06), gift('gems', 6)]),
      act('Mit Fanfaren und Heer vertreiben', 'Der Drache hört sich beide Strophen der Hymne an und beschließt, dass ihm die Musik hier nicht gefällt.', [mood(10), boon('Drachenvertreiber', 40, ['military.defense', 0.1])], { ale: 150 }, [at('army.power', 900)]),
      dare('Mit ihm reden', 0.45, 'Er sei auf der Durchreise, sagt er, und suche eigentlich eine Bibliothek. Das Gespräch dauert bis zum Morgen. Er lässt ein paar Kleinigkeiten aus seinem Hort da.', [gift('gold_bars', 12), wisdom(1800), mood(6)], 'Er hört aufmerksam zu, nickt und frisst den Wetterhahn.', [lose('gold', 0.05), mood(-4)]),
    ],
  },
  {
    id: 'the_canal_plan', name: 'Der Plan der Kanalbauer', illustration: 'castle', tone: 'neutral', age: 4, weight: 6,
    text: 'Die Baumeisterin rollt eine Karte aus, die über den Tisch, den Teppich und einen schlafenden Hund reicht. Ein Kanal quer durch das Reich, sagt sie. Entweder die beste Idee ihres Lebens oder die teuerste.',
    choices: [
      act('Den Kanal graben', 'Als das Wasser zum ersten Mal hineinläuft, ist es ganz still. Dann fährt das erste Boot, und niemand ist mehr still.', [boon('Der Königskanal', 90, ['trade.capacity', 0.3], ['prod.cat.production', 0.12])], { gold: 16000, stone: 4000, tools: 80 }),
      act('Nur die alten Straßen ausbessern', 'Weniger Ruhm, weniger Schlamm. Die Fuhrleute bringen der Baumeisterin trotzdem Blumen.', [boon('Glatte Straßen', 40, ['trade.sell', 0.07], ['build.speed', 0.1])], { stone: 2000 }),
      act('Die Karte rahmen lassen', 'Sie hängt nun im Thronsaal und beeindruckt Gesandte, die glauben, der Kanal existiere bereits.', [favor('random', 4), mood(2)]),
    ],
  },
  // ── Imperium ──
  {
    id: 'purple_smoke', name: 'Violetter Rauch', illustration: 'magic', tone: 'bad', age: 5, weight: 6, requires: [has('alchemylab')],
    text: 'Aus dem Alchemielabor steigt Rauch, violett und in Form eines Fragezeichens. Meister Quint meldet, es sei alles unter Kontrolle, und meldet es aus dem Teich, in dem er sitzt. Seine Schuhe schweben noch.',
    choices: [
      act('Mit Kristallstaub neutralisieren', 'Es zischt, es duftet nach Pflaumen, und die Schuhe kommen herunter. Quint notiert: „Weniger Pflaume.“', [boon('Quints Durchbruch', 40, ['prod.building.alchemylab', 0.35])], { crystals: 4 }),
      act('Alle Fenster auf und abwarten', 'Eine Stunde lang sprechen sämtliche Katzen der Stadt in Reimen. Danach will keine mehr darüber reden.', [boon('Aufräumarbeiten im Labor', 15, ['prod.building.alchemylab', -0.3]), mood(5)]),
      dare('Den Rauch in Flaschen füllen', 0.5, 'Er hält sich hervorragend und leuchtet im Dunkeln. Die Gelehrten nennen es Essenz, Quint nennt es Absicht.', [gift('essence', 6), wisdom(4000)], 'Die Flaschen fliegen davon. Alle. In einer ordentlichen Reihe, nach Süden.', [lose('glass', 0.08)], { glass: 400 }),
    ],
  },
  {
    id: 'wonder_architects', name: 'Drei Entwürfe für die Ewigkeit', illustration: 'castle', tone: 'good', age: 5, weight: 7, requires: [has('wonder')],
    text: 'Drei Baumeister, drei Modelle, eine Baustelle. Der erste baut höher, die zweite schöner, der dritte schneller. Jeder von ihnen hält die beiden anderen für begabte Hochstapler.',
    choices: [
      act('Höher!', 'Die Kräne wachsen in die Wolken. Vom obersten Gerüst, behauptet ein Maurer, könne man den nächsten Dienstag sehen.', [boon('Baumeister der Höhe', 60, ['build.speed', 0.3], ['prod.building.quarry', 0.2])], { gold: 40000 }),
      act('Schöner!', 'Jeder Stein bekommt ein Muster, das man nur aus der Luft erkennt. „Für die Vögel“, sagt die Baumeisterin. „Und für später.“', [mood(10), boon('Kunst am Bau', 60, ['prod.building.r_marble_quarry', 0.3], ['pop.growth', 0.2])], { marble: 120 }),
      act('Günstiger!', 'Der dritte lächelt zum ersten Mal. Sein Modell war innen hohl, die Zahlen sind es nicht.', [boon('Kluge Kalkulation', 60, ['build.cost', -0.1])]),
    ],
  },
  {
    id: 'silent_scaffolds', name: 'Stille auf der Baustelle', illustration: 'craftsmen', tone: 'bad', age: 5, weight: 5, requires: [has('wonder')],
    text: 'Kein Hammer, kein Fluchen, kein Pfeifen. Tausend Arbeiter sitzen mit verschränkten Armen auf den Gerüsten des Weltwunders. Ihre Sprecherin hat nur einen Satz vorbereitet: „In tausend Jahren kennt man deinen Namen. Und unseren?“',
    choices: [
      act('Jeden Namen in den Sockel meißeln', 'Es dauert neun Tage, und jeder wartet, bis er seinen eigenen gelesen hat. Danach arbeitet hier niemand mehr für Lohn allein.', [mood(12), boon('Namen für die Ewigkeit', 60, ['worker.efficiency', 0.15])], { marble: 60, tools: 200 }),
      act('Höhere Löhne zahlen', 'Ehrlich verdient, ehrlich ausgegeben. Die Wirtshäuser melden Rekordumsätze.', [mood(6), market('ale', 1.7)], { gold: 60000 }),
      act('Eine Pause verordnen, deine Idee natürlich', 'Zwei Tage Ruhe, kalter Braten, warme Worte. Am dritten Tag pfeift wieder jemand.', [boon('Ruhende Baustellen', 12, ['build.speed', -0.3]), mood(3)]),
    ],
  },
  {
    id: 'council_of_crowns', name: 'Der Rat der Kronen', illustration: 'diplomacy', tone: 'neutral', age: 5, weight: 7, requires: [has('embassy')],
    text: 'Zum ersten Mal seit zweihundert Jahren sitzen alle Herrscher an einem Tisch. An deinem Tisch. Man hat ihn eigens rund gemacht, damit niemand am Ende sitzt. Nun streiten alle, wer der Tür am nächsten ist.',
    choices: [
      act('Einen ewigen Frieden vorschlagen', 'Ewig ist ein großes Wort. Man einigt sich auf „vorläufig ewig“ und stößt darauf an.', [favor('random', 15), boon('Vorläufig ewiger Friede', 60, ['trade.sell', 0.1], ['security.flat', 200])], { gold: 50000, jewelry: 2 }),
      act('Einen gemeinsamen Markt gründen', 'Gleiche Maße, gleiche Gewichte, gleiche Klagen über den Zoll. Es ist der Beginn von etwas Großem.', [boon('Markt der fünf Kronen', 60, ['trade.capacity', 0.25], ['trade.buy', 0.05])]),
      act('Allen ein wenig drohen', 'Du sagst nichts Unfreundliches. Du lässt nur während des Essens die Garde exerzieren. Zweimal.', [plus('gold', 14, 90000), favor('random', -10)], undefined, [at('army.power', 2500)]),
    ],
  },
  {
    id: 'lights_over_the_tower', name: 'Nordlicht über dem Magierturm', illustration: 'magic', tone: 'good', age: 5, weight: 6, requires: [has('magetower')],
    text: 'Grüne Schleier wehen über den Himmel, obwohl das Reich dafür viel zu weit im Süden liegt. Die Magier stehen barfuß auf dem Dach und halten Schmetterlingsnetze in die Höhe. „Jetzt oder in dreihundert Jahren!“, ruft eine herunter.',
    choices: [
      act('Das Licht einfangen', 'Es kitzelt, sagen sie. In den Netzen bleibt etwas zurück, das weder Flüssigkeit noch Stein ist und sich über jeden Besuch freut.', [gift('essence', 7), gift('crystals', 5)], { cloth: 500 }),
      act('Es in die Werkstätten leiten', 'Für ein paar Stunden schweben Lasten, Öfen brennen ohne Kohle, und der alte Webstuhl webt ein Bild von der See.', [boon('Leuchtende Werkstätten', 45, ['prod.all', 0.18])]),
      act('Alle wecken und zuschauen', 'Eine ganze Stadt im Nachthemd, die Köpfe im Nacken. Niemand sagt etwas. Es ist die schönste Rede, die du je gehalten hast.', [mood(15), wisdom(3000)]),
    ],
  },
  {
    id: 'tax_of_the_provinces', name: 'Post aus zwölf Provinzen', illustration: 'council', tone: 'neutral', age: 5, weight: 6,
    text: 'Zwölf Statthalter, zwölf Berichte, zwölf Arten zu erklären, warum die Abgaben dieses Jahr leider später kommen. Eine Provinz meldet einen Vulkan. Es gibt dort nicht einmal einen Hügel.',
    choices: [
      act('Rechnungsprüfer schicken', 'Sie kommen mit dreizehn Wagen voller Münzen zurück. Der dreizehnte stammt von einer Provinz, die sich vorsorglich selbst angezeigt hat.', [plus('gold', 15, 95000), mood(-3)], { gold: 12000 }),
      act('Den Statthaltern freie Hand lassen', 'Man baut Mühlen, Brücken und in einem Fall tatsächlich einen kleinen Vulkan. Der Wohlstand kommt über Umwege zu dir zurück.', [boon('Freie Provinzen', 60, ['prod.all', 0.1], ['tax.income', -0.1])]),
      act('Den Vulkan besichtigen', 'Es ist ein Kohlenmeiler. Der Statthalter ist sehr verlegen, die Kohle dafür erstklassig.', [plus('coal', 10, 3500), wisdom(3500)]),
    ],
  },
  // ── Goldenes Zeitalter ──
  {
    id: 'golden_jubilee', name: 'Das Goldene Jubiläum', illustration: 'festival', tone: 'good', age: 6, weight: 8,
    text: 'Fünfzig Schmiede haben heimlich an einer Kutsche gearbeitet, dreihundert Kinder an einem Lied. Auf dem Schild am Stadttor steht nur ein Wort: Danke. Der Künstler ist sieben und hat das k spiegelverkehrt geschrieben.',
    choices: [
      act('Ein Fest, das drei Tage dauert', 'Am ersten Tag wird gegessen, am zweiten getanzt, am dritten finden alle ihre Schuhe wieder. Das Schild bleibt hängen, genau so.', [mood(18), boon('Nachklang des Jubiläums', 90, ['prod.all', 0.1])], { gold: 350000, food: 40000, ale: 2500 }),
      act('Allen Schuldnern vergeben', 'Der Schatzmeister verbrennt das große Buch eigenhändig. Er behauptet, der Rauch sei ihm in die Augen gekommen.', [mood(14), people(8), boon('Ohne alte Lasten', 60, ['pop.growth', 0.5])], { gold: 250000 }),
      act('Eine Gedenkmünze prägen', 'Sammler zahlen das Zehnfache des Goldwerts. Auf der Rückseite prangt das spiegelverkehrte k.', [plus('gold', 12, 550000), mood(4)]),
    ],
  },
  {
    id: 'world_exhibition', name: 'Die Schau aller Reiche', illustration: 'craftsmen', tone: 'good', age: 6, weight: 7,
    text: 'Aus jedem Winkel der Karte reisen Aussteller an. Ein Zelt voller Uhren, die sich streiten, ein Teppich mit Höhenangst, ein Pferd, das rechnen kann, aber nicht will. Es fehlt nur dein eigener Beitrag.',
    choices: [
      act('Die Meisterwerke des Reiches zeigen', 'Die Jury ringt um Worte und gibt schließlich auf. Es ist der erste Preis, der wegen Sprachlosigkeit verliehen wird.', [boon('Ruhm der Werkstätten', 90, ['prod.cat.processing', 0.25], ['trade.sell', 0.12])], { jewelry: 8, glass: 5000 }),
      act('Das rechnende Pferd kaufen', 'Es prüft seither die Steuerlisten und schnaubt bei jedem Fehler. Der Schatzmeister fühlt sich zum ersten Mal verstanden.', [boon('Das rechnende Pferd', 90, ['tax.income', 0.25])], { gold: 300000 }),
      act('Eintritt für die ganze Welt', 'Die Schlange reicht bis ins Nachbarreich. Dort verkauft jemand Getränke, natürlich mit deiner Genehmigung.', [plus('gold', 20, 1000000), favor('random', 5)]),
    ],
  },
  {
    id: 'letter_to_descendants', name: 'Der Brief an die Enkel', illustration: 'dynasty', tone: 'neutral', age: 6, weight: 6,
    text: 'Es ist spät, die Kerze ist kurz, und vor dir liegt ein leeres Blatt. In hundert Jahren wird jemand aus deinem Haus es öffnen, an einem schlechten Tag vermutlich. Was soll dort stehen?',
    choices: [
      act('„Hört auf die, die leise sprechen.“', 'Am nächsten Morgen lässt du eine zweite Tür in den Thronsaal brechen, eine kleine. Es kommen viele.', [mood(12), wisdom(12000)]),
      act('„Baut weiter, auch wenn es regnet.“', 'Der Baumeister liest den Satz über deine Schulter und schreibt ihn auf jedes Gerüst des Reiches.', [boon('Auch wenn es regnet', 90, ['build.speed', 0.35], ['build.cost', -0.05])]),
      act('„Unter der dritten Diele liegt Gold.“', 'Beim Verstecken entdeckst du, dass dort bereits welches liegt. Samt einem Brief in einer Handschrift, die deiner sehr ähnelt.', [gift('gold_bars', 60), gift('artifacts', 4)]),
    ],
  },
  {
    id: 'the_quiet_year', name: 'Das Jahr, in dem nichts geschah', illustration: 'council', tone: 'bad', age: 6, weight: 5,
    text: 'Keine Kriege, keine Drachen, keine Beschwerden. Die Chronisten starren auf leere Seiten, die Barden singen Rezepte, und die Garde hat angefangen zu stricken. Dem Reich ist langweilig.',
    choices: [
      act('Ein großes Spiel ausrufen', 'Niemand versteht die Regeln, alle spielen mit. Der Ball ist verschwunden, das Spiel geht weiter.', [mood(12)], { gold: 200000, leather: 1500 }),
      act('Eine Fahrt ins Unbekannte ausrüsten', 'Plötzlich will jeder mit, sogar der Wetterhahn. Die Chronisten spitzen gleichzeitig dreißig Federn.', [boon('Fernweh', 90, ['expedition.speed', 0.3], ['expedition.loot', 0.25])], { food: 30000, planks: 12000 }),
      act('Die Stille genießen', 'Ein wenig Trägheit schleicht sich ein, und mit ihr ein paar ausgesprochen schöne Schals.', [boon('Süße Trägheit', 20, ['prod.all', -0.08]), gift('cloth', 2500)]),
    ],
  },
];
