import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compose, MODES, type Style } from '../../src/audio/composer';
import { midiToFreq, renderPluck } from '../../src/audio/instruments';
import { TIME } from '../../src/game/data/balance';
import { gather } from '../../src/game/systems/gathering';
import type { GameState } from '../../src/game/types';
import { dayKey, weekKey } from '../../src/store/calendar';

type Runtime = Awaited<ReturnType<typeof openTab>>;
const T0 = new Date(2026, 4, 17, 12, 0, 0).getTime();
const names = { kingdomName: 'Eichental', rulerName: 'Alrik' };

/** Frische Modulinstanzen verhalten sich wie ein eigener Browser-Tab auf demselben Gerätespeicher. */
async function openTab() {
  vi.resetModules();
  const store = await import('../../src/store/index');
  const db = await import('../../src/services/db');
  await store.session.boot();
  return { ...store, db };
}
/** Echte Wartezeit für IndexedDB und BroadcastChannel; die Spieluhr steht dabei. */
const settle = async (rounds = 40) => { for (let i = 0; i < rounds; i++) await new Promise((resolve) => { setImmediate(resolve); }); };
/** Lässt Spielzeit vergehen und wartet auf Hintergrundarbeit. */
const pass = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await settle(); };
/** Startet etwas, das Zeitgeber braucht, und treibt die Uhr in kleinen Schritten, bis es fertig ist. */
async function drive<T>(work: Promise<T>): Promise<T> {
  const progress = { done: false };
  const result = work.finally(() => { progress.done = true; });
  while (!progress.done) {
    await vi.advanceTimersByTimeAsync(1);
    await settle(2);
  }
  return result;
}
const jump = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** Zurufe zwischen den offenen Tabs eines Tests; leeren = alle Tabs geschlossen. */
let channels: Channel[] = [];
class Channel extends EventTarget {
  constructor() {
    super();
    channels.push(this);
  }
  postMessage(data: unknown): void {
    for (const other of channels) if (other !== this) queueMicrotask(() => other.dispatchEvent(new MessageEvent('message', { data })));
  }
}

let page: EventTarget & { visibilityState: string };
const show = (state: 'visible' | 'hidden') => {
  page.visibilityState = state;
  page.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], now: T0 });
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
  channels = [];
  vi.stubGlobal('BroadcastChannel', Channel);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function playing(): Promise<Runtime> {
  const tab = await drive(openTab());
  expect(await drive(tab.session.newGame(1, names))).toEqual({ ok: true, value: undefined });
  return tab;
}

describe('Schleife', () => {
  it('simuliert genau eine Sekunde je echter Sekunde und veröffentlicht sie', async () => {
    const { game, session } = await playing();
    expect(session.getState()).toMatchObject({ phase: 'playing', slot: 1, blocked: false, persistent: true });
    const state = game.getState();
    const start = state.time, version = game.version;
    await pass(10_000);
    expect(state.time - start).toBe(10);
    expect(game.version - version).toBeGreaterThanOrEqual(10);
    expect(state.quests.dailyKey).toBe('2026-05-17');
    expect(state.quests.weeklyKey).toBe('2026-W20');
  });

  it('holt kurze Aussetzer ohne Bericht nach', async () => {
    const { game, ui } = await playing();
    const { time } = game.getState();
    jump(40_000);
    await pass(1000);
    expect(game.getState().time - time).toBeGreaterThanOrEqual(40);
    expect(ui.get().dialogs.some((d) => d.kind === 'offline')).toBe(false);
  });

  it('schreibt bei zurückgestellter Uhr nichts gut und läuft danach weiter', async () => {
    const { game } = await playing();
    await pass(3000);
    const { time } = game.getState();
    jump(-5 * 3600_000);
    await pass(1000);
    expect(game.getState().time - time).toBeLessThanOrEqual(1);
    await pass(5000);
    expect(game.getState().time - time).toBeGreaterThanOrEqual(4);
    expect(game.getState().time - time).toBeLessThanOrEqual(6);
  });

  it('überlebt Fehler in der Simulation und in Aktionen', async () => {
    const { game, act, ui } = await playing();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = act((s: GameState) => {
      s.resources.wood = NaN;
      throw new Error('kaputt');
    });
    expect(result.ok).toBe(false);
    expect(Number.isFinite(game.getState().resources.wood)).toBe(true);
    expect(ui.get().toasts.map((t) => t.text)).toContain('Etwas ist schiefgelaufen');
    expect(errors).toHaveBeenCalled();
    const { time } = game.getState();
    await pass(3000);
    expect(game.getState().time).toBeGreaterThan(time);
  });
});

