import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_VERSION } from '../../src/game/data/balance';
import { simulate } from '../../src/game/engine/simulate';
import { createGame } from '../../src/game/engine/state';
import { gather } from '../../src/game/systems/gathering';
import type { GameState } from '../../src/game/types';
import { checksum } from '../../src/services/checksum';
import { closeDb, initDb, isPersistent, withStores } from '../../src/services/db';
import type { StorageErrorCode } from '../../src/services/errors';
import { migrate, MIGRATIONS } from '../../src/services/migrations';
import {
  BACKUP, DEFAULT_SETTINGS, deleteSlot, listBackups, listSlots, loadSettings, loadSlot, newestValidBackup, parseState, readSlotJson, recoverUrgent, restoreBackup,
  saveSettings, saveSnapshot, takeSnapshot, type SlotId,
} from '../../src/services/storage';
import { decodeSave, encodeSave, exportFileName } from '../../src/services/transfer';
import { validateState } from '../../src/services/validate';

const T0 = 1_760_000_000_000;
const MIN = 60_000;
const me = { writer: 'tab-a' };

function realm(seconds = 600, seed = 7): GameState {
  const state = createGame({ kingdomName: 'Eichental', rulerName: 'Alrik', seed, now: T0 });
  for (let i = 0; i < 20; i++) gather(state, 'wood');
  simulate(state, seconds);
  return state;
}
const plain = (state: GameState) => JSON.parse(JSON.stringify(state)) as GameState;
const save = (slot: SlotId, state: GameState, now = T0, options = {}) => saveSnapshot(slot, takeSnapshot(state, now), { ...me, claim: true, ...options });
const code = async (work: Promise<unknown>): Promise<StorageErrorCode | null> => work.then(() => null, (e: { code: StorageErrorCode }) => e.code);
const damage = (slot: SlotId) => withStores(['saves'], 'readwrite', async (tx) => {
  const payload = await tx.get<{ json: string; checksum: string }>('saves', slot);
  if (payload) await tx.put('saves', slot, { ...payload, json: payload.json.replace('"gold":', '"gold":9') });
});

beforeEach(async () => {
  closeDb();
  globalThis.indexedDB = new IDBFactory();
  await initDb();
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const key of Object.keys(MIGRATIONS)) delete MIGRATIONS[Number(key)];
});

describe('Spielstände', () => {
  it('speichert und lädt ohne Verlust', async () => {
    const state = realm();
    const before = plain(state);
    const meta = await save(2, state);
    expect(meta).toMatchObject({ slot: 2, kingdomName: 'Eichental', rulerName: 'Alrik', age: 0, level: state.level, playtime: 600, savedAt: T0 });
    expect(await listSlots()).toEqual([meta]);
    const loaded = await loadSlot(2, T0);
    expect(loaded.repairs).toEqual([]);
    expect(loaded.migratedFrom).toBeNull();
    expect(loaded.state).toEqual(before);
  });

  it('hält den Stand zum Zeitpunkt des Abzugs fest, auch wenn das Spiel weiterläuft', async () => {
    const state = realm();
    const before = plain(state);
    const pending = save(1, state);
    simulate(state, 50);
    await pending;
    expect((await loadSlot(1, T0)).state).toEqual(before);
  });

  it('meldet leere Plätze und löscht samt Sicherungen', async () => {
    expect(await code(loadSlot(3, T0))).toBe('missing');
    await save(3, realm());
    await save(3, realm(700), T0 + 11 * MIN);
    expect(await listBackups(3)).toHaveLength(1);
    await deleteSlot(3);
    expect(await listSlots()).toEqual([]);
    expect(await listBackups(3)).toEqual([]);
  });

  it('überschreibt keinen Platz, den ein anderer Tab übernommen hat', async () => {
    await save(1, realm());
    await saveSnapshot(1, takeSnapshot(realm(700), T0 + 1), me);
    await saveSnapshot(1, takeSnapshot(realm(800), T0 + 2), { writer: 'tab-b', claim: true });
    expect(await code(saveSnapshot(1, takeSnapshot(realm(900), T0 + 3), me))).toBe('conflict');
    expect((await loadSlot(1, T0)).state.time).toBe(800);
    // Ein anderswo gelöschter Platz wird nicht wiederbelebt.
    await deleteSlot(1);
    expect(await code(saveSnapshot(1, takeSnapshot(realm(900), T0 + 4), me))).toBe('missing');
    expect(await listSlots()).toEqual([]);
  });

  it('schreibt beim Verlassen der Seite sofort', async () => {
    await save(1, realm());
    await saveSnapshot(1, takeSnapshot(realm(900), T0 + 5), { ...me, urgent: true });
    expect((await loadSlot(1, T0)).state.time).toBe(900);
  });
});

