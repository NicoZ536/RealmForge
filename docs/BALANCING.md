# Balancing

Dieses Dokument beschreibt, wie schnell REALMFORGE voranschreitet, warum das so ist und an welchen Zahlen man dreht. Alle Ergebnisse stammen aus Läufen des Spielerbots (`npm run balance`), keine Zahl ist geschätzt. Wo ein Wert nur vom Bot kommt und nicht von echten Spielern, steht das im Abschnitt „Bekannte Grenzen“.

## Zielkurve

Gemessen wird die Gesamtzeit seit Spielbeginn, Nächte und Pausen eingeschlossen.

| Zeitalter | Ziel | Gemessen (Profil aktiv, Seeds 1–5) |
|---|---|---|
| Dorfzeitalter | 15–20 min | 14:50–16:33 min |
| Mittelalter | 1,5–2 h | 1:14–1:40 h |
| Handelszeitalter | rund 8 h | 9:20–9:24 h |
| Königreich | rund 1,5 Tage | 1 T 10:24 h – 1 T 12:00 h |
| Imperium | rund 4 Tage | 3 T 21:00 h – 3 T 21:06 h |
| Goldenes Zeitalter | rund 10 Tage | 8 T 07:00 h – 8 T 21:00 h |

Das Goldene Zeitalter kommt ein bis zwei Tage früher als angestrebt. Weiter strecken ließe es sich nur über längere Bauzeiten; dort liegen aber schon heute die längsten Wartephasen (siehe unten).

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
| Steuern | 0,9 Gold je Einwohner und Minute × Steuersatz, dazu feste Einnahmen aus Rathaus, Schloss und weiteren Gebäuden | `ECONOMY` |
| Verkaufspreis | sinkt exponentiell mit dem verkauften Warenwert relativ zur Markttiefe, erholt sich mit 20 min Zeitkonstante | `balance-trade.ts` |
| Vermächtnispunkte | Sockel je Zeitalter (8 / 22 / 44) + Wurzelkurven für Level, Forschung, Regionen, Einwohner, Waren, Wunder | `balance-prestige.ts` |

### Was das Tempo bestimmt

1. **Zeitalter 0:** Holz und Stein. Sammeln und die ersten Betriebe tragen gleich viel.
2. **Zeitalter 1 und 2:** Forschungszeit. Es läuft nur eine Forschung zur gleichen Zeit, deshalb ist die geforderte Zahl an Technologien die verlässlichste Bremse. Daneben Holz und Bretter.
3. **Zeitalter 3 und 4:** Bretter, Stein und Ziegel sowie die Lagergröße.
4. **Zeitalter 5:** Lagergröße und Bauzeit des Schlosses, danach Gold und Ziegel.
5. **Zeitalter 6:** Bauzeit der Wunderetappen.

Eine nützliche Regel: Werden Kosten, Lager und Bauzeiten bei gleicher Produktion mit demselben Faktor vervielfacht, dauert alles um genau diesen Faktor länger. So lässt sich ein Abschnitt strecken, ohne sein inneres Gefüge zu verändern.

### Lager als harte Grenze

Kosten, die nicht ins größte mögliche Lager passen, sind eine Sackgasse. Im Ausgangszustand traf das viele Endstufen: Schloss Stufe 10 kostete ein Vielfaches dessen, was selbst im letzten Zeitalter lagerbar war. Seitdem gilt und wird geprüft (`tests/integration/balance.test.ts`):

* Jede höchste Gebäudestufe passt im Goldenen Zeitalter in die Lager, auch ohne Boni aus Forschung und Talenten.
* Aufstieg, Forschung, Erkundung, Erschließung und Wunderetappen passen in die Lager des Zeitalters, in dem sie anstehen; Herausforderungen, Straßen und Außenposten spätestens ein Zeitalter später.

