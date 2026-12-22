# Balancing

Dieses Dokument beschreibt, wie schnell REALMFORGE voranschreitet, warum das so ist und an welchen Zahlen man dreht. Alle Ergebnisse stammen aus Läufen des Spielerbots (`npm run balance`), keine Zahl ist geschätzt. Wo ein Wert nur vom Bot kommt und nicht von echten Spielern, steht das im Abschnitt „Bekannte Grenzen“.

## Zielkurve

Gemessen wird die Gesamtzeit seit Spielbeginn, Nächte und Pausen eingeschlossen.

| Zeitalter | Ziel | Gemessen (Profil aktiv, Seeds 1–5) |
|---|---|---|
| Dorfzeitalter | 15–20 min | 14:56–16:16 min |
| Mittelalter | 1,5–2 h | 1:40–1:49 h |
| Handelszeitalter | rund 8 h | 9:54–12:00 h |
| Königreich | rund 1,5 Tage | 1 T 12:00 h – 1 T 21:00 h |
| Imperium | rund 4 Tage | 3 T 21:00 h – 4 T 21:00 h |
| Goldenes Zeitalter | rund 10 Tage | 8 T 21:00 h – 10 T 07:00 h |

Das Goldene Zeitalter kommt meist rund einen Tag früher als angestrebt. Weiter strecken ließe es sich nur über längere Bauzeiten; dort liegen aber schon heute die längsten Wartephasen (siehe unten).

Weitere Leitlinien: In den ersten Minuten gibt es alle 10–30 s etwas zu tun, das erste Gebäude steht nach weniger als einer Minute, jeder Zustand erholt sich, keine einzelne Tätigkeit ersetzt den Ausbau, und eine zweite Dynastie ist spürbar schneller.

## Messen

```
npm run balance -- --seed 1 --tage 12                 # ein Lauf, Profil aktiv
npm run balance -- --profil gelegentlich --tage 16
npm run balance -- --seed 1 --tage 10 --dynastie 5    # nach Zeitalter 5 neu gründen, zweiten Lauf messen
npm run balance -- --seed 1 --vergleich               # Sammeln, Dauerverkauf und Feldzüge je Zeitalter
npm run balance -- --strategie ohneHand               # auch: vielHand, ohneFeldzug
npm run balance -- --protokoll                        # jede Handlung ausgeben
```

Weitere Schalter: `--bis N` endet mit dem Erreichen von Zeitalter N, `--schritt 1` rechnet Abwesenheit exakt, `--json datei` legt die Messwerte ab. Zwölf Spieltage dauern rund 45 s (vier Läufe gleichzeitig auf vier Kernen). Mehrere Seeds startet man als parallele Prozesse.

### Der Bot

`scripts/lib/bot.ts` spielt über dieselben Aktionen wie die Oberfläche und kennt keine Abkürzungen. Er folgt der Hauptquest, leitet aus Quest und nächstem Aufstieg eine Wunschliste ab, sorgt für Nahrung, Wasser und Wohnraum, verteilt Arbeiter nach fehlenden Waren, forscht, handelt, erkundet, führt Feldzüge, entscheidet Ereignisse, holt Belohnungen ab, verteilt Talente, baut Weltwunder und kann eine Dynastie gründen. Jede Handlung kostet Zeit; dazwischen sammelt er von Hand oder hilft auf Baustellen.

| Profil | Sitzungen | Sekunden je Handlung | Tippen je Sekunde | Anteil Sammeln in Zeitalter 0 / 1 / 2 / 3 / 4 / 5 / 6 |
|---|---|---|---|---|
| aktiv | sieben am Tag, 12–45 min, am ersten Tag länger | 5 | 3 | 60 / 40 / 25 / 15 / 10 / 7 / 5 % |
| gelegentlich | drei am Tag, 8–16 min | 6 | 2,5 | 55 / 35 / 20 / 12 / 8 / 5 / 3 % |
| passiv | zwei am Tag, 5–7 min | 7 | 1,5 | 45 / 20 / 5 / 0 / 0 / 0 / 0 % |