describe('Abwesenheit', () => {
  it('holt eine lange Pause in Häppchen nach, deckelt sie und legt einen Bericht vor', async () => {
    const { game, session, ui, act } = await playing();
    act((s) => gather(s, 'wood'));
    show('hidden');
    await settle();
    const { time } = game.getState();
    // Im Hintergrund ruht das Spiel.
    await pass(30_000);
    expect(game.getState().time).toBe(time);
    jump(20 * 3600_000);
    show('visible');
    expect(session.getState().catchUp).not.toBeNull();
    expect(act((s) => gather(s, 'wood')).ok).toBe(false);
    for (let i = 0; i < 20_000 && session.getState().catchUp; i++) {
      await vi.advanceTimersByTimeAsync(1);
      expect(session.getState().catchUp?.progress ?? 1).toBeLessThanOrEqual(1);
    }
    const dialog = ui.get().dialogs[0];
    if (dialog?.kind !== 'offline') throw new Error('Bericht fehlt');
    const cap = TIME.offlineCapHours * 3600;
    expect(dialog.report.capped).toBe(true);
    expect(dialog.report.seconds).toBeGreaterThanOrEqual(cap);
    expect(dialog.report.seconds).toBeLessThan(cap + 60);
    expect(dialog.report.away).toBeGreaterThanOrEqual(20 * 3600);
    expect(game.getState().time - time).toBe(dialog.report.seconds);
    expect(dialog.report.gains[0]?.res).toBe('gold');
    expect(Math.abs(Date.now() - game.getState().lastSeen)).toBeLessThan(2000);
  });

  it('setzt nach dem Laden dort fort, wo zuletzt gesichert wurde', async () => {
    const first = await playing();
    await pass(5000);
    const { time } = first.game.getState();
    await drive(first.session.exitToMenu());
    expect(first.session.getState()).toMatchObject({ phase: 'menu', slot: null });
    expect(first.game.peek()).toBeNull();
    expect(first.session.getState().slots).toHaveLength(1);
    first.db.closeDb();
    channels = [];
    jump(300_000);
    const second = await drive(openTab());
    expect((await drive(second.session.continueLast())).ok).toBe(true);
    const state = second.game.getState();
    expect(state.kingdomName).toBe('Eichental');
    expect(state.time - time).toBeGreaterThanOrEqual(299);
    expect(second.ui.get().dialogs.some((d) => d.kind === 'offline')).toBe(true);
  });
});

