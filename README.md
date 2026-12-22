# Realmforge – Rise of a Kingdom

Kingdom-Management-Spiel für den iPhone-Browser: Aus drei Siedlern und einem Zelt wird ein Imperium.
**Ausschließlich Hochformat**, vollständig per Touch, kostenlos, ohne Werbung, ohne Anmeldung, offline spielbar.

## Spielen

1. Repository → **Settings → Pages → Source: „GitHub Actions“** (einmalig).
2. Nach jedem Push auf `main` veröffentlicht der Workflow *Deploy GitHub Pages* das Spiel unter `https://<name>.github.io/<repo>/`.
3. Auf dem iPhone in Safari öffnen → Teilen → **Zum Home-Bildschirm**. Danach startet das Spiel bildschirmfüllend und funktioniert ohne Netz.

### Spielstand sichern

Spielstände liegen nur auf dem Gerät. Safari kann sie löschen, etwa wenn Websitedaten entfernt werden oder die Seite lange nicht besucht wurde. Deshalb ab und zu unter **Spielstände → Export** eine Datei sichern; **Import** liest sie auf jedem Gerät wieder ein.
Die App auf dem Home-Bildschirm hat einen eigenen Speicher: Wer schon in Safari gespielt hat, exportiert vorher und importiert den Stand in der App.

## Entwickeln

Voraussetzung: Node.js 22 (wie im Workflow).

```bash
npm install
npm run dev         # Entwicklungsserver
npm run test        # Unit- und Integrationstests
npm run check       # Typen, Lint, Tests, Build
npm run preview     # fertigen Build ansehen (vorher: npm run build)
npm run e2e         # Browser-Tests im iPhone-Format (vorher: npm run build, einmalig: npx playwright install chromium)
npm run art -- .art/haus.png housing 3    # Kontaktbogen der Gebäudegrafiken
npm run balance     # Wirtschaftssimulation mit künstlichen Spielern
```

## Dokumentation

| Datei | Inhalt |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Schichten, Simulation, Grafik, Konventionen |
| [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) | Alle Spielsysteme und Zeitalter |
| [docs/BALANCING.md](docs/BALANCING.md) | Kurven, Zielzeiten, Simulationsergebnisse |
| [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) | Stand, Entscheidungen, nächste Schritte |

Sämtliche Grafiken, Klänge und Musikstücke entstehen im Code dieses Projekts; es werden keine fremden Assets verwendet.
Schriften: Jersey 20 und Alegreya Sans (beide SIL Open Font License).
