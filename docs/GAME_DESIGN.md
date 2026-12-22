# Spieldesign

REALMFORGE – RISE OF A KINGDOM ist ein Aufbau- und Verwaltungsspiel für das iPhone im Hochformat. Man führt ein Reich, keine Figur: Alles geschieht durch Antippen und über Menüs. Dieses Dokument beschreibt Aufbau und Absicht der Systeme. Zahlen und Messwerte stehen in [BALANCING.md](BALANCING.md), der technische Aufbau in [ARCHITECTURE.md](ARCHITECTURE.md).

## Leitgedanken

1. **Ein Reich, das man wachsen sieht.** Jedes Gebäude ist ein eigenes Pixelbild mit vier Erscheinungsformen je nach Ausbau. Fortschritt zeigt sich in der Landschaft, nicht nur in Zahlen.
2. **Aktiv und passiv.** Wer dabei ist, sammelt, feuert an, handelt und entscheidet. Wer weg ist, findet bis zu acht Stunden Arbeit vor, berechnet mit derselben Simulation.
3. **Ketten statt Zähler.** Waren entstehen auseinander. Ein Engpass hat immer eine erkennbare Ursache und eine genannte Abhilfe.
4. **Erst zeigen, dann fragen.** Kosten, Wirkung und Risiko stehen vor jeder Entscheidung. Gesperrtes nennt seine Bedingung.
5. **Keine Sackgasse.** Jeder Zustand erholt sich ohne Neubeginn.
6. **Fair.** Keine Käufe, keine Werbung, keine Konten, kein Netz nötig.

## Der Ablauf

**Augenblick:** sammeln, Belohnung abholen, Baustelle beschleunigen, Betrieb anfeuern.
**Sitzung:** nächstes Ausbauziel wählen, Arbeiter verteilen, Forschung einreihen, Händler und Aufträge prüfen, Kundschafter oder Heer losschicken.
**Tage:** Zeitalter, Regionen, Bündnisse, Weltwunder.
**Wochen:** Dynastien mit dauerhaften Vermächtnissen.

## Zeitalter

| | Zeitalter | Was neu ist |
|---|---|---|
| 0 | Siedlerzeit | Sammeln, erste Betriebe, Zelte und Hütten, Lager |
| 1 | Dorfzeitalter | Forschung, Bretter und Ziegel, Markt, Glaube, Sicherheit |
| 2 | Mittelalter | Erkundung, Erz und Schmieden, Bier, Brot, Heer, Ausbildung, Bautrupps |
| 3 | Handelszeitalter | Fremde Reiche, Botschaft, Handelsrouten, Bank, Glas, Marmor |
| 4 | Königreich | Schloss, Kathedrale, Universität, Ritter, Wüste und Norden, erste Dynastie möglich |
| 5 | Imperium | Weltwunder, Alchemie, Magie, Ruinen und Hochland |
| 6 | Goldenes Zeitalter | Vollendung der Wunder, Ruhmesprojekte, Adelsresidenzen |

Jeder Aufstieg hat feste Bedingungen (Rathaus oder Schloss, Bewohner, Technologien, später Regionen, Handel, Heer, Zufriedenheit, Wunder) und einen Preis.

## Waren

41 Waren in vier Gruppen:

* **Grundgüter:** Gold, Holz, Stein, Nahrung, Wasser, Getreide, Lehm, Fasern
* **Rohstoffe:** Eisenerz, Kupfererz, Kohle, Sand, Häute, Silbererz, Golderz
* **Verarbeitetes:** Bretter, Ziegel, Mehl, Brot, Fleisch, Bier, Stoff, Leder, Eisen, Kupfer, Werkzeuge, Glas, Waffen, Bücher, Heiltränke, Goldbrokat
* **Seltenes:** Marmor, Silber, Goldbarren, Edelsteine, Seltene Kräuter, Schmuck, Kristalle, Magische Essenzen, Antike Artefakte, Reichsinsignien

Jede Ware hat ein Lager. Ist es voll, steht der Betrieb still und sagt es. Das Ressourcenblatt (Ware in der Kopfleiste oder im Lager antippen) nennt Bestand, Herstellung, Verbrauch, Kapazität, Quellen und Verwendung.

## Sammeln von Hand