describe('Sichern', () => {
  it('sichert beim Verlassen sofort und regelmäßig von selbst', async () => {
    const { session, game, act } = await playing();
    const saved = () => session.getState().lastSavedAt ?? 0;
    await pass(3000);
    const early = saved();
    await pass(21_000);
    expect(saved()).toBeGreaterThan(early);
    act((s) => gather(s, 'wood'), { save: false });
    const { wood } = game.getState().resources;
    show('hidden');
    await settle();
    expect(session.getState().lastSavedAt).toBe(Date.now());
    const exported = await drive(session.exportSave(1));
    expect(exported.ok && exported.value.fileName).toBe('realmforge-eichental-2026-05-17.txt');
    if (!exported.ok) return;
    expect((await drive(session.importSave(exported.value.text, 2))).ok).toBe(true);
    await drive(session.exitToMenu());
    expect(session.getState().slots.map((s) => s.slot)).toEqual([1, 2]);
    await drive(session.loadGame(2));
    expect(game.getState().resources.wood).toBeCloseTo(wood, 3);
  });

  it('sichert vor dem Überschreiben und bietet bei Schäden eine Wiederherstellung an', async () => {
    const { session, game, db } = await playing();
    await pass(5000);
    await drive(session.newGame(1, { kingdomName: 'Neuland', rulerName: 'Berta' }));
    const [backup] = await session.listBackups(1);
    expect(backup).toMatchObject({ reason: 'overwrite', meta: { kingdomName: 'Eichental' } });
    await drive(session.exitToMenu());
    await db.withStores(['saves'], 'readwrite', async (tx) => { await tx.put('saves', 1, { json: '{}', checksum: 'x' }); });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect((await drive(session.loadGame(1))).ok).toBe(false);
    const { loadError, phase } = session.getState();
    expect(phase).toBe('menu');
    expect(loadError).toMatchObject({ slot: 1, code: 'corrupt', backup: { meta: { kingdomName: 'Eichental' } } });
    if (!loadError?.backup) return;
    expect((await drive(session.restoreBackup(loadError.backup))).ok).toBe(true);
    expect(game.getState().kingdomName).toBe('Eichental');
  });

  it('hält einen Speicherengpass beim Überschreiben nicht für einen fremden Tab', async () => {
    const first = await playing();
    await drive(first.session.exitToMenu());
    first.db.closeDb();
    channels = [];
    const { session, game, ui } = await drive(openTab());
    const { put } = IDBObjectStore.prototype;
    let full = true;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (full) throw new DOMException('voll', 'QuotaExceededError');
      return put.apply(this, args);
    });
    expect((await drive(session.newGame(1, { kingdomName: 'Neuland', rulerName: 'Berta' }))).ok).toBe(true);
    expect(session.getState()).toMatchObject({ phase: 'playing', saveStatus: 'error', blocked: false });
    expect(ui.get().toasts.some((t) => t.text.includes('Speicher deines Geräts ist voll'))).toBe(true);
    full = false;
    expect(await session.saveNow()).toBe(true);
    expect(session.getState()).toMatchObject({ phase: 'playing', saveStatus: 'idle', saveError: null });
    expect(game.getState().kingdomName).toBe('Neuland');
    expect((await session.listBackups(1))[0]).toMatchObject({ reason: 'overwrite', meta: { kingdomName: 'Eichental' } });
  });

  it('sichert beim Verlassen auch gerade geänderte Einstellungen', async () => {
    const { updateSettings, settings } = await playing();
    const { loadSettings } = await import('../../src/services/storage');
    updateSettings({ music: 0.25 });
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(await loadSettings()).toEqual({ ...settings.get(), music: 0.25 });
  });

  it('ersetzt beim Verlassen kein Reich, dessen Sicherung noch aussteht', async () => {
    const first = await playing();
    await drive(first.session.exitToMenu());
    first.db.closeDb();
    channels = [];
    const { session, ui } = await drive(openTab());
    const { put } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'backups') throw new DOMException('voll', 'QuotaExceededError');
      return put.apply(this, args);
    });
    await drive(session.newGame(1, { kingdomName: 'Neuland', rulerName: 'Berta' }));
    expect(ui.get().toasts).toHaveLength(1);
    show('hidden');
    await settle();
    const { listSlots } = await import('../../src/services/storage');
    expect((await listSlots())[0]?.kingdomName).toBe('Eichental');
  });

  it('legt das laufende Reich neu an, wenn der Browser die Websitedaten räumt', async () => {
    const { session, game } = await playing();
    await drive(session.exitToMenu());
    await drive(session.newGame(2, { kingdomName: 'Neuland', rulerName: 'Berta' }));
    await pass(5000);
    await new Promise((resolve) => { indexedDB.deleteDatabase('realmforge').addEventListener('success', resolve); });
    expect(await session.saveNow()).toBe(true);
    expect(session.getState()).toMatchObject({ phase: 'playing', blocked: false, saveStatus: 'idle' });
    const { time } = game.getState();
    await drive(session.exitToMenu());
    expect(session.getState().slots.map((s) => s.kingdomName)).toEqual(['Neuland']);
    await drive(session.loadGame(2));
    expect(game.getState().time).toBe(time);
  });

  it('zeigt bei hängendem Speicher keine leeren Plätze, sondern versucht es auf Wunsch erneut', async () => {
    const first = await playing();
    await drive(first.session.exitToMenu());
    first.db.closeDb();
    channels = [];
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hang = vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(() => new EventTarget() as IDBOpenDBRequest);
    const { session } = await drive(openTab());
    expect(session.getState()).toMatchObject({ phase: 'menu', stuck: true, persistent: true });
    expect((await session.newGame(1, names)).ok).toBe(false);
    expect(await drive(session.retryStorage())).toBe(false);
    hang.mockRestore();
    expect(await drive(session.retryStorage())).toBe(true);
    expect(session.getState()).toMatchObject({ stuck: false, persistent: true, blocked: false, slots: [{ kingdomName: 'Eichental' }] });
  });

  it('spielt bei hängendem Speicher nur auf ausdrücklichen Wunsch ohne ihn', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(() => new EventTarget() as IDBOpenDBRequest);
    const { session } = await drive(openTab());
    await drive(session.playWithoutStorage());
    expect(session.getState()).toMatchObject({ stuck: false, persistent: false, phase: 'menu' });
    expect((await drive(session.newGame(1, names))).ok).toBe(true);
  });

  it('gründet eine Dynastie nur mit Sicherung des alten Reichs', async () => {
    const { session, game } = await playing();
    const { heritageChoices } = await import('../../src/game/systems/prestige');
    const heritage = heritageChoices(game.getState())[0]?.id ?? '';
    const options = { rulerName: 'Konrad', kingdomName: 'Neureich', heritage };
    expect((await drive(session.foundDynasty(options))).ok).toBe(false);
    const state = game.getState();
    state.age = 4;
    const result = await drive(session.foundDynasty(options));
    expect(result.ok && result.value).toBeGreaterThan(0);
    expect(game.getState()).toBe(state);
    expect(state).toMatchObject({ kingdomName: 'Neureich', age: 0, prestige: { count: 1 } });
    expect(state.quests.dailyKey).toBe('2026-05-17');
    expect((await session.listBackups(1)).find((b) => b.reason === 'prestige')?.meta.age).toBe(4);
  });
});

