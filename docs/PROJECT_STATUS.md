# Projektstatus

Einstieg für jede weitere Arbeitssitzung. Ergänzend: [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [BALANCING.md](BALANCING.md).

## Phase

Alle Entwicklungsphasen sind abgeschlossen. Das Spiel ist von der Siedlerzeit bis zu Weltwundern, Ruhmesprojekten und Dynastien spielbar. Offen sind die Veröffentlichung und die Prüfung auf einem echten iPhone.

## Fertige Systeme

| System | Umfang |
|---|---|
| Darstellung | isometrische Pixelgrafik aus eigenen Voxelmodellen, vier Ausbauformen, Bewohner, Tag und Nacht, Stimmungen durch Ereignisse, vollendete Wunder als Kulisse |
| Sammeln | sechs Handgriffe, Glückstreffer, Fleißrausch, Werkzeuge |
| Bauen | Platzieren, Drehen, Versetzen, Ausbauen, Abreißen, Bautrupps, Mithelfen, alle geforderten Zustände |
| Produktion | Ketten, Rezeptwahl, Aufträge, Prioritäten, Engpassanalyse |
| Volk | Zuzug, zehn Berufe, Ausbildung, acht Zufriedenheitsfaktoren, Feste, automatische Verteilung |
| Wirtschaft | Steuern, Löhne, Unterhalt, Netto je Minute und Stunde, Kassenbuch der letzten Stunde |
| Handel | Markt mit begründeten Preisen, Händler, Aufträge, Routen |
| Forschung | 75 Technologien in sieben Zweigen, Warteschlange, Talente |
| Zeitalter | sieben, mit Bedingungen, Bildern und Freischaltungen |
| Karte | neun Regionen, Straßen, Außenposten, Regionalbauten, Herausforderungen |
| Diplomatie und Heer | fünf Reiche, Verträge, Bündnisse, Missionen, Forderungen, fünf Truppen, Feldzüge, Überfälle |
| Aufgaben und Ereignisse | Haupt-, Neben-, Tages- und Wochenaufgaben, Errungenschaften, 68 Ereignisse |
| Endspiel | drei Weltwunder, Ruhmesprojekte, Dynastien mit Vermächtnissen und Erbschaften |
| Abwesenheit | bis acht Stunden, dieselbe Simulation, Bericht |
| Spielstände | mehrere Plätze, automatisch und von Hand, Sicherungen, Export und Import, Versionierung, Prüfsummen, Reparatur, Schutz bei mehreren Tabs |
| Ton | im Gerät erzeugte Musik, Umgebung und Effekte |
| App | installierbar, offline spielbar, Hinweis auf neue Versionen, nur Hochformat |

## Prüfungen

```
npm run check      # Typen, Lint, Unit- und Integrationstests, Build
npm run build && npm run e2e -- --trace off
npm run balance -- --seed 1 --tage 12
```

Die Browser-Tests laufen gegen den fertigen Build unter dem Unterpfad `/RealmForge/`, bei 393×852 und in Auswahl bei 375×667.

## Technische Entscheidungen

* **Eine Simulation.** Fester Schritt von einer Sekunde, ohne DOM, Zufall aus dem Spielstand. Online und offline laufen durch denselben Code.
* **Zustand in place.** Der Spielstand ist reines JSON und wird direkt verändert; `derived()` hält Abgeleitetes vor, `touch()` verwirft es. Die Oberfläche ändert nur über `act()`.
* **Daten statt Sonderfälle.** Boni laufen über `ModKey`, Bedingungen über Kennzahlen. Neue Inhalte brauchen meist nur Einträge in `src/game/data`.
* **Grafik zur Laufzeit.** Modelle werden in Web Workern gerastert. Es gibt keine Bilddateien außer den App-Symbolen.
* **Eil-Sicherung.** Beim Verlassen der Seite wird zusätzlich synchron in `localStorage` notiert, weil IndexedDB-Schreibvorgänge dabei verloren gehen können.
* **Schriften:** Jersey 20 und Alegreya Sans, beide frei lizenziert und mitgeliefert.

## Bekannte Grenzen

* Auf einem echten iPhone wurde nicht getestet. Geprüft ist das Spiel in Chromium und in WebKitGTK 2.52, das Layout-, JavaScript- und IndexedDB-Code mit Safari teilt. Offen sind dort Touch-Gesten (Scrollen der Karte ab einem Namensschild), Tastatur beim Benennen, Teilen-Menü, Ton nach Anrufen und Bildrate.
* Vorausgesetzt wird Safari ab 16.4. Vor Safari 17 erscheinen Überschriften und Zahlen etwas kleiner (`size-adjust` fehlt).
* Safari kann Daten nicht installierter Seiten nach sieben Tagen ohne Besuch löschen. Das Spiel weist darauf hin; Installation oder Export schützen davor.
* Der Ton wurde technisch geprüft (Pegel, Pausieren), aber nicht angehört.
* Im Königreich und Imperium kann eine einzelne Baustelle den Ausbau mehrere Minuten einer Sitzung aufhalten.
* Werte des Balancings stammen von einem Spielerbot, nicht von Menschen.
* `npm audit` meldet mittlere Hinweise in reinen Bauwerkzeugen (vite-plugin-pwa → workbox-build). Das ausgelieferte Spiel ist nicht betroffen. `npm audit fix --force` würde das Plugin zurückstufen und ist nicht sinnvoll.

## Nächste Schritte

1. In den GitHub-Einstellungen unter Pages als Quelle „GitHub Actions“ wählen.
2. Entwicklungszweig nach `main` übernehmen; `deploy.yml` veröffentlicht dann von selbst.
3. Auf einem iPhone öffnen, zum Home-Bildschirm hinzufügen, eine Sitzung spielen und die Punkte unter „Bekannte Grenzen“ abhaken.
4. Balancing mit Rückmeldungen echter Spieler nachziehen (Stellschrauben in BALANCING.md).