Sechs Handgriffe (Holz, Stein, Beeren, Gold, Lehm, Flachs), im Dock oder direkt an Bäumen und Felsen der Karte. Glückstreffer bringen ein Mehrfaches. Schnelles Arbeiten füllt den Eifer und löst einen Fleißrausch aus. Jeder Handgriff hat ein eigenes Werkzeug mit Stufen. Ein Anteil der laufenden Produktion fließt in den Ertrag, damit Sammeln auch später hilft, ohne den Ausbau zu ersetzen.

## Bauen

76 Bauten in acht Gruppen: Wohnen (8), Rohstoffe (10), Verarbeitung (9), Wirtschaft (6), Verwaltung (10), Besondere (7), Regionales (16) und Zierde (10, darunter Wege).

* Platzieren mit Geisterbild, Drehen und Bestätigen; Versetzen und Abreißen jederzeit. Wald wird beim Bauen gerodet.
* Bautrupps begrenzen die Zahl gleichzeitiger Baustellen; weitere kommen durch Rathaus und Forschung.
* Wer hilft, verkürzt die Bauzeit.
* Höchste Ausbaustufe je Zeitalter 3 / 5 / 7 / 9 / 11 / 13 / 15.

**Zustände** (auf der Karte und im Gebäudeblatt): im Bau, aktiv, keine Rohstoffe, keine Arbeiter, Lager voll, pausiert, Ausbau möglich, Höchststufe. Zu jedem Stillstand nennt das Blatt eine Abhilfe mit Sprung dorthin.

## Produktion

63 Rezepte. Viele Betriebe beherrschen mehrere. Je Betrieb wählt man das Dauerrezept, gibt Aufträge mit fester Zahl in eine Warteschlange, setzt die Priorität und kann anhalten. Knappe Waren gehen nach Priorität. Beispielketten:

* Holz → Bretter → Werkzeuge (mit Eisen aus Erz und Kohle)
* Getreide → Mehl → Brot → Festkuchen
* Vieh → Häute → Leder → Bücher (mit Stoff)
* Sand und Kohle → Glas → Heiltränke (mit Kräutern)
* Silber, Goldbarren und Edelsteine → Schmuck
* Stoff und Goldbarren → Goldbrokat, mit Schmuck, Edelsteinen und Essenzen → Reichsinsignien (Goldenes Zeitalter)

Die Übersicht der Wirtschaft zeigt zuerst, wo es hakt: Betriebe ohne Waren, ohne Leute, mit vollem Lager, und wann welcher Vorrat leer oder voll ist.

## Volk

Bewohner ziehen zu, wenn Wohnraum, Nahrung, Wasser und Stimmung reichen. Zehn Berufe (Holzfäller, Bergarbeiter, Bauer, Handwerker, Händler, Forscher, Priester, Soldat, Schmied, Verwalter) lassen sich ausbilden. Arbeiter verteilt man je Betrieb, per Knopf nach Priorität oder später automatisch.

**Zufriedenheit** setzt sich aus Nahrung, Wohnraum, Steuern, Sicherheit, Glaube, Unterhaltung, Gesundheit und Arbeit zusammen, dazu Schönheit und befristete Umstände. Faktoren treten erst mit ihrem Zeitalter in Kraft. Die Stimmung wirkt auf Zuzug, Arbeitstempo und Steuern und nähert sich ihrem Ziel allmählich. Volksfeste heben sie für eine Weile. Zu jedem Faktor zeigt das Spiel wirksame Hebel.

## Gold

Einnahmen: Steuern (fünf Stufen), feste Erträge einzelner Gebäude, Verkauf, Routen, Aufträge, Feldzüge. Ausgaben: Löhne, Unterhalt, Sold. Die Finanzansicht nennt den Netto-Fluss je Minute und je Stunde samt Aufschlüsselung. Fehlt Gold, bleiben Löhne aus und die Arbeit leidet; das Reich fällt aber nie ins Bodenlose.

## Handel

* **Markt:** Preise folgen Angebot und Nachfrage. Verkauf drückt, Einkauf hebt, danach erholt sich der Preis. Ereignisse, Verträge, erschlossene Vorkommen und die eigene Überproduktion verschieben ihn. Das Blatt nennt die Gründe in Worten und zeigt den Verlauf.
* **Fahrende Händler** mit befristeten Angeboten.
* **Aufträge:** feste Lieferungen gegen Gold, Waren oder Erfahrung.
* **Routen** zu Reichen und Regionen mit Reisezeit, Fassungsvermögen und Vorschau.