describe('Mehrere Tabs', () => {
  it('sperrt den zweiten Tab und übergibt auf Wunsch samt letztem Stand', async () => {
    const first = await playing();
    await pass(4000);
    const second = await drive(openTab());
    expect(second.session.getState().blocked).toBe(true);
    expect((await second.session.loadGame(1)).ok).toBe(false);
    expect(await drive(second.session.takeOver())).toBe(true);
    await settle();
    expect(first.session.getState()).toMatchObject({ blocked: true, phase: 'menu' });
    expect(first.game.peek()).toBeNull();
    expect((await drive(second.session.continueLast())).ok).toBe(true);
    expect(second.game.getState().time).toBeGreaterThanOrEqual(4);
    // Der verdrängte Tab schreibt nichts mehr.
    expect(await first.session.saveNow()).toBe(false);
  });
});

/** Web Locks, soweit das Spiel sie nutzt: exklusiv, `ifAvailable` und `steal`. */
function fakeLocks() {
  let holder: { reject: (error: unknown) => void } | null = null;
  return {
    request(_name: string, options: { ifAvailable?: boolean; steal?: boolean }, use: (lock: object | null) => Promise<void> | undefined): Promise<void> {
      if (holder && !options.steal) return Promise.resolve(use(null));
      holder?.reject(new DOMException('entrissen', 'AbortError'));
      return new Promise((resolve, reject) => {
        const mine = { reject };
        holder = mine;
        void use({})?.then(() => {
          if (holder === mine) holder = null;
          resolve();
        });
      });
    },
  };
}