describe('Verlassen der Seite', () => {
  /** Die Seite verschwindet mitten im Schreiben: Der Browser bricht alle Transaktionen ab, localStorage bleibt. */
  async function leave(work: () => Promise<unknown>[]): Promise<void> {
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => { throw new DOMException('Seite verlassen', 'AbortError'); });
    await Promise.allSettled(work());
    vi.restoreAllMocks();
    closeDb();
    await initDb();
  }
  const notes = new Map<string, string>();
  beforeEach(() => {
    notes.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => notes.get(key) ?? null,
      setItem: (key: string, value: string) => { notes.set(key, value); },
      removeItem: (key: string) => { notes.delete(key); },
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const urgent = (seconds: number) => saveSnapshot(1, takeSnapshot(realm(seconds), T0 + 5), { ...me, urgent: true });

  it('holt Stand und Einstellungen beim nächsten Start nach', async () => {
    await save(1, realm());
    await leave(() => [urgent(900), saveSettings({ ...DEFAULT_SETTINGS, music: 0.1 })]);
    await recoverUrgent();
    expect((await loadSlot(1, T0)).state.time).toBe(900);
    expect((await listSlots())[0]?.savedAt).toBe(T0 + 5);
    expect((await loadSettings()).music).toBe(0.1);
    // Die nächste Änderung löst auch die Notiz der Einstellungen ab.
    await saveSettings(DEFAULT_SETTINGS);
    expect([...notes.keys()]).toEqual([]);
  });

  it('hinterlässt keine Notiz, sobald der Stand in der Datenbank steht', async () => {
    await save(1, realm());
    const early = urgent(700);
    expect(notes.size).toBe(1);
    await early;
    expect(notes.size).toBe(0);
  });

  it('streicht eine überholte Notiz beim nächsten Speichern, Löschen und Wiederherstellen', async () => {
    const fail = async () => {
      vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw quota(); });
      expect(await code(urgent(900))).toBe('quota');
      vi.restoreAllMocks();
      expect(notes.size).toBe(1);
    };
    await save(1, realm());
    await fail();
    await saveSnapshot(1, takeSnapshot(realm(950), T0 + 6), { ...me, backup: 'restore' });
    expect(notes.size).toBe(0);
    await fail();
    await restoreBackup((await listBackups(1))[0]?.id ?? '', 'tab-a', T0 + 7);
    expect(notes.size).toBe(0);
    await fail();
    await deleteSlot(1);
    await recoverUrgent();
    expect(await listSlots()).toEqual([]);
  });

  it('bringt ein gelöschtes Reich nicht aus der Notiz einer früheren Sitzung zurück', async () => {
    await save(1, realm());
    await save(2, realm(700));
    await leave(() => [urgent(900)]);
    const [[key, text]] = [...notes] as [[string, string]];
    // Neu geladene Seite: Von der Notiz weiß nur noch localStorage, das Nachholen war gescheitert.
    vi.resetModules();
    const later = await import('../../src/services/storage');
    await later.initDb();
    await later.deleteSlot(2);
    expect(notes.get(key)).toBe(text);
    await later.deleteSlot(1);
    await later.recoverUrgent();
    expect(await later.listSlots()).toEqual([]);
    expect(notes.size).toBe(0);
  });

  it('verwirft die Notiz, wenn inzwischen ein anderer Tab übernommen hat oder sie beschädigt ist', async () => {
    await save(1, realm());
    await leave(() => [urgent(900)]);
    const [key = '', text = ''] = [...notes][0] ?? [];
    await save(1, realm(700), T0, { writer: 'tab-b' });
    await recoverUrgent();
    expect((await loadSlot(1, T0)).state.time).toBe(700);
    expect(notes.size).toBe(0);

    await save(1, realm(700));
    for (const broken of ['{', '{"slot":1}', '[]', text.replace('gold', 'gelb'), text.replace('"slot":1', '"slot":9')]) {
      notes.set(key, broken);
      await recoverUrgent();
      expect((await loadSlot(1, T0)).state.time).toBe(700);
    }
  });
});

