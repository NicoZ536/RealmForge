/**
 * Sitzungssteuerung: Start, Laden, Simulationsschleife, Nachlauf nach Abwesenheit, Sicherung.
 *
 * Einzige Zeitquelle ist `state.lastSeen`: Jeder tick() rückt es um eine Sekunde vor. Ein Absturz mitten
 * im Nachlauf verliert dadurch nichts – beim nächsten Laden geht es genau dort weiter.
 */
import { TIME } from '../game/data/balance';
import { PRESTIGE } from '../game/data/balance-prestige';
import { RESOURCE_MAP } from '../game/data/resources';
import { setSignalSink } from '../game/engine/signals';
import { offlineCapSeconds, tick } from '../game/engine/simulate';
import { createGame } from '../game/engine/state';
import { foundDynasty as foundDynastyAction, type DynastyOptions } from '../game/systems/prestige';
import { refreshChallenges } from '../game/systems/quests';
import type { ActionResult, GameSignal, GameState } from '../game/types';
import { toStorageError, type StorageError, type StorageErrorCode } from '../services/errors';
import {
  backupSnapshot, deleteSlot as removeSlot, initDb, keepInMemory, listBackups, listSlots, loadSlot, newestValidBackup, parseState, readSlotJson,
  recoverUrgent, requestPersistence, restoreBackup as restoreStored, saveSnapshot, SLOTS, takeSnapshot, type BackupInfo, type SaveOptions, type SlotId, type SlotMeta,
} from '../services/storage';
import { decodeSave, encodeSave, exportFileName, type ExportFile } from '../services/transfer';
import { dayKey, weekKey } from './calendar';
import { game, replaceContent, setGame } from './game';
import { createTabLock } from './lock';
import { createStore, useStore } from './observable';
import { captureBefore, compileReport, runSlice, SLICE_MS } from './offline';
import { createSaver } from './saver';
import { flushSettings, initSettings } from './settings';
import { presentQuietly, presentSignal } from './signals';
import { pushDialog, resetUi, toast } from './ui';

export type Phase = 'boot' | 'menu' | 'loading' | 'playing';

export interface SessionState {
  phase: Phase;
  /** Gespielter Platz oder null. */
  slot: SlotId | null;
  /** Belegte Plätze für die Auswahl. */
  slots: readonly SlotMeta[];
  /** Läuft gerade ein Nachlauf? `progress` 0..1; Aktionen sind währenddessen gesperrt. */
  catchUp: { progress: number; seconds: number } | null;
  /** Ein anderer Tab spielt: Hinweis zeigen, Knopf ruft `session.takeOver()`. */
  blocked: boolean;
  /** Falsch = nur Arbeitsspeicher (privater Modus): Warnung samt Export anbieten. */
  persistent: boolean;
  /**
   * Der Gerätespeicher antwortet nicht, vorhandene Reiche sind deshalb unbekannt: `session.retryStorage()`
   * oder auf ausdrücklichen Wunsch `session.playWithoutStorage()`.
   */
  stuck: boolean;
  saveStatus: 'idle' | 'saving' | 'error';
  saveError: string | null;
  lastSavedAt: number | null;
  /** Letzter gescheiterter Ladeversuch; `backup` ist die neueste brauchbare Sicherung. */
  loadError: { slot: SlotId; code: StorageErrorCode; message: string; backup: BackupInfo | null } | null;
}

const store = createStore<SessionState>({
  phase: 'boot', slot: null, slots: [], catchUp: null, blocked: false, persistent: true, stuck: false, saveStatus: 'idle', saveError: null, lastSavedAt: null, loadError: null,
});
export const useSession = <S>(selector: (state: SessionState) => S): S => useStore(store, selector);