Deshalb haben teure Gebäude ein kleineres `costGrowth` als billige (Schloss 1,64, Schatzkammer 1,59, Rathaus 1,95).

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
| Dorfzeitalter | Rathaus 3, 40 Einwohner, 20 Gebäude | 900 Holz, 750 Stein, 500 Nahrung |
| Mittelalter | Rathaus 5, 90 Einwohner, 7 Technologien, Sägewerk, Steinmetz | 3.000 Gold, 1.300 Bretter, 1.200 Ziegel, 2.000 Nahrung |
| Handelszeitalter | Rathaus 7, 220 Einwohner, 20 Technologien, 1 Region, 250 Werkzeuge hergestellt | 20.000 Gold, 5.500 Ziegel, je 1.200 Eisen und Stoff, 350 Werkzeuge |
| Königreich | Rathaus 9, 600 Einwohner, 32 Technologien, 3 Regionen, 60.000 Gold Handelsumsatz, Zufriedenheit 50 | 180.000 Gold, 25.000 Ziegel, 4.000 Glas, 2.000 Werkzeuge, 550 Marmor, 350 Bücher |
| Imperium | Schloss 5, 1.800 Einwohner, 45 Technologien, 5 Regionen, Heeresstärke 1.200 | 2 Mio. Gold, 5.500 Marmor, 1.800 Silber, 14.000 Werkzeuge, 2.700 Waffen, 2.000 Bücher |
| Goldenes Zeitalter | Schloss 8, 4.200 Einwohner, 56 Technologien, 7 Regionen, 5 Wunderetappen, Zufriedenheit 65 | 16 Mio. Gold, 32.000 Marmor, 7.000 Goldbarren, 1.000 Schmuck, 2.000 Kristalle, 350 Artefakte |

Die Etappen eines Weltwunders dauern 10 / 15 / 20 / 31 / 39 Stunden (vorher 2 / 3 / 4 / 6 / 8).

## Ergebnisse

### Vorher und nachher

Beide Fassungen mit demselben Bot, Profil aktiv.

| Zeitalter | vorher, Seed 1 | vorher, Seed 2 | nachher, Seed 1 | nachher, Seed 2 |
|---|---|---|---|---|
| Dorfzeitalter | 4:29 min | 4:32 min | 14:55 min | 14:51 min |
| Mittelalter | 20:19 min | 18:18 min | 1:40 h | 1:40 h |
| Handelszeitalter | 1:00 h | 1:04 h | 9:20 h | 9:24 h |
| Königreich | 7:10 h | 7:10 h | 1 T 12:00 h | 1 T 12:00 h |
| Imperium | 1 T 02:00 h | 1 T 02:00 h | 3 T 21:03 h | 3 T 21:00 h |
| Goldenes Zeitalter | 2 T 21:00 h | 2 T 09:40 h | 8 T 07:00 h | 8 T 21:00 h |

### Profil aktiv, Gesamtzeit und Sitzungszeit

| Zeitalter | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 5 | Sitzungszeit |
|---|---|---|---|---|---|---|
| Dorfzeitalter | 14:55 min | 14:51 min | 14:50 min | 16:33 min | 16:29 min | 15–17 min |
| Mittelalter | 1:40 h | 1:40 h | 1:14 h | 1:40 h | 1:40 h | 1:14–1:15 h |
| Handelszeitalter | 9:20 h | 9:24 h | 9:20 h | 9:20 h | 9:20 h | 2:55–2:59 h |
| Königreich | 1 T 12:00 h | 1 T 12:00 h | 1 T 10:24 h | 1 T 12:00 h | 1 T 12:00 h | 6:08–6:09 h |
| Imperium | 3 T 21:03 h | 3 T 21:00 h | 3 T 21:00 h | 3 T 21:06 h | 3 T 21:03 h | 11:17–11:23 h |
| Goldenes Zeitalter | 8 T 07:00 h | 8 T 21:00 h | 8 T 21:00 h | 8 T 21:00 h | 8 T 07:00 h | 21:52–23:17 h |

### Andere Profile

| Zeitalter | gelegentlich, Seed 1 | gelegentlich, Seed 2 | passiv, Seed 1 | passiv, Seed 2 |
|---|---|---|---|---|
| Dorfzeitalter | 19:22 min | 19:16 min | 10:04 h | 22:00 h |
| Mittelalter | 1 T 10:00 h | 1 T 02:35 h | 3 T 22:00 h | 3 T 22:00 h |
| Handelszeitalter | 3 T 10:00 h | 3 T 02:30 h | 7 T 10:00 h | 7 T 10:00 h |
| Königreich | 6 T 21:30 h | 6 T 10:00 h | 14 T 10:00 h | 14 T 22:00 h |
| Imperium | 11 T 21:30 h | 11 T 10:00 h | nicht in 20 Tagen | nicht in 20 Tagen |