describe('Sicherungen', () => {
  it('rotiert automatische Sicherungen im Zehn-Minuten-Takt', async () => {
    for (let i = 0; i <= 12; i++) await save(1, realm(100 + i), T0 + i * 5 * MIN);
    const backups = await listBackups(1);
    expect(backups).toHaveLength(BACKUP.keepAuto);
    expect(backups.map((b) => (b.createdAt - T0) / MIN)).toEqual([55, 45, 35]);
    expect(backups.every((b) => b.reason === 'auto')).toBe(true);
  });

  it('hält anlassbezogene Sicherungen getrennt', async () => {
    await save(1, realm(100));
    for (let i = 1; i <= 5; i++) await save(1, realm(100 + i), T0 + i * MIN, { backup: 'overwrite' });
    await save(1, realm(300), T0 + 60 * MIN);
    const reasons = (await listBackups(1)).map((b) => b.reason);
    expect(reasons.filter((r) => r === 'overwrite')).toHaveLength(BACKUP.keepSpecial);
    expect(reasons.filter((r) => r === 'auto')).toHaveLength(1);
  });

  it('erkennt Beschädigungen und stellt die neueste gültige Sicherung wieder her', async () => {
    await save(1, realm(100), T0);
    await save(1, realm(200), T0 + 10 * MIN);
    await save(1, realm(300), T0 + 20 * MIN);
    await damage(1);
    expect(await code(loadSlot(1, T0))).toBe('corrupt');
    expect(await code(readSlotJson(1))).toBe('corrupt');
    // Auch die jüngste Sicherung ist defekt: die ältere wird angeboten.
    await withStores(['backups'], 'readwrite', async (tx) => {
      const id = `1:${T0 + 20 * MIN}:auto`;
      const backup = await tx.get<{ json: string }>('backups', id);
      await tx.put('backups', id, { ...backup, json: '{' });
    });
    const backup = await newestValidBackup(1);
    expect(backup?.meta.playtime).toBe(100);
    await restoreBackup(backup?.id ?? '', 'tab-a', T0 + 30 * MIN);
    expect((await loadSlot(1, T0)).state.time).toBe(100);
    // Der beschädigte Stand wurde nicht als Sicherung abgelegt.
    expect((await listBackups(1)).every((b) => b.reason === 'auto')).toBe(true);
  });

  it('sichert den aktuellen Stand, bevor eine Sicherung eingespielt wird', async () => {
    await save(1, realm(100), T0);
    await save(1, realm(200), T0 + 10 * MIN);
    const [backup] = await listBackups(1);
    await restoreBackup(backup?.id ?? '', 'tab-a', T0 + 11 * MIN);
    expect((await listBackups(1)).find((b) => b.reason === 'restore')?.meta.playtime).toBe(200);
  });
});

describe('Migration', () => {
  it('hebt alte Versionen schrittweise an', () => {
    const steps = {
      1: (raw: Record<string, unknown>) => ({ ...raw, gold: raw.coins }),
      2: (raw: Record<string, unknown>) => ({ ...raw, gold: Number(raw.gold) * 2 }),
    };
    expect(migrate({ version: 1, coins: 5 }, 3, steps)).toEqual({ raw: { version: 3, coins: 5, gold: 10 }, from: 1 });
    expect(() => migrate({ version: 0 }, 3, steps)).toThrow(/Version 0/);
    expect(() => migrate({ version: 4 }, 3, steps)).toThrow(/neueren Version/);
    expect(() => migrate({}, 3, steps)).toThrow(/Versionsangabe/);
  });

  it('lädt einen alten Spielstand und bewahrt das Original auf', async () => {
    MIGRATIONS[SAVE_VERSION - 1] = ({ titel, ...raw }) => ({ ...raw, kingdomName: titel });
    const { kingdomName, ...rest } = plain(realm());
    const old = { ...rest, version: SAVE_VERSION - 1, titel: `${kingdomName} der Alte` };
    const json = JSON.stringify(old);
    const snapshot = { ...takeSnapshot(realm(), T0), json, checksum: checksum(json) };
    await saveSnapshot(4, snapshot, { ...me, claim: true });
    const loaded = await loadSlot(4, T0 + 1);
    expect(loaded.state.kingdomName).toBe('Eichental der Alte');
    expect(loaded.state.version).toBe(SAVE_VERSION);
    expect(loaded.migratedFrom).toBe(SAVE_VERSION - 1);
    const [backup] = await listBackups(4);
    expect(backup?.reason).toBe('migration');
  });

  it('ergänzt später hinzugekommene Schlüssel ohne Meldung', () => {
    const raw = plain(realm()) as unknown as Record<string, Record<string, unknown>>;
    delete raw.resources?.jewelry;
    delete raw.regions?.magic_highlands;
    delete raw.wonders;
    const { state, repairs } = validateState(raw);
    expect(repairs).toEqual([]);
    expect(state.resources.jewelry).toBe(0);
    expect(state.regions.magic_highlands.status).toBe('unknown');
    expect(state.wonders.world_tree.stage).toBe(0);
  });
});