Die genauen Sitzungszeiten stehen in `PROFILES`. Zwischen den Sitzungen läuft das Reich weiter, höchstens acht Stunden am Stück (plus Boni).

**Folge für die Auswertung:** Ab dem Handelszeitalter fallen Aufstiege fast immer auf den Beginn oder das Ende einer Sitzung. Die Gesamtzeit springt deshalb in Stufen von zwei bis drei Stunden, nachts mehr. Zum Vergleich zweier Einstellungen taugt die Sitzungszeit besser.

## Formeln

| Größe | Formel | Ort |
|---|---|---|
| Baukosten Stufe n | Grundkosten × `costGrowth`^(n−1); Zusatzwaren ab `fromLevel` wachsen ab dort | `buildings.ts` |
| Baukosten weiterer Exemplare | Grundkosten × `countGrowth`^(vorhandene) | `buildings.ts` |
| Bauzeit Stufe n | `buildTime` × `buildTimeGrowth`^(n−1), geteilt durch das Bautempo | `buildings.ts` |
| Ertrag Stufe n | Grundertrag × 1,31^(n−1) (`BUILD.defaultOutputGrowth`) | `balance.ts` |
| Lager | (Grundwert + Summe der Gebäude) × (1 + 0,2 × Zeitalter) × (1 + Boni) × Warenfaktor | `balance.ts`, `STORAGE` |
| Höchste Ausbaustufe | 3 / 5 / 7 / 9 / 11 / 13 / 15 je Zeitalter | `BUILD.levelCapByAge` |
| Ertrag je Tippen | (Grundwert × (1 + Werkzeug) × 1,07^Werkzeug + 0,2 s Produktion der Ware) × (1 + Boni) | `balance.ts`, `GATHER` |
| Steuern | 0,9 Gold je Bewohner und Minute × Steuersatz, dazu feste Einnahmen aus Rathaus, Schloss und weiteren Gebäuden | `ECONOMY` |
| Ertrag je Handgriff | (`base` × (1 + Werkzeugstufe) × 1,07^Stufe + `productionSeconds` Sekunden der Produktion) × Boni, mindestens 1; Bruchteile sammeln sich in `gather.rest` und zählen beim nächsten Handgriff mit | `gathering.ts` |
| Verkaufspreis | sinkt exponentiell mit dem verkauften Warenwert relativ zur Markttiefe, erholt sich mit 20 min Zeitkonstante; die Markttiefe zählt Handelshaus und Hafen mit ihrer Stufe, auch wenn sie ruhen, sonst ließe sie sich zwischen Kauf und Verkauf umschalten | `balance-trade.ts` |
| Vermächtnispunkte | Sockel je Zeitalter (8 / 22 / 44) + Wurzelkurven für Level, Forschung, Regionen, Bewohner, Waren, Wunder | `balance-prestige.ts` |

### Was das Tempo bestimmt

1. **Zeitalter 0:** Holz und Stein. Sammeln und die ersten Betriebe tragen gleich viel.
2. **Zeitalter 1 und 2:** Forschungszeit. Es läuft nur eine Forschung zur gleichen Zeit, deshalb ist die geforderte Zahl an Technologien die verlässlichste Bremse. Daneben Holz und Bretter.
3. **Zeitalter 3 und 4:** Bretter, Stein und Ziegel sowie die Lagergröße.
4. **Zeitalter 5:** Lagergröße und Bauzeit des Schlosses, danach Gold und Ziegel.
5. **Zeitalter 6:** Bauzeit der Wunderetappen. Daneben läuft die Kette Weberei → Goldbrokat → Hofmanufaktur → Reichsinsignien.

Eine nützliche Regel: Werden Kosten, Lager und Bauzeiten bei gleicher Produktion mit demselben Faktor vervielfacht, dauert alles um genau diesen Faktor länger. So lässt sich ein Abschnitt strecken, ohne sein inneres Gefüge zu verändern.