In Sitzungszeit gerechnet kommen seltene Spieler schneller voran, weil die Abwesenheit für sie arbeitet: Das Königreich kostet aktiv gut 6 h, gelegentlich rund 4 h und passiv rund 3 h am Gerät.

### Die ersten 15 Minuten (aktiv, Seeds 1–5)

102–112 Verwaltungshandlungen, im Mittel alle 8,0–8,8 s, Median 7 s, längste Pause 29–33 s. Das erste Gebäude wird nach 15–17 s gesetzt.

### Längste Phase einer Sitzung ohne Verwaltungshandlung (aktiv, Seeds 1–5)

| Zeitalter | Dauer | Es fehlte meist |
|---|---|---|
| Dorfzeitalter | 36–84 s | Forschung, Holz |
| Mittelalter | 60–88 s | Forschung |
| Handelszeitalter | 84–91 s | Bauzeit der Bank |
| Königreich | 42–140 s | Stein, Bretter, Forschung |
| Imperium | 322–329 s | Bauzeit von Schloss oder Wunderetappe |
| Goldenes Zeitalter | 105–203 s | Bauzeit der Wunderetappe |

Gemeint ist nur der Ausbau; Sammeln, Anfeuern, Märkte und Ereignisse bleiben in dieser Zeit möglich. Dass im Imperium eine Baustelle fünf Minuten lang alles andere aufhält, ist die schwächste Stelle der Kurve.

### Engpässe (aktiv, Seed 1, Sitzungszeit)

| Zeitalter | Wichtigste Engpässe |
|---|---|
| Siedlerzeit | Holz 6:07 min, Stein 2:20 min, Bauzeit Rathaus 1:45 min |
| Dorfzeitalter | Holz 32:49 min, 6 Technologien 12:09 min, Lehm 4:08 min |
| Mittelalter | Holz 39:15 min, 20 Technologien 25:08 min, Bier 9:01 min |
| Handelszeitalter | Bretter 1:18 h, Bauzeit Bank 41:43 min, Holz 31:01 min |
| Königreich | Bretter 1:23 h, Stein 55:51 min, Lagergröße 50:23 min |
| Imperium | Lagergröße 3:16 h, Bauzeit Schloss 2:22 h, Gold 2:11 h |
| Goldenes Zeitalter | Bauzeit Wunderetappe 8:27 h, Marmor 19:00 min, Gold 11:45 min |

### Verlauf (aktiv, Seed 1)

| Zeit | Zeitalter | Level | Einwohner | Gold | Goldlager | Gold je min | Warenbestand (Goldwert) |
|---|---|---|---|---|---|---|---|
| 12:15 h | 3 | 23 | 284 | 38.526 | 38.526 | 425 | 1,1 Mio. |
| 1 T 12:50 h | 4 | 29 | 876 | 103.300 | 228.684 | 1.003 | 4,2 Mio. |
| 2 T 13:20 h | 4 | 31 | 1.556 | 630.303 | 630.303 | 3.769 | 15,2 Mio. |
| 4 T 01:52 h | 5 | 35 | 2.154 | 1.495.051 | 2.306.542 | 6.215 | 41,7 Mio. |
| 6 T 03:00 h | 5 | 39 | 4.349 | 983.120 | 3.844.983 | 11.501 | 88,3 Mio. |
| 8 T 04:00 h | 5 | 43 | 4.468 | 21.589.950 | 21.589.950 | 10.233 | 221,0 Mio. |
| 9 T 04:30 h | 6 | 44 | 6.526 | 6.436.171 | 23.748.945 | 15.657 | 240,7 Mio. |
| 11 T 23:42 h | 6 | 46 | 6.862 | 3.558.445 | 23.748.945 | 17.340 | 266,0 Mio. |

Gold bleibt im Imperium zeitweise knapp und sammelt sich nur an, solange Schloss oder Wunder in Arbeit sind.

## Kein Königsweg

Goldwert je Minute, Momentaufnahme gegen Ende des Zeitalters (aktiv, Seed 1). In Klammern der Anteil an der laufenden Produktion. „Dauerverkauf“ nimmt an, dass eine Stunde lang jede Minute so viel wie möglich von der jeweils besten Ware verkauft wird und ihr Lager immer voll ist.