describe('Prüfung', () => {
  it('lässt unversehrte Zustände unverändert', () => {
    const state = realm(5000);
    const { state: checked, repairs } = validateState(plain(state));
    expect(repairs).toEqual([]);
    expect(checked).toEqual(plain(state));
  });

  it('behebt kleine Schäden', () => {
    const raw = plain(realm());
    raw.resources.wood = -5;
    raw.resources.stone = null as unknown as number;
    (raw.resources as Record<string, number>).mithril = 4;
    raw.population.happiness = 400;
    raw.population.total = 5;
    const hut = { ...raw.buildings[0]!, uid: raw.buildings[1]!.uid, type: 'lumberjack' as const, x: 5, y: 5, workers: 99, recipe: 'gibtsnicht' };
    raw.buildings.push(hut, { ...hut, uid: 50, type: 'luftschloss' as 'hut' }, { ...hut, uid: 51, x: 99 }, { ...hut, uid: 52, x: 9 }, { ...hut, uid: 53, x: 13 }, { ...hut, uid: 54, x: 17 });
    raw.research.done.push('alchemie-der-zukunft');
    raw.nextId = 3;
    const { state, repairs } = validateState(raw);
    expect(repairs.length).toBeGreaterThan(6);
    expect(state.resources.wood).toBe(0);
    expect(Number.isFinite(state.resources.stone)).toBe(true);
    expect(state.resources).not.toHaveProperty('mithril');
    expect(state.population.happiness).toBe(100);
    expect(new Set(state.buildings.map((b) => b.uid)).size).toBe(state.buildings.length);
    expect(state.buildings.filter((b) => b.type === 'lumberjack')).toHaveLength(4);
    expect(state.buildings.reduce((s, b) => s + b.workers, 0)).toBeLessThanOrEqual(5);
    expect(state.research.done).not.toContain('alchemie-der-zukunft');
    expect(state.nextId).toBeGreaterThan(Math.max(...state.buildings.map((b) => b.uid)));
    simulate(state, 120);
    // Ein zweiter Durchgang findet nichts mehr.
    expect(validateState(plain(state)).repairs).toEqual([]);
  });

  it('weist grobe Schäden ab', () => {
    const broken: ((raw: Record<string, unknown>) => void)[] = [
      (r) => delete r.resources, (r) => delete r.population, (r) => { r.buildings = []; }, (r) => { r.map = null; }, (r) => { r.buildings = 'x'; },
    ];
    for (const breakIt of broken) {
      const raw = plain(realm(10)) as unknown as Record<string, unknown>;
      breakIt(raw);
      expect(() => validateState(raw)).toThrow(/beschädigt/);
    }
    for (const text of ['', '[]', 'null', '{"version":1}']) expect(() => parseState(text)).toThrow();
  });
});