### Lager als harte Grenze

Kosten, die nicht ins größte mögliche Lager passen, sind eine Sackgasse. Im Ausgangszustand traf das viele Endstufen: Schloss Stufe 10 kostete ein Vielfaches dessen, was selbst im letzten Zeitalter lagerbar war. Seitdem gilt und wird geprüft (`tests/integration/balance.test.ts`):

* Jede höchste Gebäudestufe passt im Goldenen Zeitalter in die Lager, auch ohne Boni aus Forschung und Talenten.
* Aufstieg, Forschung, Erkundung, Erschließung und Wunderetappen passen in die Lager des Zeitalters, in dem sie anstehen; Herausforderungen, Straßen und Außenposten spätestens ein Zeitalter später.

Deshalb haben teure Gebäude ein kleineres `costGrowth` als billige (Schloss 1,64, Schatzkammer 1,59, Rathaus 1,95).

### Goldenes Zeitalter

| Neu | Woraus | Wofür |
|---|---|---|
| Goldbrokat (Weberei) | 10 Stoff, 0,4 Goldbarren → 1,2 | Reichsinsignien, Adelsresidenz ab Stufe 4, Ruhmesprojekte, Verkauf an Veyra |
| Reichsinsignien (Hofmanufaktur) | je 1 Schmuck, Edelstein und Goldbrokat, 0,2 Essenzen → 0,6 | Ruhmesprojekte (25 im ersten, dann steigend), Verkauf an Sunhold |
| Hofgeschmeide (Hofmanufaktur) | 3 Silber, je 1,5 Goldbarren und Edelsteine → 2,4 Schmuck | entlastet die Schmiede |

Höchstens zwei Hofmanufakturen sind erlaubt. Ihre Endstufe passt mit und ohne Boni in die Lager (geprüft). In allen fünf Läufen mit dem Profil aktiv war die Aufgabe „Krone, Zepter, Mantel“ bis zum Ende der Messung erfüllt; da sie erst nach dem letzten Aufstieg kommt, ändert sie an den Zeiten oben nichts.

## Kurven

### Forschungszeit in Minuten, ohne Boni

| Zeitalter | Technologien | kürzeste | längste | Summe | Summe vorher |
|---|---|---|---|---|---|
| 1 | 12 | 6 | 18 | 123 | 20,5 |
| 2 | 15 | 21 | 54 | 486 | 162 |
| 3 | 13 | 95 | 175 | 1.680 | 525 |
| 4 | 14 | 300 | 600 | 6.000 | 1.500 |
| 5 | 14 | 1.140 | 1.980 | 21.120 | 3.520 |
| 6 | 7 | 1.440 | 2.160 | 12.240 | 3.060 |

Bibliothek, Akademie, Universität und Boni verkürzen diese Zeiten im Spiel deutlich.

### Bedingungen und Preis der Aufstiege

| Nach | Bedingungen | Preis |
|---|---|---|
| Dorfzeitalter | Rathaus 3, 40 Bewohner, 20 Gebäude | 900 Holz, 750 Stein, 500 Nahrung |
| Mittelalter | Rathaus 5, 90 Bewohner, 7 Technologien, Sägewerk, Steinmetz | 3.000 Gold, 1.300 Bretter, 1.200 Ziegel, 2.000 Nahrung |
| Handelszeitalter | Rathaus 7, 220 Bewohner, 20 Technologien, 1 Region, 250 Werkzeuge hergestellt | 20.000 Gold, 5.500 Ziegel, je 1.200 Eisen und Stoff, 350 Werkzeuge |
| Königreich | Rathaus 9, 600 Bewohner, 32 Technologien, 3 Regionen, 60.000 Gold Handelsumsatz, Zufriedenheit 50 | 180.000 Gold, 25.000 Ziegel, 4.000 Glas, 2.000 Werkzeuge, 550 Marmor, 350 Bücher |
| Imperium | Schloss 5, 1.800 Bewohner, 45 Technologien, 5 Regionen, Heeresstärke 1.200 | 2 Mio. Gold, 5.500 Marmor, 1.800 Silber, 14.000 Werkzeuge, 2.700 Waffen, 2.000 Bücher |
| Goldenes Zeitalter | Schloss 8, 4.200 Bewohner, 56 Technologien, 7 Regionen, 5 Wunderetappen, Zufriedenheit 65 | 16 Mio. Gold, 32.000 Marmor, 7.000 Goldbarren, 1.000 Schmuck, 2.000 Kristalle, 350 Artefakte |