| Zeitalter | Produktion | Goldfluss | Sammeln, 3-mal je Sekunde | Dauerverkauf | Bester Feldzug |
|---|---|---|---|---|---|
| Dorfzeitalter | 424 | 107 | 6.566 (1.548 %) | 63 (15 %) | – |
| Mittelalter | 1.782 | 343 | 8.640 (485 %) | 134 (8 %) | 249 (14 %) |
| Handelszeitalter | 8.973 | 911 | 11.981 (134 %) | 714 (8 %) | 820 (9 %) |
| Königreich | 17.518 | 5.631 | 17.050 (97 %) | 2.002 (11 %) | 5.352 (31 %) |
| Imperium | 40.540 | 10.903 | 27.187 (67 %) | 5.844 (14 %) | 12.816 (32 %) |
| Goldenes Zeitalter | 159.072 | 17.125 | 76.032 (48 %) | 17.294 (11 %) | 60.148 (38 %) |

Die Produktion schwankt zwischen zwei Messpunkten stark, weil Betriebe mit vollem Lager stillstehen; die Anteile sind Größenordnungen.

* **Sammeln** ist früh die wichtigste Quelle und später eine Hilfe. Es liefert nur Rohstoffe, Nahrung und Gold, während ab dem Handelszeitalter verarbeitete Waren und Bauzeiten bremsen. Mit dem früheren Werkzeugwachstum (1,22 statt 1,07) lag der Wert bei sonst fast gleichen Zahlen im Königreich bei 95.159 und im Imperium bei 97.297 je Minute, mehr als die gesamte Produktion (14.025 und 68.309).
* **Verkauf** einer einzigen Ware trägt höchstens ein Sechstel der Produktion bei, weil der Preis nachgibt.
* **Feldzüge** lohnen sich, ersetzen aber nichts: Es ist immer nur ein Heer unterwegs, und der Spitzenwert im Goldenen Zeitalter besteht fast ganz aus Nahrung.

Ganze Läufe mit einseitiger Spielweise (Seed 1):

| Zeitalter | normal | fast nur sammeln | ab dem Dorf nie sammeln | keine Feldzüge |
|---|---|---|---|---|
| Dorfzeitalter | 14:55 min | 13:45 min | 14:55 min | 14:55 min |
| Mittelalter | 1:40 h | 1:40 h | 1:47 h | 1:40 h |
| Handelszeitalter | 9:20 h | 9:20 h | 9:54 h | 9:20 h |
| Königreich | 1 T 12:00 h | 1 T 10:22 h | 1 T 12:00 h | 1 T 12:00 h |
| Imperium | 3 T 21:03 h | 3 T 21:00 h | 3 T 21:00 h | 4 T 07:00 h |
| Goldenes Zeitalter | 8 T 07:00 h | 8 T 21:00 h | 8 T 21:00 h | 9 T 07:00 h |

Handel lässt sich nicht abwählen: Hauptquest und Aufstieg zum Königreich verlangen Routen und 60.000 Gold Umsatz.

## Dynastien

Der Bot gründet sofort nach dem Aufstieg neu und kauft vor allem Produktion, Forschung, Bautempo und Lager. Faktor = Zeit der ersten geteilt durch Zeit der zweiten Dynastie, in Klammern nach Sitzungszeit.

| Neugründung nach | Punkte | Dorf | Mittelalter | Handel | Königreich | Imperium | Goldenes Zeitalter |
|---|---|---|---|---|---|---|---|
| Königreich, Seed 1 | 23 | 1,53 (1,53) | 1,99 (1,49) | 1,77 (1,20) | 1,38 (1,37) | | |
| Königreich, Seed 2 | 23 | 1,62 (1,62) | 2,02 (1,52) | 1,77 (1,20) | 1,53 (1,44) | | |
| Imperium, Seed 1 | 42 | 1,59 (1,59) | 2,16 (1,62) | 1,87 (1,35) | 1,53 (1,43) | 1,35 (1,28) | |
| Imperium, Seed 2 | 42 | 1,69 (1,69) | 2,27 (1,71) | 1,88 (1,38) | 1,71 (1,51) | 1,69 (1,51) | |
| Goldenes Zeitalter, Seed 1 | 97 | 2,04 (2,04) | 2,86 (2,15) | 2,94 (1,45) | 3,00 (1,68) | 1,86 (1,63) | 1,70 (1,60) |

