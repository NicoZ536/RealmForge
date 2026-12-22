/**
 * REALMFORGE – Laufzeit-Schnittstelle für die Oberfläche. Nur aus dieser Datei importieren.
 *
 * ── Start (App.tsx) ────────────────────────────────────────────────────────────────────────────
 *   audio.install();                 // Tonfreigabe bei der ersten Berührung, Pause im Hintergrund
 *   registerPwa();                   // aus services/pwa: Service Worker
 *   void session.boot();             // Speicher, Einstellungen, Plätze → phase 'menu'
 *   audio.setScene({ mode, age, night, population });  // bei Änderungen, gern jede Sekunde
 *
 * ── Sitzung ────────────────────────────────────────────────────────────────────────────────────
 *   useSession(s => s.phase)         'boot' | 'menu' | 'loading' | 'playing'
 *   useSession(s => s.slots)         SlotMeta[] {slot 1–5, kingdomName, rulerName, age, level, population, playtime (s), dynasty, savedAt (ms)}
 *   useSession(s => s.catchUp)       {progress 0..1, seconds} | null – Fortschrittsanzeige; Aktionen sind gesperrt.
 *                                    Beim Laden ist phase dabei 'loading', nach einer Rückkehr zur App weiterhin 'playing'.
 *   useSession(s => s.blocked)       Spiel läuft in einem anderen Tab → Hinweis, Knopf: session.takeOver()
 *   useSession(s => s.persistent)    falsch = privater Modus, es wird nichts dauerhaft gesichert → Export empfehlen
 *   useSession(s => s.saveStatus)    'idle' | 'saving' | 'error', dazu saveError (deutscher Text) und lastSavedAt (ms)
 *   useSession(s => s.loadError)     {slot, code, message, backup} | null → backup ? session.restoreBackup(backup) : session.deleteSlot(slot)
 *   session.newGame(slot, {kingdomName, rulerName}) · loadGame(slot) · continueLast() · saveNow() · exitToMenu()
 *   session.deleteSlot(slot) · listBackups(slot) · restoreBackup(info) · freeSlot() · dismissLoadError()
 *   session.exportSave(slot?)        → ActionResult<{text, fileName}>; danach shareExport(value) oder copyText(value.text)
 *   session.previewImport(text)      → ActionResult<Kopfdaten> (verändert nichts)
 *   session.importSave(text | File, slot) → ActionResult<SlotMeta>; startet das Spiel nicht
 *   session.foundDynasty({rulerName, kingdomName, heritage}) → ActionResult<Punkte>; statt der gleichnamigen Aktion
 *                                    aus systems/prestige verwenden: sichert vorher und erneuert die Tagesaufgaben
 *   Alle Methoden liefern Fehler als {ok:false, error}; sie zeigen KEINE Meldung und fragen NICHT nach (confirm() benutzen).
 *
 * ── Spielzustand ───────────────────────────────────────────────────────────────────────────────
 *   useGame()                        GameState; zeichnet bei jeder Veröffentlichung neu (jede Sekunde und nach Aktionen).
 *                                    Der Zustand wird in-place verändert und behält seinen Verweis: nicht als Abhängigkeit
 *                                    in useMemo/useEffect und nicht als einzige Prop an memo()-Kinder geben. Nur lesen!
 *   useGameValue(s => s.level)       zeichnet nur bei Änderung neu; der Selektor MUSS einen Grundwert liefern.
 *   game.getState() / game.peek()    außerhalb von React (Szene, Ereignisbehandler); peek() liefert null im Menü
 *   game.subscribe(fn), game.version für die Zeichenfläche
 *   act(s => upgradeBuilding(s, uid), {sound?, silent?, save?})
 *                                    EINZIGER Weg, das Spiel zu verändern. Meldet Fehlschläge selbst (Toast + Ton), wirft nie,
 *                                    liefert das ActionResult. Sammeln: act(s => gather(s, id), {save: false, silent: true}).
 *
 * ── Oberfläche ─────────────────────────────────────────────────────────────────────────────────
 *   useUi(s => s.screen)             'kingdom' | 'economy' | 'population' | 'research' | 'map'; dazu tabs, params, sheets, toasts, placement
 *   openScreen(screen, tab?, params?) · setTab(screen, tab) · goto(target)   Reiternamen für Hinführungen: siehe ROUTES
 *   openSheet(name, params) · closeSheet(id?) · closeAllSheets()             Stapel in ui.sheets, letzter Eintrag liegt oben; Namen: SheetMap
 *   useDialog()                      DialogEntry | null – der jetzt fällige: confirm, offline (OfflineReport), ageUp, levelUp, battle, event.
 *                                    Anzeigen und mit closeDialog(id) abräumen; bei kind 'confirm' closeDialog(id, true|false).
 *   openEvent(uid)                   legt ein mit „Später“ verschobenes Ereignis (state.events.pending) erneut vor
 *   await confirm({title, text, confirm?, cancel?, danger?, icon?}) → boolean
 *   toast(text, {tone?, icon?, goto?, sound?}) · dismissToast(id)            höchstens drei, gleiche Texte zählen hoch (count)
 *
 * ── Bauen ──────────────────────────────────────────────────────────────────────────────────────
 *   beginBuild(type, near?) · beginMove(uid)   setzt ui.placement auf den nächsten freien Platz
 *   movePlacement(x, y) · rotatePlacement() · cancelPlacement()
 *   placementCheck()                 PlacementCheck {ok, error, tiles} zur Vorschau
 *   confirmPlacement(direction?)     baut bzw. versetzt; Straßen und Zierwerk bleiben für das nächste Stück gewählt
 *
 * ── Sonstiges ──────────────────────────────────────────────────────────────────────────────────
 *   useSettings() / useSettings(s => s.showGrid) · updateSettings({music: 0.4})   wirkt sofort, sichert von selbst
 *   onSignal(fn)                     Signale der Simulation für Partikel und Zahlenflug; liefert die Abmeldefunktion.
 *                                    Töne, Toasts und Dialoge dazu erzeugt die Laufzeit bereits selbst.
 *   usePwa()                         {updateReady, offlineReady}; Knopf „Aktualisieren“: updateApp()
 *   shouldSuggestInstall(), isStandalone(), tryLockPortrait()
 *   loadFlag(name) · saveFlag(name, wert)   kleine dauerhafte Merker, z. B. weggetippte Hinweise (Promise)
 */