Die Etappen eines Weltwunders dauern 10 / 15 / 20 / 31 / 39 Stunden (vorher 2 / 3 / 4 / 6 / 8).

## Ergebnisse

### Vorher und nachher

Profil aktiv. „Vorher“ ist der Ausgangszustand vor der Abstimmung, gemessen mit einem früheren Stand des Bots.

| Zeitalter | vorher, Seed 1 | vorher, Seed 2 | nachher, Seed 1 | nachher, Seed 2 |
|---|---|---|---|---|
| Dorfzeitalter | 4:29 min | 4:32 min | 14:56 min | 14:59 min |
| Mittelalter | 20:19 min | 18:18 min | 1:40 h | 1:49 h |
| Handelszeitalter | 1:00 h | 1:04 h | 9:54 h | 12:00 h |
| Königreich | 7:10 h | 7:10 h | 1 T 21:00 h | 1 T 12:14 h |
| Imperium | 1 T 02:00 h | 1 T 02:00 h | 4 T 21:00 h | 3 T 21:00 h |
| Goldenes Zeitalter | 2 T 21:00 h | 2 T 09:40 h | 10 T 07:00 h | 8 T 21:00 h |

### Profil aktiv, Gesamtzeit und Sitzungszeit

| Zeitalter | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 | Sitzungszeit |
|---|---|---|---|---|---|---|
| Dorfzeitalter | 14:56 min | 14:59 min | 15:40 min | 15:14 min | 16:16 min | 15–16 min |
| Mittelalter | 1:40 h | 1:49 h | 1:40 h | 1:40 h | 1:40 h | 1:15–1:24 h |
| Handelszeitalter | 9:54 h | 12:00 h | 9:54 h | 9:54 h | 12:00 h | 3:29–3:40 h |
| Königreich | 1 T 21:00 h | 1 T 12:14 h | 1 T 12:00 h | 1 T 12:00 h | 1 T 12:00 h | 6:09–6:29 h |
| Imperium | 4 T 21:00 h | 3 T 21:00 h | 4 T 07:00 h | 3 T 21:06 h | 4 T 07:00 h | 11:17–13:41 h |
| Goldenes Zeitalter | 10 T 07:00 h | 8 T 21:00 h | 8 T 21:00 h | 8 T 21:00 h | 9 T 09:40 h | 23:17–26:40 h |

### Andere Profile

| Zeitalter | gelegentlich, Seed 1 | gelegentlich, Seed 2 | passiv, Seed 1 | passiv, Seed 2 |
|---|---|---|---|---|
| Dorfzeitalter | 19:16 min | 18:16 min | 10:05 h | 22:04 h |
| Mittelalter | 21:30 h | 1 T 02:35 h | 4 T 10:00 h | 4 T 10:00 h |
| Handelszeitalter | 3 T 02:30 h | 2 T 21:37 h | 7 T 22:01 h | 8 T 10:00 h |
| Königreich | 6 T 10:00 h | 6 T 02:30 h | 14 T 22:00 h | 14 T 22:00 h |
| Imperium | 11 T 21:30 h | 11 T 10:00 h | nicht in 20 Tagen | nicht in 20 Tagen |
| Goldenes Zeitalter | nicht in 20 Tagen | 19 T 02:30 h | nicht in 20 Tagen | nicht in 20 Tagen |