Die Neugründung direkt nach dem Königreich lohnt sich, beschleunigt den Weg dorthin zurück aber nur um rund 40–50 %. Wer bis zum Imperium wartet, bekommt fast doppelt so viele Punkte.

## Keine Sackgassen

`tests/integration/balance.test.ts` ruiniert Reiche in der Siedlerzeit, im Dorf- und im Handelszeitalter und lässt sie acht Stunden allein, danach spielt der Bot 20 Minuten weiter. Geprüft werden: kein Gold; weder Nahrung noch Wasser; leere Lager ohne einen einzigen Arbeiter; volle Lager; verlorene Überfälle ohne Truppen. In jedem Fall fließt wieder Gold, die Bevölkerung stirbt nicht aus und der Ausbau geht weiter. Dafür sorgen:

* Steuern und Rathaus bringen Gold ohne jede Ware.
* Die Bevölkerung sinkt nie unter 40 % des Wohnraums und nie unter drei.
* Holz, Stein, Lehm, Nahrung und Gold lassen sich immer von Hand sammeln.
* Überfälle rauben höchstens 6 % von drei Beständen.

## Stellschrauben

| Ziel | Zahl | Wirkung |
|---|---|---|
| Zeitalter 1 verschieben | Einwohner, Gebäude und Preis in `ages.ts`; Baukosten der Gebäude aus Zeitalter 0 | feinfühlig, wirkt auf Minuten genau |
| Zeitalter 2 und 3 | Forschungsminuten in `techs.ts` und geforderte Technologien | stark; Rahmen in `progression-data.test.ts` mitziehen |
| Zeitalter 4 und 5 | Baukosten, Schlossstufe, Einwohner, Goldpreis | mittel; Lagergrenzen beachten |
| Zeitalter 6 | Bauzeit von Schloss und Wundern, verlangte Etappen | stark, verlängert aber Wartephasen |
| Alles gleichmäßig strecken | Kosten, Lager und Zeiten mit demselben Faktor | siehe „Was das Tempo bestimmt“ |
| Bedeutung des Sammelns | `GATHER.toolGrowth`, `productionSeconds`; `base` je Ware (Gold 0,5) | `toolGrowth` wirkt exponentiell |
| Wert des Handels | `MARKET.depthByAge`, `recovery` | |
| Tempo späterer Dynastien | `effectsPerRank` in `prestige.ts`, `PRESTIGE.agePoints` | |
| Seltenere Rückkehr belohnen | Lagerwachstum (`storage.growth`), `TIME.offlineCapHours` | verschiebt gelegentlich und passiv stärker als aktiv |

Nach jeder Änderung: `npx vitest run`, dann mindestens drei Seeds mit `npm run balance`.

## Bekannte Grenzen

* **Der Bot ist kein Mensch.** Er übersieht nichts, zögert nie und kennt alle Kosten. Echte Spieler werden vor allem in den ersten zwei Stunden langsamer sein. Zahlen aus Tests mit Menschen gibt es noch nicht.
* **Vergröberte Abwesenheit.** Standardmäßig rechnet das Skript Abwesenheit in Schritten von 10 s. Mit exakten Schritten erreichte Seed 1 dieselben Zeiten bis zum Königreich, das Imperium aber erst nach 4 T 07:00 h statt 3 T 21:03 h (Sitzungszeit 12:16 h statt 11:20 h). Bei Seed 2 lagen alle Zeiten bis zum Imperium höchstens vier Minuten auseinander. Abweichungen um eine Sitzung sind also möglich. Das Spiel selbst rechnet immer exakt.
* **Sitzungsraster.** Fünf Seeds zeigen fast dieselben Gesamtzeiten, weil alle denselben Tagesplan haben. Das ist kein Beleg für geringe Streuung unter echten Spielern.
* **Goldenes Zeitalter.** Gemessen wurde bis Tag 12. Bis zur Vollendung aller Wunder und zu Ruhmesprojekten gibt es keine Messung.
* **Wölfe am Waldrand** bringen im Goldenen Zeitalter viel Nahrung, weil die Beute an der Produktion hängt. Da Nahrung dann nicht mehr knapp ist, bleibt es dabei.
* **Mehr als zwei Dynastien** wurden nicht gemessen. Ausgebaute Vermächtnisse (Produktion bis +200 %, Forschung bis +200 %, Bautempo bis +150 %) dürften die Kurve weiter stauchen.