const STEP_MS = TIME.step * 1000;
/** Ab dieser Lücke (ms) wird in Häppchen nachgeholt statt in einem Rutsch. */
const CATCH_UP_FROM = 60_000;
const AUTOSAVE_MS = 20_000;
const SOON_MS = 1500;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const done: ActionResult = { ok: true, value: undefined };
const now = (): number => Date.now();
const randomId = (): string => `${now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const randomSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

const tabId = randomId();
const lock = createTabLock(tabId, () => stand(true));
/** Wechselt mit jedem Spielstart und -ende; laufende asynchrone Arbeit erkennt daran, dass sie veraltet ist. */
let run = 0;
let paused = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let soon: ReturnType<typeof setTimeout> | null = null;
let savedAt = 0;
let lastDay = '';
let lastGood: string | null = null;
let askedPersistence = false;
/** Vorgaben des ersten Schreibens (Platz beanspruchen, Vorgänger sichern); gelten, bis es einmal gelungen ist. */
let firstSave: Partial<SaveOptions> | null = null;
let recoveredAt = 0;

// ───────────────────────────── Sichern ─────────────────────────────

const saver = createSaver({
  started: () => store.set({ saveStatus: 'saving' }),
  saved: (meta) => {
    firstSave = null;
    store.set((s) => ({ saveStatus: 'idle', saveError: null, lastSavedAt: meta.savedAt, slots: withSlot(s.slots, meta) }));
    if (!askedPersistence) {
      askedPersistence = true;
      void requestPersistence();
    }
  },
  failed: (error) => {
    if (error.code === 'conflict' || error.code === 'missing') {
      stand(false);
      return;
    }
    if (store.get().saveStatus !== 'error' && store.get().saveError === null) toast(error.message, { tone: 'bad', icon: 'ui:warning', duration: 8000, sound: 'error' });
    store.set({ saveStatus: 'error', saveError: error.message });
  },
  // Räumt der Browser mitten im Spiel die Websitedaten, lebt das Reich nur noch hier. Hat dagegen ein anderer
  // Tab übernommen und den Platz gelöscht, ist dieser bereits angehalten und belebt nichts wieder.
  mayReclaim: (slot) => !store.get().blocked && store.get().slot === slot,
});

const withSlot = (slots: readonly SlotMeta[], meta: SlotMeta): SlotMeta[] =>
  [...slots.filter((s) => s.slot !== meta.slot), meta].sort((a, b) => a.slot - b.slot);

/** Zieht sofort einen Abzug und schreibt ihn im Hintergrund. */
function write(options: Partial<SaveOptions> = {}): Promise<boolean> {
  const state = game.peek();
  const { slot, blocked } = store.get();
  if (!state || slot === null || blocked) return Promise.resolve(false);
  if (soon) clearTimeout(soon);
  soon = null;
  savedAt = now();
  const snapshot = takeSnapshot(state, savedAt);
  lastGood = snapshot.json;
  return saver.save(slot, snapshot, { writer: tabId, ...firstSave, ...options });
}

/** Sichert kurz nach wichtigen Aktionen; mehrere dicht aufeinander folgende werden zusammengefasst. */
export function saveSoon(): void {
  soon ??= setTimeout(() => {
    soon = null;
    if (!store.get().catchUp) void write();
  }, SOON_MS);
}

// ───────────────────────────── Fehlerfestigkeit ─────────────────────────────

/**
 * Nach einer Ausnahme mitten in einer Änderung: Ist der Zustand noch schlüssig, bleibt er;
 * andernfalls kehrt der letzte gesicherte Stand zurück.
 */
export function recover(error: unknown): void {
  const state = game.peek();
  // Ein Fehler in jedem Schritt soll weder die Konsole fluten noch den Nachlauf ausbremsen.
  if (!state || Math.abs(now() - recoveredAt) < 3000) return;
  recoveredAt = now();
  console.error('[Realmforge]', error);
  const seen = state.lastSeen;
  try {
    const checked = parseState(JSON.stringify(state));
    replaceContent(state, checked.repairs.length > 0 && lastGood ? parseState(lastGood).state : checked.state);
  } catch (inner) {
    console.error('[Realmforge] Zustand nicht zu retten', inner);
    if (lastGood) replaceContent(state, parseState(lastGood).state);
  }
  // Nie dieselbe Zeit doppelt simulieren: Ein wiederkehrender Fehler soll die Schleife nicht festhalten.
  state.lastSeen = seen;
  toast('Etwas ist schiefgelaufen', { tone: 'bad', icon: 'ui:warning', sound: 'error', urgent: true });
}

/** Ein Schritt; Ausnahmen kosten höchstens diese eine Sekunde. */
function safeTick(state: GameState): void {
  try {
    tick(state);
  } catch (error) {
    recover(error);
  }
  state.lastSeen += STEP_MS;
}

// ───────────────────────────── Schleife ─────────────────────────────

function schedule(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const state = game.peek();
  if (!state || paused || store.get().catchUp) return;
  timer = setTimeout(() => advance(), Math.min(STEP_MS, Math.max(16, state.lastSeen + STEP_MS - now())));
}

/** Holt alle fälligen ganzen Schritte nach. */
function advance(): void {
  const state = game.peek();
  if (!state || paused || store.get().catchUp || store.get().phase !== 'playing') return;
  const gap = now() - state.lastSeen;
  // Zurückgestellte Uhr: keine Zeit gutschreiben und ab jetzt normal weiterzählen.
  if (gap < 0) state.lastSeen = now();
  if (gap >= CATCH_UP_FROM) {
    void catchUp(run);
    return;
  }
  const steps = Math.floor(gap / STEP_MS);
  for (let i = 0; i < steps; i++) safeTick(state);
  if (steps > 0) {
    checkCalendar(state);
    game.publish();
    if (now() - savedAt >= AUTOSAVE_MS || now() < savedAt) void write();
  }
  schedule();
}

function checkCalendar(state: GameState, force = false): void {
  const date = new Date(now());
  const today = dayKey(date);
  if (today === lastDay && !force) return;
  lastDay = today;
  if (refreshChallenges(state, today, weekKey(date))) saveSoon();
}

/** Nächstes Bild bzw. nächste Zeitscheibe; im Hintergrund hält der Browser rAF an, bis der Spieler zurück ist. */
const nextFrame = (): Promise<void> => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 0);
});

/** Simuliert die Abwesenheit in Häppchen und legt danach den Bericht vor. */
async function catchUp(token: number): Promise<void> {
  const state = game.peek();
  if (!state || store.get().catchUp) return;
  const cap = offlineCapSeconds(state) * 1000;
  const away = Math.max(0, now() - state.lastSeen) / 1000;
  const before = captureBefore(state);
  const signals: GameSignal[] = [];
  let seconds = 0;
  let capped = false;
  store.set({ catchUp: { progress: 0, seconds: Math.min(away, cap / 1000) } });
  for (;;) {
    const t = now();
    if (t - state.lastSeen > cap) {
      state.lastSeen = t - cap;
      capped = true;
    }
    const left = Math.floor((t - state.lastSeen) / STEP_MS);
    if (left <= 0) break;
    seconds += runSlice(state, left, SLICE_MS, (s) => signals.push(s), undefined, safeTick);
    store.set({ catchUp: { progress: seconds / Math.max(1, seconds + left), seconds: seconds + left } });
    await nextFrame();
    if (token !== run) return;
  }
  if (state.lastSeen > now()) state.lastSeen = now();
  store.set({ catchUp: null });
  if (seconds >= TIME.offlineSummaryAfter) {
    pushDialog({ kind: 'offline', report: compileReport(before, state, signals, { seconds, away: Math.round(away), capped }, (res) => RESOURCE_MAP[res].baseValue) });
  } else {
    presentQuietly(signals);
  }
  checkCalendar(state);
  game.publish();
  if (store.get().phase === 'playing') {
    void write();
    schedule();
  }
}

// ───────────────────────────── Hintergrund und Rückkehr ─────────────────────────────

/** App verschwindet: sofort sichern, dann ruhen. */
function pause(): void {
  if (paused) return;
  paused = true;
  if (timer) clearTimeout(timer);
  timer = null;
  // Steht noch aus, das überschriebene Reich zu sichern, geht das vor: Der Eilweg würde es ungesichert ersetzen.
  void write({ urgent: !firstSave?.backup });
  flushSettings();
}

function resume(): void {
  if (!paused) return;
  paused = false;
  advance();
}

function watchLifecycle(): void {
  if (typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? pause() : resume()));
  document.addEventListener('freeze', pause);
  document.addEventListener('resume', resume);
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', () => { if (document.visibilityState !== 'hidden') resume(); });
}

/** Ein anderer Tab spielt weiter: anhalten. Der letzte Abzug wird nur geschrieben, wenn der Platz noch uns gehört. */
function stand(save: boolean): void {
  if (store.get().blocked) return;
  if (save && store.get().phase === 'playing') void write();
  stop();
  store.set({ blocked: true });
}

/** Beendet das laufende Spiel. Phase und Zustand wechseln in einem Zug, damit keine Ansicht ohne Spiel zeichnet. */
function stop(): void {
  run++;
  store.set({ phase: 'menu', slot: null, catchUp: null });
  if (timer) clearTimeout(timer);
  if (soon) clearTimeout(soon);
  timer = soon = null;
  lastGood = null;
  firstSave = null;
  setSignalSink(null);
  resetUi();
  if (game.peek()) setGame(null);
}

// ───────────────────────────── Spielstart ─────────────────────────────

/** Setzt den Zustand ein, holt Abwesenheit nach und beginnt zu spielen. Rückgabe: falsch, wenn zwischendurch abgebrochen. */
async function begin(slot: SlotId, state: GameState, backup?: SaveOptions['backup']): Promise<boolean> {
  stop();
  const token = run;
  // Unmögliche Zukunft (verstellte Uhr) nicht abwarten lassen.
  if (state.lastSeen > now()) state.lastSeen = now();
  setSignalSink(presentSignal);
  setGame(state);
  store.set({ slot, phase: 'loading', loadError: null, lastSavedAt: null, saveStatus: 'idle', saveError: null });
  // Den Platz beanspruchen, bevor Zeit vergeht; ältere Fenster können ihn danach nicht mehr überschreiben.
  firstSave = { claim: true, ...(backup ? { backup } : {}) };
  await write();
  if (token !== run) return false;
  lastDay = '';
  if (now() - state.lastSeen >= CATCH_UP_FROM) await catchUp(token);
  if (token !== run) return false;
  checkCalendar(state);
  store.set({ phase: 'playing' });
  game.publish();
  saveSoon();
  advance();
  return true;
}

const refreshSlots = async (): Promise<void> => {
  try {
    store.set({ slots: await listSlots() });
  } catch (error) {
    console.warn('[Speicher] Plätze nicht lesbar', error);
  }
};

const problem = (error: unknown): StorageError => {
  const known = toStorageError(error);
  console.warn('[Speicher]', known.code, error);
  return known;
};

/** Grund, warum gerade kein Platz angerührt werden darf, oder null. */
function whyBarred(): string | null {
  const { blocked, stuck } = store.get();
  if (stuck) return 'Der Gerätespeicher antwortet nicht';
  return blocked ? 'Realmforge läuft bereits in einem anderen Fenster' : null;
}

/** Ein Eil-Stand, der sich nicht nachtragen lässt (Speicher voll), darf den Start nicht verhindern. */
const recoverNote = (): Promise<void> => recoverUrgent().catch((error: unknown) => { problem(error); });

/** Speicher öffnen, Einstellungen und Plätze lesen, Spielrecht holen → Phase „menu“. Rückgabe: antwortet der Speicher? */
async function openStorage(): Promise<boolean> {
  try {
    const persistent = await initDb();
    await initSettings();
    // Eine nie beantwortete Sperranfrage darf den Start nicht verhindern; der Schreibschutz greift trotzdem.
    const mine = await Promise.race([lock.acquire(), new Promise<boolean>((resolve) => { setTimeout(() => resolve(true), 3000); })]);
    if (mine) await recoverNote();
    store.set({ slots: await listSlots(), persistent, blocked: !mine, stuck: false, phase: 'menu' });
    return true;
  } catch (error) {
    problem(error);
    store.set({ stuck: true, phase: 'menu' });
    return false;
  }
}

let booting: Promise<void> | null = null;

export const session = {
  getState: store.get,
  subscribe: store.subscribe,

  /** Einmal beim Start → Phase „menu“, notfalls mit `stuck`. */
  boot(): Promise<void> {
    booting ??= (async () => {
      watchLifecycle();
      await openStorage();
    })();
    return booting;
  },

  /** Fragt den Gerätespeicher erneut, nachdem er beim Start nicht geantwortet hat. Kann bis zu acht Sekunden dauern. */
  retryStorage: (): Promise<boolean> => (store.get().stuck ? openStorage() : Promise.resolve(true)),

  /** Spielt ohne den Gerätespeicher weiter; nichts überdauert das Schließen. */
  async playWithoutStorage(): Promise<void> {
    if (!store.get().stuck) return;
    keepInMemory();
    await openStorage();
  },

  /** Neues Spiel; ein vorhandener Stand auf dem Platz wird vorher gesichert. Rückfrage ist Sache der Oberfläche. */
  async newGame(slot: SlotId, names: { kingdomName: string; rulerName: string }): Promise<ActionResult> {
    const barred = whyBarred();
    if (barred) return fail(barred);
    if (names.kingdomName.trim().length > PRESTIGE.nameLength || names.rulerName.trim().length > PRESTIGE.nameLength) {
      return fail(`Namen dürfen höchstens ${PRESTIGE.nameLength} Zeichen lang sein`);
    }
    await session.exitToMenu();
    const state = createGame({ ...names, seed: randomSeed(), now: now() });
    return (await begin(slot, state, 'overwrite')) ? done : fail('Der Start wurde abgebrochen');
  },

  /** Lädt einen Platz. Bei Fehlern steht in `loadError` auch die beste Sicherung zum Wiederherstellen. */
  async loadGame(slot: SlotId): Promise<ActionResult> {
    const barred = whyBarred();
    if (barred) return fail(barred);
    await session.exitToMenu();
    store.set({ phase: 'loading', loadError: null });
    try {
      const loaded = await loadSlot(slot, now());
      if (!(await begin(slot, loaded.state))) return fail('Das Laden wurde abgebrochen');
      if (loaded.repairs.length > 0) {
        console.info('[Speicher] Reparaturen', loaded.repairs);
        toast(loaded.repairs.length === 1 ? 'Eine Unstimmigkeit im Spielstand wurde behoben' : `${loaded.repairs.length} Unstimmigkeiten im Spielstand wurden behoben`, { icon: 'ui:info' });
      }
      return done;
    } catch (error) {
      const known = problem(error);
      const backup = known.code === 'tooNew' ? null : await newestValidBackup(slot).catch(() => null);
      store.set({ phase: 'menu', slot: null, loadError: { slot, code: known.code, message: known.message, backup } });
      return fail(known.message);
    }
  },

  /** Lädt den zuletzt gespielten Stand. */
  continueLast(): Promise<ActionResult> {
    const latest = store.get().slots.reduce<SlotMeta | null>((best, s) => (!best || s.savedAt > best.savedAt ? s : best), null);
    return latest ? session.loadGame(latest.slot) : Promise.resolve(fail('Es gibt noch kein Reich zum Fortsetzen'));
  },

  /** Sichert sofort. Rückgabe: gelungen? */
  saveNow: (): Promise<boolean> => (store.get().phase === 'playing' ? write() : Promise.resolve(false)),

  /** Sichert, hält an und kehrt ins Menü zurück. */
  async exitToMenu(): Promise<void> {
    const ran = game.peek() !== null;
    if (store.get().phase === 'playing') await write();
    if (ran) stop();
    await saver.idle();
    // Hat der Browser während des Spiels Websitedaten geräumt, sind auch die übrigen Plätze leer.
    if (ran) await refreshSlots();
    store.set({ loadError: null });
  },

  /** Löscht einen Platz samt Sicherungen; ein laufendes Spiel auf diesem Platz endet. */
  async deleteSlot(slot: SlotId): Promise<ActionResult> {
    const barred = whyBarred();
    if (barred) return fail(barred);
    try {
      if (store.get().slot === slot) await session.exitToMenu();
      await removeSlot(slot);
      await refreshSlots();
      store.set((s) => (s.loadError?.slot === slot ? { loadError: null } : {}));
      return done;
    } catch (error) {
      return fail(problem(error).message);
    }
  },

  listBackups: (slot: SlotId): Promise<BackupInfo[]> => listBackups(slot).catch(() => []),

  /** Spielt eine Sicherung auf ihren Platz zurück und lädt sie. Der bisherige Stand wird selbst gesichert. */
  async restoreBackup(backup: BackupInfo): Promise<ActionResult> {
    const barred = whyBarred();
    if (barred) return fail(barred);
    try {
      await session.exitToMenu();
      await restoreStored(backup.id, tabId, now());
      await refreshSlots();
      return await session.loadGame(backup.slot);
    } catch (error) {
      return fail(problem(error).message);
    }
  },

  /** Exporttext und Dateiname; ohne Angabe das laufende Spiel. */
  async exportSave(slot: SlotId | null = store.get().slot): Promise<ActionResult<ExportFile>> {
    try {
      const running = game.peek();
      const json = running && slot === store.get().slot ? JSON.stringify(running) : slot === null ? null : await readSlotJson(slot);
      if (json === null) return fail('Kein Spielstand ausgewählt');
      const { kingdomName } = JSON.parse(json) as { kingdomName?: unknown };
      return { ok: true, value: { text: await encodeSave(json), fileName: exportFileName(String(kingdomName ?? ''), new Date(now())) } };
    } catch (error) {
      return fail(problem(error).message);
    }
  },

  /** Prüft einen Exporttext, ohne etwas zu verändern – für die Vorschau vor dem Einspielen. */
  async previewImport(text: string): Promise<ActionResult<Omit<SlotMeta, 'slot'>>> {
    try {
      const { state } = await decodeSave(text);
      return { ok: true, value: takeSnapshot(state, state.lastSeen).meta };
    } catch (error) {
      return fail(problem(error).message);
    }
  },

  /** Spielt einen Exporttext oder eine Datei auf einen Platz ein (vorhandener Stand wird gesichert). Startet das Spiel nicht. */
  async importSave(source: string | Blob, slot: SlotId): Promise<ActionResult<SlotMeta>> {
    const barred = whyBarred();
    if (barred) return fail(barred);
    try {
      const { state } = await decodeSave(typeof source === 'string' ? source : await source.text());
      if (store.get().slot === slot) await session.exitToMenu();
      const meta = await saveSnapshot(slot, takeSnapshot(state, now()), { writer: tabId, claim: true, backup: 'import' });
      store.set((s) => ({ slots: withSlot(s.slots, meta), loadError: null }));
      return { ok: true, value: meta };
    } catch (error) {
      return fail(problem(error).message);
    }
  },

  /** Gründet eine neue Dynastie im laufenden Spiel, nachdem der alte Stand gesichert wurde. Wert: verdiente Punkte. */
  async foundDynasty(options: Omit<DynastyOptions, 'seed'> & { seed?: number }): Promise<ActionResult<number>> {
    const state = game.peek();
    const { slot, phase, catchUp: busy } = store.get();
    if (!state || slot === null || phase !== 'playing' || busy) return fail('Dazu muss ein Spiel laufen');
    try {
      await backupSnapshot(slot, takeSnapshot(state, now()), 'prestige');
    } catch (error) {
      // Ohne Rückweg keine unumkehrbare Entscheidung.
      return fail(problem(error).message);
    }
    if (game.peek() !== state) return fail('Dazu muss ein Spiel laufen');
    let result: ActionResult<number>;
    try {
      result = foundDynastyAction(state, { seed: randomSeed(), ...options });
    } catch (error) {
      recover(error);
      result = fail('Etwas ist schiefgelaufen');
    }
    if (result.ok) {
      checkCalendar(state, true);
      void write();
    }
    game.publish();
    return result;
  },

  /** Übernimmt das Spielrecht vom anderen Tab (dieser sichert vorher). */
  async takeOver(): Promise<boolean> {
    if (!(await lock.acquire(true))) return false;
    await recoverNote();
    await refreshSlots();
    store.set({ blocked: false, phase: 'menu', slot: null });
    return true;
  },

  dismissLoadError: (): void => store.set({ loadError: null }),

  /** Erster freier Platz oder null. */
  freeSlot: (): SlotId | null => SLOTS.find((slot) => !store.get().slots.some((s) => s.slot === slot)) ?? null,
};