In Sitzungszeit gerechnet kommen seltene Spieler schneller voran, weil die Abwesenheit für sie arbeitet: Das Königreich kostet aktiv gut 6 h, gelegentlich rund 4 h und passiv rund 3 h am Gerät.

### Die ersten 15 Minuten (aktiv, Seeds 1–5)

106–115 Verwaltungshandlungen, im Mittel alle 7,8–8,5 s, Median 5–7 s, längste Pause 25–29 s. Das erste Gebäude wird nach 15–17 s gesetzt.

### Längste Phase einer Sitzung ohne Verwaltungshandlung (aktiv, Seeds 1–5)

| Zeitalter | Dauer | Es fehlte meist |
|---|---|---|
| Dorfzeitalter | 40–76 s | Bauland, Technologien, Bretter |
| Mittelalter | 56–128 s | geforderte Technologien |
| Handelszeitalter | 63–84 s | Bretter, Bauzeit |
| Königreich | 56–364 s | Bauzeit des Schlosses, Bretter |
| Imperium | 217–315 s | Bauzeit von Schloss oder Wunderetappe |
| Goldenes Zeitalter | 91–147 s | Bauzeit der Wunderetappe |

Gemeint ist nur der Ausbau; Sammeln, Anfeuern, Märkte und Ereignisse bleiben in dieser Zeit möglich. Dass im Königreich und im Imperium eine Baustelle bis zu sechs Minuten lang alles andere aufhält, ist die schwächste Stelle der Kurve.

### Engpässe (aktiv, Seed 1, Sitzungszeit)

| Zeitalter | Wichtigste Engpässe |
|---|---|
| Siedlerzeit | Holz 5:35 min, Stein 3:29 min, Bauzeit Rathaus 1:26 min |
| Dorfzeitalter | Bauland 23:16 min, Holz 18:05 min, Lehm 7:23 min |
| Mittelalter | 20 Technologien 57:33 min, Holz 32:27 min, Forschungszeit Vogtei 11:58 min |
| Handelszeitalter | Bretter 1:45 h, Ziegel 21:51 min, Stein 15:50 min |
| Königreich | Ziegel 3:48 h, Bretter 1:11 h, Bauzeit Schloss 1:05 h |
| Imperium | Ziegel 8:58 h, Lehm 1:06 h, Bauzeit Wunderetappe 57:04 min |
| Goldenes Zeitalter | Bauzeit Wunderetappe 8:22 h, Gold 15:09 min, Marmor 9:33 min |

### Verlauf (aktiv, Seed 1)

| Zeit | Zeitalter | Level | Bewohner | Gold | Goldlager | Gold je min | Warenbestand (Goldwert) |
|---|---|---|---|---|---|---|---|
| 12:15 h | 3 | 22 | 288 | 36.972 | 36.972 | 462 | 1,0 Mio. |
| 1 T 13:00 h | 3 | 27 | 846 | 197.804 | 197.804 | 1.031 | 3,3 Mio. |
| 2 T 13:30 h | 4 | 31 | 1.868 | 483.363 | 483.363 | 4.276 | 10,1 Mio. |
| 4 T 02:02 h | 4 | 34 | 2.005 | 2.075.888 | 2.075.888 | 5.859 | 31,9 Mio. |
| 6 T 03:10 h | 5 | 38 | 3.371 | 2.341.490 | 2.341.490 | 9.525 | 60,9 Mio. |
| 8 T 04:10 h | 5 | 42 | 3.991 | 19.797.899 | 19.797.899 | 11.581 | 145,3 Mio. |
| 10 T 17:30 h | 6 | 44 | 6.405 | 9.439.382 | 23.748.945 | 14.582 | 209,2 Mio. |
| 11 T 23:42 h | 6 | 45 | 6.405 | 6.846.495 | 23.748.945 | 15.761 | 243,4 Mio. |