## Forschung und Talente

75 Technologien in sieben Zweigen (Landwirtschaft, Bergbau, Handwerk, Wirtschaft, Verwaltung, Militär, Wissenschaft), gestaffelt nach Zeitaltern, mit Voraussetzungen und Warteschlange. Es läuft immer eine Forschung; Bibliothek, Akademie und Universität bestimmen das Tempo. Jedes Königreichslevel bringt einen Talentpunkt für einen von drei Pfaden; Talente lassen sich gegen Gold neu verteilen.

## Karte und Regionen

Neun Regionen: Grünes Tal (Heimat), Dunkler Wald, Graues Gebirge, Goldene Ebene, Bernsteinküste, Glutwüste, Nordlande, Ruinen von Aelthar, Magisches Hochland. Ablauf: erkunden, erschließen, Straße und Außenposten ausbauen, regionale Betriebe errichten (je zwei mit eigenen Rezepten), die Herausforderung der Region bestehen.

## Diplomatie

Fünf Reiche: Aldermark, Veyra, Thornwall, Sunhold, Frostgard. Beziehungen entwickeln sich durch Geschenke, Gesandtschaften, Feste, Vermittlung, Verträge und Bündnisse. Schlechte Beziehungen können zu Forderungen führen, die man bezahlt oder ablehnt. Vor beidem steht eine Prognose.

## Heer

Fünf Truppen (Miliz, Speerträger, Bogenschützen, Ritter, Kampfmagier) mit Ausrüstungsstufen. Feldzüge plant man in einem Menü: Trupp wählen, Siegchance mit Gründen, erwartete Verwundete, Nachschub, Dauer, Beute. Überfälle treffen das Reich, wenn die Verteidigung nicht mit dem Reichtum wächst; sie kosten höchstens einen kleinen Teil weniger Bestände. Schlachten zeigt ein kurzes, überspringbares Pixelbild. Gewalt bleibt abstrakt.

## Aufgaben und Ereignisse

* 60 Hauptaufgaben führen durch alle Zeitalter und dienen als Einführung: Jede nennt Ziel, Hinweis und Belohnung und springt auf Wunsch an die richtige Stelle.
* 41 Nebenaufgaben, dazu tägliche (17) und wöchentliche (11) aus einem Vorrat, der zum Fortschritt passt.
* 50 Errungenschaften mit Stufen.
* 68 Ereignisse mit 22 Bildern. Entscheidungen nennen Kosten, Chancen und bekannte Folgen. Man kann sie aufschieben.

## Weltwunder und Endspiel

Drei Wunder mit je fünf Etappen: Der Ewige Leuchtturm, Die Himmelskathedrale, Der Weltenbaum. Jede Etappe wirkt dauerhaft und verändert das Bauwerk auf der Karte. Danach bleiben Ruhmesprojekte als offenes Ziel.

## Dynastien

Ab dem Königreich kann eine neue Dynastie das Reich übernehmen. Gebäude, Vorräte und Forschung vergehen; Vermächtnispunkte, gekaufte Vermächtnisse (18), die gewählte Erbschaft (8) und Errungenschaften bleiben. Die Vorschau rechnet die Punkte vor und warnt bei nicht abgeholten Belohnungen. Vor der Gründung wird der alte Stand gesichert.

## Abwesenheit

Bis zu acht Stunden (durch Boni mehr) laufen mit derselben Simulation nach. Der Bericht nennt Dauer, Obergrenze, Gewinne und Verluste, fertige Bauten und Forschung, volle Lager und wartende Entscheidungen. Ereignisse entscheiden sich nie von selbst.

## Gestaltung

* **Bild:** isometrische Pixelgrafik aus Voxelmodellen, im Spiel gerastert, eine einheitliche Palette, weiches Licht von links oben, Tag und Nacht. Keine fremden Grafiken.
* **Oberfläche:** Pergament, Holz und Metall mit harten Pixelkanten. Überschriften und Zahlen in Jersey 20, Fließtext in Alegreya Sans.
* **Bedienung:** eine Hand, Berührungsflächen ab 44 px, wichtigste Handlung unten, Einzelheiten auf Antippen.
* **Ton:** Musik, Umgebung und Effekte werden im Gerät erzeugt und folgen Zeitalter und Tageszeit.