import { useSyncExternalStore } from 'react';
import { applyUpdate, pwa, type PwaState } from '../services/pwa';
import { session } from './session';

export { act, beginBuild, beginMove, confirmPlacement, placementCheck, type ActOptions } from './act';
export { game, useGame, useGameValue } from './game';
export { session, useSession, type Phase, type SessionState } from './session';
export { onSignal } from './signals';
export { settings, updateSettings, useSettings } from './settings';
export {
  cancelPlacement, closeAllSheets, closeDialog, closeSheet, confirm, dismissToast, goto, movePlacement, openEvent, openScreen, openSheet, rotatePlacement, ROUTES,
  setTab, toast, ui, useDialog, useUi,
  type ConfirmOptions, type DialogEntry, type Placement, type ScreenId, type SheetEntry, type SheetMap, type SheetName, type Toast, type ToastOptions, type Tone, type UiState,
} from './ui';
export type { OfflineReport } from './offline';
export type { BackupInfo, BackupReason, SlotId, SlotMeta } from '../services/storage';
export { loadFlag, saveFlag, SLOTS } from '../services/storage';
export { copyText, shareExport, type ExportFile } from '../services/transfer';
export { isIos, isStandalone, registerPwa, shouldSuggestInstall, tryLockPortrait } from '../services/pwa';
export { audio, type SfxName } from '../audio';

export const usePwa = (): PwaState => useSyncExternalStore(pwa.subscribe, pwa.getState, pwa.getState);

/** Sichert und startet die neue Version. Falsch, wenn das Sichern misslang oder nichts bereitliegt. */
export const updateApp = (): Promise<boolean> =>
  applyUpdate(async () => (session.getState().phase === 'playing' ? session.saveNow() : true));