In diesem Lauf bremsten im Königreich und im Imperium die Ziegel; das Gold sammelte sich derweil an und floss erst in den Aufstieg.

## Kein Königsweg

Goldwert je Minute, Momentaufnahme gegen Ende des Zeitalters (aktiv, Seed 1). In Klammern der Anteil an der laufenden Produktion. „Dauerverkauf“ nimmt an, dass eine Stunde lang jede Minute so viel wie möglich von der jeweils besten Ware verkauft wird und ihr Lager immer voll ist.

| Zeitalter | Produktion | Goldfluss | Sammeln, 3-mal je Sekunde | Dauerverkauf | Bester Feldzug |
|---|---|---|---|---|---|
| Dorfzeitalter | 849 | 106 | 8.169 (962 %) | 79 (9 %) | – |
| Mittelalter | 4.585 | 222 | 11.223 (245 %) | 168 (4 %) | – |
| Handelszeitalter | 4.395 | 1.033 | 16.452 (374 %) | 787 (18 %) | 898 (20 %) |
| Königreich | 13.308 | 4.405 | 21.388 (161 %) | 2.254 (17 %) | 4.269 (32 %) |
| Imperium | 39.963 | 10.727 | 33.624 (84 %) | 6.548 (16 %) | 12.794 (32 %) |
| Goldenes Zeitalter | 290.127 | 15.597 | 168.269 (58 %) | 16.383 (6 %) | 126.513 (44 %) |

Die Produktion schwankt zwischen zwei Messpunkten stark, weil Betriebe mit vollem Lager stillstehen; die Anteile sind Größenordnungen.

* **Sammeln** ist früh die wichtigste Quelle und später eine Hilfe. Es liefert nur Rohstoffe, Nahrung und Gold, während ab dem Handelszeitalter verarbeitete Waren und Bauzeiten bremsen. Mit dem früheren Werkzeugwachstum (1,22 statt 1,07) lag der Wert bei sonst fast gleichen Zahlen im Königreich bei 95.159 und im Imperium bei 97.297 je Minute, mehr als die gesamte Produktion (14.025 und 68.309). Der Grundwert für Gold stieg später von 0,5 auf 1, weil der Geldbeutel auf Stufe 1 sonst nichts brachte. „Fast nur sammeln“ wurde dadurch kaum schneller: Das Goldene Zeitalter kam bei Seed 1 nach 8 T 10 h statt 8 T 21 h, bei Seed 2 nach 8 T 7 h statt 8 T 10 h (Vergleich mit demselben Bot).
* **Verkauf** einer einzigen Ware trägt höchstens ein knappes Fünftel der Produktion bei, weil der Preis nachgibt.
* **Feldzüge** lohnen sich, ersetzen aber nichts: Es ist immer nur ein Heer unterwegs, und der Spitzenwert im Goldenen Zeitalter besteht fast ganz aus Nahrung.

Ganze Läufe mit einseitiger Spielweise (Seed 1):

| Zeitalter | normal | fast nur sammeln | ab dem Dorf nie sammeln | keine Feldzüge |
|---|---|---|---|---|
| Dorfzeitalter | 14:56 min | 13:42 min | 14:56 min | 14:56 min |
| Mittelalter | 1:40 h | 1:40 h | 1:49 h | 1:40 h |
| Handelszeitalter | 9:54 h | 9:54 h | 12:00 h | 9:54 h |
| Königreich | 1 T 21:00 h | 1 T 12:00 h | 1 T 21:00 h | 1 T 21:00 h |
| Imperium | 4 T 21:00 h | 4 T 07:00 h | 5 T 07:00 h | 4 T 07:00 h |
| Goldenes Zeitalter | 10 T 07:00 h | 8 T 09:41 h | 10 T 04:30 h | 10 T 07:00 h |