describe('Web Locks', () => {
  beforeEach(() => { vi.stubGlobal('navigator', { locks: fakeLocks() }); });

  it('entreißt einem eingefrorenen Tab das Spielrecht, ohne dass dieser den Stand überschreibt', async () => {
    const first = await playing();
    await pass(4000);
    // Der eingefrorene Tab hört keine Zurufe mehr.
    channels = [];
    const second = await drive(openTab());
    expect(second.session.getState().blocked).toBe(true);
    expect(await drive(second.session.takeOver())).toBe(true);
    await settle();
    expect(first.session.getState().blocked).toBe(true);
    expect((await drive(second.session.continueLast())).ok).toBe(true);
    await pass(3000);
    await second.session.saveNow();
    const { time } = second.game.getState();
    expect(second.session.getState().slots[0]?.playtime).toBe(time);
    // Zurückgeben und wieder übernehmen funktioniert in beide Richtungen.
    expect(await drive(first.session.takeOver())).toBe(true);
    await settle();
    expect(second.session.getState().blocked).toBe(true);
    expect((await drive(first.session.continueLast())).ok).toBe(true);
    expect(first.game.getState().time).toBeGreaterThanOrEqual(time);
  });

  it('hält an, sobald der Speicher einen fremden Schreiber meldet', async () => {
    const { session, db } = await playing();
    await pass(2000);
    await db.withStores(['slots'], 'readwrite', async (tx) => {
      await tx.put('slots', 1, { ...(await tx.get<object>('slots', 1)), writer: 'fremd' });
    });
    expect(await session.saveNow()).toBe(false);
    expect(session.getState()).toMatchObject({ blocked: true, phase: 'menu' });
  });
});

const fail = () => ({ ok: false as const, error: 'Geht nicht' });