describe('Ausfuhr und Einfuhr', () => {
  it('überträgt einen Stand als Text, auch mit Umbrüchen und Begleittext', async () => {
    const state = realm();
    state.kingdomName = 'Größenwahn 🏰';
    const json = JSON.stringify(state);
    const text = await encodeSave(json);
    expect(text).toMatch(/^RF1\.[A-Za-z0-9+/=]+\.[0-9a-f]{14}$/);
    expect(text.length).toBeLessThan(json.length / 2);
    const wrapped = `Mein Reich:\n ${text.replace(/(.{76})/g, '$1\r\n')}\n`;
    expect((await decodeSave(wrapped)).state).toEqual(plain(state));
  });

  it('kommt ohne CompressionStream aus', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const state = realm();
    const text = await encodeSave(JSON.stringify(state));
    vi.unstubAllGlobals();
    expect((await decodeSave(text)).state).toEqual(plain(state));
  });

  it('erkennt fremde, gekürzte und veränderte Texte', async () => {
    const text = await encodeSave(JSON.stringify(realm()));
    const changed = text.slice(0, 200) + (text[200] === 'A' ? 'B' : 'A') + text.slice(201);
    for (const wrong of ['', 'Hallo', text.slice(0, -40), text.slice(0, 100), changed]) expect(await code(decodeSave(wrong))).toBe('badImport');
  });

  it('bildet lesbare Dateinamen', () => {
    expect(exportFileName('Schöngrün an der Ø', new Date(2026, 4, 7))).toBe('realmforge-schoengruen-an-der-2026-05-07.txt');
    expect(exportFileName('E\u0301lan O\u0308d', new Date(2026, 4, 7))).toBe('realmforge-elan-oed-2026-05-07.txt');
    expect(exportFileName('🏰', new Date(2026, 4, 7))).toBe('realmforge-reich-2026-05-07.txt');
  });
});

const quota = () => new DOMException('voll', 'QuotaExceededError');

describe('Störungen', () => {
  it('opfert bei vollem Speicher automatische Sicherungen und meldet, wenn auch das nicht reicht', async () => {
    await save(1, realm(100), T0);
    await save(1, realm(200), T0 + 10 * MIN);
    await save(1, realm(300), T0 + 20 * MIN);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'backups') throw quota();
      return put.apply(this, args);
    });
    await save(1, realm(400), T0 + 30 * MIN);
    vi.restoreAllMocks();
    expect((await loadSlot(1, T0)).state.time).toBe(400);
    expect(await listBackups(1)).toEqual([]);

    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw quota(); });
    expect(await code(save(1, realm(500), T0 + 40 * MIN))).toBe('quota');
    vi.restoreAllMocks();
    // Der letzte gute Stand bleibt erhalten.
    expect((await loadSlot(1, T0)).state.time).toBe(400);
  });

  it('öffnet eine von iOS geschlossene Verbindung erneut', async () => {
    await save(1, realm());
    const { transaction } = IDBDatabase.prototype;
    let failures = 0;
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...args) {
      if (failures++ === 0) throw new DOMException('closing', 'InvalidStateError');
      return transaction.apply(this, args);
    });
    expect((await loadSlot(1, T0)).state.time).toBe(600);
    expect(failures).toBe(2);
  });

  it('hält einen Speicher, der nur gerade nicht antwortet, nicht für einen fehlenden', async () => {
    await save(1, realm());
    closeDb();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { open } = IDBFactory.prototype;
    vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(() => new EventTarget() as IDBOpenDBRequest);
    const hung = code(initDb());
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await hung).toBe('unavailable');
    vi.spyOn(IDBFactory.prototype, 'open').mockImplementation(open);
    expect(await initDb()).toBe(true);
    expect(await listSlots()).toHaveLength(1);
  });

  it('spielt ohne IndexedDB im Arbeitsspeicher weiter', async () => {
    closeDb();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('indexedDB', undefined);
    expect(await initDb()).toBe(false);
    expect(isPersistent()).toBe(false);
    await save(1, realm());
    expect((await loadSlot(1, T0)).state.time).toBe(600);
    expect(await code(saveSnapshot(1, takeSnapshot(realm(), T0), { writer: 'fremd' }))).toBe('conflict');
    vi.unstubAllGlobals();
  });
});

describe('Einstellungen', () => {
  it('merkt sich Werte und verwirft Unsinn', async () => {
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
    await saveSettings({ ...DEFAULT_SETTINGS, music: 0.2, haptics: false });
    expect(await loadSettings()).toEqual({ ...DEFAULT_SETTINGS, music: 0.2, haptics: false });
    await withStores(['settings'], 'readwrite', (tx) => tx.put('settings', 'app', { music: 'laut', sfx: 7, numberFormat: 'full', extra: 1 }));
    expect(await loadSettings()).toEqual({ ...DEFAULT_SETTINGS, sfx: 1, numberFormat: 'full' });
  });
});