„Normal“ streut stärker als „fast nur sammeln“: Mit den Seeds 1 bis 3 erreicht der Vielsammler das Goldene Zeitalter nach 8 T 7 h bis 8 T 10 h, der normale Lauf nach 8 T 21 h bis 10 T 7 h. Fleißiges Sammeln lohnt sich also bis zuletzt etwas mehr als gedacht.

Handel lässt sich nicht abwählen: Hauptquest und Aufstieg zum Königreich verlangen Routen und 60.000 Gold Umsatz.

## Dynastien

Der Bot gründet sofort nach dem Aufstieg neu und kauft vor allem Produktion, Forschung, Bautempo und Lager. Faktor = Zeit der ersten geteilt durch Zeit der zweiten Dynastie, in Klammern nach Sitzungszeit.

| Neugründung nach | Punkte | Dorf | Mittelalter | Handel | Königreich | Imperium | Goldenes Zeitalter |
|---|---|---|---|---|---|---|---|
| Königreich, Seed 1 | 23 | 1,40 (1,40) | 1,99 (1,49) | 1,89 (1,44) | 1,58 (1,35) | | |
| Königreich, Seed 2 | 23 | 1,57 (1,57) | 2,25 (1,73) | 1,71 (1,47) | 1,27 (1,32) | | |
| Imperium, Seed 1 | 42 | 1,65 (1,65) | 2,28 (1,71) | 1,98 (1,61) | 2,14 (1,59) | 1,95 (1,60) | |
| Imperium, Seed 2 | 42 | 1,79 (1,79) | 2,51 (1,94) | 2,40 (1,69) | 1,73 (1,56) | 1,35 (1,27) | |
| Goldenes Zeitalter, Seed 1 | 98 | 2,11 (2,11) | 2,91 (2,18) | 3,05 (1,68) | 3,75 (1,77) | 2,34 (1,96) | 2,02 (1,89) |

Die Neugründung direkt nach dem Königreich lohnt sich, beschleunigt den Weg dorthin zurück aber nur um rund 30–60 %. Wer bis zum Imperium wartet, bekommt fast doppelt so viele Punkte.

Vier Dynastien nacheinander, jede bis weit ins Goldene Zeitalter gespielt (14, 10, 10 und 20 Tage; Zeiten für Seed 1 / Seed 2):

| Dynastie | Königreich | Imperium | Goldenes Zeitalter | Punkte bei der Gründung |
|---|---|---|---|---|
| 1 | 1 T 21:00 h / 1 T 12:14 h | 4 T 21:00 h / 3 T 21:00 h | 10 T 07:00 h / 8 T 21:00 h | 121 / 124 |
| 2 | 12:00 h / 12:00 h | 2 T 04:33 h / 2 T 04:30 h | 5 T 09:40 h / 5 T 21:00 h | 150 / 150 |
| 3 | 9:20 h / 9:20 h | 1 T 21:00 h / 1 T 21:00 h | 4 T 21:00 h / 4 T 21:00 h | 153 / 153 |
| 4 | 9:20 h / 7:00 h | 1 T 21:00 h / 1 T 21:00 h | 4 T 02:00 h / 4 T 02:00 h | – |

Ab der dritten Dynastie wird es kaum noch schneller: Dann bestimmen Bauzeiten und der Tagesplan des Bots das Tempo. Der Spielstand blieb dabei unter 111 KB.

## Keine Sackgassen

`tests/integration/balance.test.ts` ruiniert Reiche in der Siedlerzeit, im Dorf- und im Handelszeitalter und lässt sie acht Stunden allein, danach spielt der Bot 20 Minuten weiter. Geprüft werden: kein Gold; weder Nahrung noch Wasser; leere Lager ohne einen einzigen Arbeiter; volle Lager; verlorene Überfälle ohne Truppen. In jedem Fall fließt wieder Gold, das Volk stirbt nicht aus und der Ausbau geht weiter. Dafür sorgen:

* Steuern und Rathaus bringen Gold ohne jede Ware.
* Das Volk sinkt nie unter 40 % des Wohnraums und nie unter drei.
* Holz, Stein, Lehm, Nahrung und Gold lassen sich immer von Hand sammeln.
* Überfälle rauben höchstens 6 % von drei Beständen.

## Stellschrauben

| Ziel | Zahl | Wirkung |
|---|---|---|
| Zeitalter 1 verschieben | Bewohner, Gebäude und Preis in `ages.ts`; Baukosten der Gebäude aus Zeitalter 0 | feinfühlig, wirkt auf Minuten genau |
| Zeitalter 2 und 3 | Forschungsminuten in `techs.ts` und geforderte Technologien | stark; Rahmen in `progression-data.test.ts` mitziehen |
| Zeitalter 4 und 5 | Baukosten, Schlossstufe, Bewohner, Goldpreis | mittel; Lagergrenzen beachten |
| Zeitalter 6 | Bauzeit von Schloss und Wundern, verlangte Etappen | stark, verlängert aber Wartephasen |
| Alles gleichmäßig strecken | Kosten, Lager und Zeiten mit demselben Faktor | siehe „Was das Tempo bestimmt“ |
| Bedeutung des Sammelns | `GATHER.toolGrowth`, `productionSeconds`; `base` je Ware | `toolGrowth` wirkt exponentiell |
| Wert des Handels | `MARKET.depthByAge`, `recovery` | |
| Tempo späterer Dynastien | `effectsPerRank` in `prestige.ts`, `PRESTIGE.agePoints` | |
| Seltenere Rückkehr belohnen | Lagerwachstum (`storage.growth`), `TIME.offlineCapHours` | verschiebt gelegentlich und passiv stärker als aktiv |

Nach jeder Änderung: `npx vitest run`, dann mindestens drei Seeds mit `npm run balance`.

## Bekannte Grenzen

* **Der Bot ist kein Mensch.** Er übersieht nichts, zögert nie und kennt alle Kosten. Echte Spieler werden vor allem in den ersten zwei Stunden langsamer sein. Zahlen aus Tests mit Menschen gibt es noch nicht.
* **Vergröberte Abwesenheit.** Standardmäßig rechnet das Skript Abwesenheit in Schritten von 10 s. Bei einem früheren Stand der Zahlen erreichte Seed 1 mit exakten Schritten dieselben Zeiten bis zum Königreich, das Imperium aber erst nach 4 T 07:00 h statt 3 T 21:03 h (Sitzungszeit 12:16 h statt 11:20 h). Bei Seed 2 lagen alle Zeiten bis zum Imperium höchstens vier Minuten auseinander. Abweichungen um eine Sitzung sind also möglich. Das Spiel selbst rechnet immer exakt.
* **Sitzungsraster.** Fünf Seeds zeigen fast dieselben Gesamtzeiten, weil alle denselben Tagesplan haben. Das ist kein Beleg für geringe Streuung unter echten Spielern.
* **Goldenes Zeitalter.** Gemessen wurde bis Tag 12, bei den Seeds 1 und 2 bis Tag 14. Zwei längere Läufe (dieselben Seeds, 24 Tage) vollendeten alle drei Weltwunder nach 17 T 20 h und 16 T 20 h; das erste Ruhmesprojekt gelang rund einen halben Tag nach dem letzten Aufstieg. Danach bleiben Ruhmesprojekte (14 und 18 bis Tag 24), der Ausbau und die nächste Dynastie.
* **Wölfe am Waldrand** bringen im Goldenen Zeitalter viel Nahrung, weil die Beute an der Produktion hängt. Da Nahrung dann nicht mehr knapp ist, bleibt es dabei.
* **Mehr als zwei Dynastien** wurden nur mit zwei Seeds gemessen, siehe unten. Es dauert rund fünf Gründungen aus dem Goldenen Zeitalter, bis alle Vermächtnisse (zusammen 688 Punkte) erworben sind.