describe('Aktualisierung', () => {
  interface Callbacks { onNeedRefresh(): void; onNeedReload(): void; onRegisteredSW(url: string, registration: unknown): void }
  let callbacks: Callbacks;
  const reload = vi.fn();
  const skipWaiting = vi.fn();
  let waiting: EventTarget & { state: string };
  beforeEach(() => {
    reload.mockClear();
    skipWaiting.mockClear();
    waiting = Object.assign(new EventTarget(), { state: 'installed' });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve({}) } });
    vi.doMock('virtual:pwa-register', () => ({
      registerSW: (given: Callbacks) => {
        callbacks = given;
        return async () => { skipWaiting(); };
      },
    }));
  });
  afterEach(() => { vi.doUnmock('virtual:pwa-register'); });
  const updates = (ui: Runtime['ui']) => ui.get().toasts.filter((t) => t.text === 'Eine neue Version liegt bereit');

  it('meldet eine neue Version im laufenden Spiel genau einmal und führt zu den Einstellungen', async () => {
    const { registerPwa, ui, goto } = await playing();
    registerPwa();
    callbacks.onNeedRefresh();
    expect(updates(ui)).toMatchObject([{ goto: 'settings', count: 1 }]);
    await pass(20_000);
    expect(updates(ui)).toEqual([]);
    goto('settings');
    expect(ui.get().sheets.map((s) => s.name)).toEqual(['settings']);
  });

  it('überlässt den Hinweis im Hauptmenü dem Menü', async () => {
    const { registerPwa, session, ui } = await drive(openTab());
    registerPwa();
    callbacks.onNeedRefresh();
    await drive(session.newGame(1, names));
    expect(updates(ui)).toEqual([]);
  });

  it('startet die neue Version auch, wenn noch kein Service Worker die Seite steuert, und lädt nur einmal neu', async () => {
    const { registerPwa, updateApp, session } = await playing();
    registerPwa();
    callbacks.onRegisteredSW('', { waiting });
    callbacks.onNeedRefresh();
    await pass(3000);
    const work = updateApp();
    await settle();
    expect(session.getState().lastSavedAt).toBe(Date.now());
    expect(skipWaiting).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    waiting.state = 'activated';
    waiting.dispatchEvent(new Event('statechange'));
    expect(reload).toHaveBeenCalledOnce();
    callbacks.onNeedReload();
    expect(await drive(work)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('lädt auch neu, wenn sich der neue Service Worker nicht meldet', async () => {
    const { registerPwa, updateApp } = await drive(openTab());
    registerPwa();
    callbacks.onNeedRefresh();
    expect(await drive(updateApp())).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('weiß auch in späteren Sitzungen, dass das Spiel offline läuft', async () => {
    const { registerPwa } = await drive(openTab());
    registerPwa();
    await settle();
    const { pwa } = await import('../../src/services/pwa');
    expect(pwa.getState().offlineReady).toBe(true);
  });
});

describe('Oberfläche', () => {
  it('ordnet Dialoge nach Dringlichkeit und fasst Aufstiege zusammen', async () => {
    const { ui, closeDialog, confirm } = await drive(openTab());
    const { pushDialog } = await import('../../src/store/ui');
    pushDialog({ kind: 'event', uid: 7 });
    pushDialog({ kind: 'levelUp', level: 3, from: 2 });
    pushDialog({ kind: 'levelUp', level: 5, from: 4 });
    pushDialog({ kind: 'event', uid: 7 });
    const answer = confirm({ title: 'Abreißen?', text: 'Wirklich?' });
    expect(ui.get().dialogs.map((d) => d.kind)).toEqual(['confirm', 'levelUp', 'event']);
    expect(ui.get().dialogs[1]).toMatchObject({ from: 2, level: 5 });
    closeDialog(ui.get().dialogs[0]?.id ?? 0, true);
    expect(await answer).toBe(true);
  });

  it('begrenzt und bündelt Meldungen', async () => {
    const { ui, toast } = await drive(openTab());
    for (const text of ['a', 'b', 'b', 'c', 'd']) toast(text);
    expect(ui.get().toasts.map((t) => [t.text, t.count])).toEqual([['b', 2], ['c', 1], ['d', 1]]);
    await pass(10_000);
    expect(ui.get().toasts).toEqual([]);
  });

  it('führt zu Zielen und hält den Bauplatz in der Hand', async () => {
    const { ui, goto, beginBuild, confirmPlacement, placementCheck, game } = await playing();
    goto('market');
    expect(ui.get()).toMatchObject({ screen: 'economy', tabs: { economy: 'market' } });
    goto('quests');
    expect(ui.get().screen).toBe('economy');
    expect(ui.get().sheets.map((s) => s.name)).toEqual(['quests']);
    const before = game.getState().buildings.length;
    game.getState().resources.wood = 200;
    game.getState().resources.stone = 200;
    expect(beginBuild('tent')).toBe(true);
    expect(ui.get()).toMatchObject({ screen: 'kingdom', sheets: [], placement: { mode: 'new', type: 'tent' } });
    expect(placementCheck()?.ok).toBe(true);
    expect(confirmPlacement().ok).toBe(true);
    expect(ui.get().placement).toBeNull();
    beginBuild('road');
    expect(confirmPlacement().ok).toBe(true);
    expect(ui.get().placement).toMatchObject({ type: 'road' });
    expect(placementCheck()?.ok).toBe(true);
    expect(game.getState().buildings).toHaveLength(before + 2);
  });

  it('meldet gescheiterte Aktionen nur, wenn gewünscht', async () => {
    const { act, ui } = await playing();
    act(fail, { silent: true });
    expect(ui.get().toasts).toEqual([]);
    act(fail);
    expect(ui.get().toasts.map((t) => t.text)).toEqual(['Geht nicht']);
  });
});

describe('Kalender', () => {
  it('bildet örtliche Tages- und ISO-Wochenschlüssel', () => {
    expect(dayKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    for (const [y, m, d, week] of [[2026, 0, 1, '2026-W01'], [2027, 0, 1, '2026-W53'], [2027, 0, 4, '2027-W01'], [2024, 11, 30, '2025-W01'], [2026, 4, 17, '2026-W20'], [2026, 4, 18, '2026-W21']] as const) {
      expect(weekKey(new Date(y, m, d, 23, 59))).toBe(week);
    }
  });
});

describe('Ton im Hintergrund', () => {
  it('verstummt, wenn die Freigabe erst gelingt, nachdem die App wieder verborgen ist', async () => {
    let grant: () => void = () => undefined;
    let state = 'suspended';
    class Context extends EventTarget {
      get state(): string { return state; }
      private enter(next: string): void {
        state = next;
        this.dispatchEvent(new Event('statechange'));
      }
      resume = (): Promise<void> => new Promise((resolve) => { grant = () => { this.enter('running'); resolve(); }; });
      suspend = async (): Promise<void> => { this.enter('suspended'); };
    }
    const bus = { gain: { setTargetAtTime: () => undefined, setValueAtTime: () => undefined } };
    vi.doMock('../../src/audio/graph', () => ({ buildGraph: () => ({ ctx: { currentTime: 0 }, sfx: bus, music: bus, ambience: bus }) }));
    vi.stubGlobal('AudioContext', Context);
    vi.stubGlobal('navigator', {});
    vi.resetModules();
    const { audio } = await import('../../src/audio');
    vi.doUnmock('../../src/audio/graph');
    audio.applySettings({ music: 0, sfx: 0, ambience: 0, haptics: false });
    audio.install();
    audio.unlock();
    show('hidden');
    grant();
    await settle();
    expect(state).toBe('suspended');
    show('visible');
    grant();
    await settle();
    expect(state).toBe('running');
    show('hidden');
  });
});

describe('Musik', () => {
  const styles: Style[] = ['menu', 0, 1, 2, 3];

  it('bleibt in der Tonart und folgt der Form A A′ B A', () => {
    for (const style of styles) for (let number = 0; number < 6; number++) {
      const piece = compose(style, number);
      const scale = new Set(MODES[piece.mode].map((step) => (piece.tonic + step) % 12));
      for (const note of piece.notes) {
        if (note.voice === 'dum' || note.voice === 'tek' || note.voice === 'jingle') continue;
        expect(scale.has(note.midi % 12)).toBe(true);
        expect(note.midi).toBeGreaterThanOrEqual(36);
        expect(note.midi).toBeLessThanOrEqual(96);
      }
      expect(piece.notes.every((n) => n.t >= 0 && n.t < piece.beats && n.d > 0 && n.v > 0)).toBe(true);
      expect(piece.form.slice(0, 5).map((f) => f.name)).toEqual(['Vorspiel', 'A', 'A′', 'B', 'A']);
      expect((piece.beats * 60) / piece.bpm).toBeGreaterThan(60);
    }
  });

  it('komponiert wiederholbar, je Nummer verschieden und nachts ruhiger', () => {
    expect(compose(1, 3)).toEqual(compose(1, 3));
    expect(compose(1, 3).notes).not.toEqual(compose(1, 4).notes);
    const calm = compose(3, 0, true);
    expect(calm.notes.some((n) => n.voice === 'dum' || n.voice === 'jingle')).toBe(false);
    expect(calm.bpm).toBeLessThan(compose(3, 0).bpm);
  });

  it('stimmt gezupfte Saiten auf unter zwei Cent genau', () => {
    const tone = { seconds: 1, damping: 0.5, decay: 3, softness: 0.5, position: 0.2 };
    for (const midi of [45, 57, 69, 81]) {
      const { data, freq } = renderPluck(midiToFreq(midi), tone, 32000);
      const period = 32000 / freq;
      const lag = period * 10;
      const match = (offset: number) => {
        const shifted = lag + offset, whole = Math.floor(shifted), part = shifted - whole;
        let dot = 0, a = 0, b = 0;
        for (let i = 4000; i < 12000; i++) {
          const x = data[i] ?? 0, y = (data[i + whole] ?? 0) * (1 - part) + (data[i + whole + 1] ?? 0) * part;
          dot += x * y; a += x * x; b += y * y;
        }
        return dot / Math.sqrt(a * b);
      };
      const step = lag * (2 ** (2 / 1200) - 1);
      expect(match(0)).toBeGreaterThan(0.95);
      expect(match(0)).toBeGreaterThan(match(step * 4));
      expect(match(0)).toBeGreaterThan(match(-step * 4));
    }
  });
});
