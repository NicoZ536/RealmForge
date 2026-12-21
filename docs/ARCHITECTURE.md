# Realmforge – Technische Architektur

Kingdom-Management-Spiel für iPhone Safari. **Ausschließlich Hochformat.** Kein Backend, keine Anmeldung, statisches Hosting auf GitHub Pages.

## Schichten

```
src/
  game/                 Spiellogik – reines TypeScript, kein DOM, kein React
    types.ts            Alle Datenverträge (GameState ist reines JSON)
    data/               Datengetriebene Inhalte und Balancing (balance.ts, balance-*.ts)
    engine/             Zustand, Tick, Ableitungen, Ressourcenbuchung, Kennzahlen, Raten, Zufall, Karte
    systems/            Fachsysteme: Aktionen (state, …args) => ActionResult und tickX(state, dt)
  gfx/                  Pixel-Art: Voxelmodelle → Sprites, Gelände, Szene, Icons, Illustrationen
  audio/                WebAudio-Synthese für Effekte, Musik und Umgebung
  services/             IndexedDB-Speicher, Export/Import, PWA
  store/                Laufzeit: Zustand halten, Tick-Schleife, Offline-Nachlauf, Autosave, React-Hooks
  ui/                   Designsystem (kit/), Screens, Sheets
  styles/               Globale Stile und Design-Tokens
```

Abhängigkeitsrichtung: `ui → store → game`, `ui → gfx → game/types+data`. `game` importiert nie aus anderen Schichten.

## Simulation

* Fester Schritt von 1 s (`TIME.step`). **Aktives Spiel und Offline-Fortschritt laufen durch dieselbe Funktion `tick(state)`**; es gibt keine Näherungsformel. 8 h = 28 800 Schritte.
* Vollständig deterministisch: Zufall nur über `engine/rng.ts` (Zustand `state.rng`). Verboten in `game/`: `Math.random`, `Date.now`, `new Date()`.
* `state` wird **in-place verändert**. Aktionen validieren vollständig, bevor sie etwas ändern, und liefern `{ok:false,error}` mit deutschem Text statt zu werfen.
* Buchungen laufen ausschließlich über `engine/resources.ts` (`spend` atomar, `gain` mit Lagergrenze, `drain` bis 0). Direkte Zugriffe nur lesend. Bestände sind nie negativ.
* `derived(state)` liefert zwischengespeicherte Ableitungen (Modifikatoren, Kapazitäten, Reihenfolge, Tempo …). **Wer Gebäude, Arbeiter, Forschung, Effekte, Regionen, Verträge, Talente, Wunder oder Prestige ändert, ruft `touch(state)` auf.**
* Boni sind Daten: `Effect {mod, add}`; Abfrage mit `mod(state, key)`. Schlüssel siehe `ModKey` in `types.ts`.
* Bedingungen sind Daten: `Requirement {metric, min}`; Auswertung in `engine/metrics.ts`.
* Signale an die Präsentation gehen über `emit()` (`engine/signals.ts`): Ton, Toast, Partikel, Dialoge.
* `computeRates(state)` liefert Produktion/Verbrauch pro Minute samt Quellen und Senken.

## Zeit

`state.time` = simulierte Sekunden. `state.lastSeen` = realer Zeitstempel (ms), bis zu dem simuliert wurde. Beim Laden und beim Zurückkehren aus dem Hintergrund wird die Differenz (gedeckelt auf 8 h + Boni) in Häppchen nachsimuliert, ohne den Hauptthread zu blockieren.

## Grafik

* `gfx/voxel.ts`: Voxelmodell und Materialien, `gfx/raster.ts`: 2:1-Isometrie, 1 Voxel = 1 Pixel, 16 Voxel je Kachel (Raute 32×16 px). Licht von links oben, Schatten nach rechts, automatische Konturen.
* Modelle sind Funktionen (`gfx/models/*`); jede Ausbaustufe (`Tier` 0–3) sieht sichtbar reicher aus. Sprites werden zur Laufzeit einmal erzeugt und zwischengespeichert, es werden keine Bilddateien geladen.
* `npm run art -- <datei.png> <typen>` erzeugt Kontaktbögen zur Sichtprüfung.

## Icon-Schlüssel

`<Icon name="…">` bzw. `iconRaster(name)`:
`res:<ResourceId>`, `gather:<GatherId>`, `prof:<ProfessionId>`, `tech:<TechBranch>`, `talent:<TalentBranch>`, `troop:<TroopId>`, `crest:<KingdomId>`, `happy:<HappinessFactorId>`, `building:<BuildingTypeId>` (Sprite), `nav:kingdom|economy|population|research|map`, `ui:<name>` mit
`population, level, happiness, security, storage, builder, time, up, down, plus, minus, close, check, lock, warning, info, star, crown, gear, quest, event, gift, trade, route, move, rotate, demolish, upgrade, pause, play, priority, cheer, save, export, import, trash, music, sound, haptics, sword, shield, legacy, scroll, trophy, calendar, search, sort, coins, menu, hammer, home, sparkle, arrow-left, arrow-right, road, outpost, expedition, treaty, alliance, chat, queue, happy, neutral, sad, moon, offline`.

## Konventionen

* Sprache der Oberfläche und Kommentare: Deutsch. Bezeichner: Englisch.
* `strict` TypeScript, `verbatimModuleSyntax` (→ `import type`), keine ungenutzten Bezeichner.
* Neue Balancing-Werte gehören in `data/balance*.ts`, nie in Komponenten.
* Keine zusätzlichen Laufzeit-Abhängigkeiten ohne triftigen Grund.
