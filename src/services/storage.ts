/**
 * Spielstände auf dem Gerät: fünf Plätze, je bis zu drei automatische und drei anlassbezogene Sicherungen.
 * Jeder Schreibvorgang legt Kopfdaten, Inhalt und fällige Sicherung in EINER Transaktion ab.
 */
import { SAVE_VERSION } from '../game/data/balance';
import type { AgeIndex, GameState, Settings } from '../game/types';
import { checksum } from './checksum';
import { initDb, isPersistent, keepInMemory, withStores, type StoreKey, type StoreName, type StoreTx } from './db';
import { StorageError } from './errors';
import { erase, jot, readNote } from './journal';
import { migrate, type RawState } from './migrations';
import { validateState } from './validate';

export type SlotId = 1 | 2 | 3 | 4 | 5;
export const SLOTS: readonly SlotId[] = [1, 2, 3, 4, 5];

/** Kopfdaten eines Spielstands für die Auswahl – ohne den Inhalt zu laden. */
export interface SlotMeta {
  slot: SlotId;
  kingdomName: string;
  rulerName: string;
  age: AgeIndex;
  level: number;
  population: number;
  /** Gespielte Sekunden über alle Dynastien. */
  playtime: number;
  /** Zahl der bisherigen Dynastiewechsel. */
  dynasty: number;
  /** Echtzeit der letzten Sicherung (ms). */
  savedAt: number;
}

export type BackupReason = 'auto' | 'import' | 'prestige' | 'overwrite' | 'migration' | 'restore';
export interface BackupInfo { id: string; slot: SlotId; reason: BackupReason; createdAt: number; meta: SlotMeta }

interface Payload { json: string; checksum: string }
interface SlotRecord { meta: SlotMeta; /** Tab, der den Platz zuletzt für sich beansprucht hat. */ writer: string }
interface BackupRecord extends BackupInfo, Payload {}

/** Synchron gezogener Abzug eines Zustands; spätere Änderungen am Zustand berühren ihn nicht. */
export interface Snapshot extends Payload { meta: Omit<SlotMeta, 'slot'> }

export const BACKUP = { autoInterval: 10 * 60_000, keepAuto: 3, keepSpecial: 3 } as const;

export function takeSnapshot(state: GameState, now: number): Snapshot {
  const json = JSON.stringify(state);
  return { json, checksum: checksum(json), meta: metaOf(state, now) };
}

const metaOf = (state: GameState, savedAt: number): Omit<SlotMeta, 'slot'> => ({
  kingdomName: state.kingdomName, rulerName: state.rulerName, age: state.age, level: state.level, population: state.population.total,
  playtime: Math.round((state.lifetime.playtime ?? 0) + state.time), dynasty: state.prestige.count, savedAt,
});

/** Schreibt ohne vorheriges Lesen und schließt im selben Zug ab. */
const putNow = (...entries: readonly (readonly [store: StoreName, key: StoreKey, value: unknown])[]): Promise<void> =>
  withStores([...new Set(entries.map(([store]) => store))], 'readwrite', async (tx) => {
    const written = entries.map((entry) => tx.put(...entry));
    tx.commit();
    await Promise.all(written);
  });

const intact = (p: Payload | undefined): p is Payload => !!p && typeof p.json === 'string' && checksum(p.json) === p.checksum;

// ───────────────────────────── Eil-Stand ─────────────────────────────

/** Beim Verlassen der Seite notierter Stand, bis er in der Datenbank steht. */
interface UrgentNote { slot: SlotId; record: SlotRecord; payload: Payload }
const NOTE = { realm: 'reich', settings: 'einstellungen' } as const;
let urgentNote: { slot: SlotId; drop: () => void } | null = null;

/** Der Platz hat einen neueren Inhalt oder ist gelöscht: Die Notiz `note` dazu ist überholt. */
const settleNote = (slot: SlotId, note = urgentNote): void => { if (note?.slot === slot) note.drop(); };

/**
 * Holt einen Eil-Stand nach, dessen Schreibvorgang mit der Seite abgebrochen wurde. Nur mit Spielrecht aufrufen.
 * Hat inzwischen ein anderer Tab den Platz übernommen, gilt dessen Stand.
 */
export async function recoverUrgent(): Promise<void> {
  if (!isPersistent()) return;
  const note = readNote(NOTE.realm) as UrgentNote | null;
  if (!note) return;
  if (SLOTS.includes(note.slot) && note.record?.meta && intact(note.payload)) {
    await withStores(['slots', 'saves'], 'readwrite', async (tx) => {
      const current = await tx.get<SlotRecord>('slots', note.slot);
      if (current && current.writer !== note.record.writer) return;
      await tx.put('saves', note.slot, note.payload);
      await tx.put('slots', note.slot, note.record);
    });
  }
  erase(NOTE.realm);
}

// ───────────────────────────── Sicherungen ─────────────────────────────

async function backupsOf(tx: StoreTx, slot: SlotId): Promise<BackupRecord[]> {
  const all = await tx.getAll<BackupRecord>('backups');
  return all.filter((b) => b.slot === slot).sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
}

/** Legt eine Sicherung an und entfernt überzählige derselben Art. Beschädigte Inhalte werden nie gesichert. */
async function putBackup(tx: StoreTx, slot: SlotId, reason: BackupReason, payload: Payload | undefined, meta: SlotMeta, now: number): Promise<void> {
  if (!intact(payload)) return;
  const existing = await backupsOf(tx, slot);
  if (existing.some((b) => b.checksum === payload.checksum && b.reason === reason)) return;
  let id = `${slot}:${now}:${reason}`;
  while (existing.some((b) => b.id === id)) id += '+';
  const record: BackupRecord = { id, slot, reason, createdAt: now, meta, json: payload.json, checksum: payload.checksum };
  await tx.put('backups', record.id, record);
  const kind = existing.filter((b) => (b.reason === 'auto') === (reason === 'auto'));
  const keep = reason === 'auto' ? BACKUP.keepAuto : BACKUP.keepSpecial;
  for (const old of kind.slice(keep - 1)) await tx.remove('backups', old.id);
}

const toInfo = ({ id, slot, reason, createdAt, meta }: BackupRecord): BackupInfo => ({ id, slot, reason, createdAt, meta });

/** Sicherungen eines Platzes, neueste zuerst; nur solche mit gültiger Prüfsumme. */
export const listBackups = (slot: SlotId): Promise<BackupInfo[]> =>
  withStores(['backups'], 'readonly', async (tx) => (await backupsOf(tx, slot)).filter(intact).map(toInfo));

// ───────────────────────────── Plätze ─────────────────────────────

/** Belegte Plätze in Platzreihenfolge. */
export const listSlots = (): Promise<SlotMeta[]> =>
  withStores(['slots'], 'readonly', async (tx) => (await tx.getAll<SlotRecord>('slots')).map((r) => r.meta).sort((a, b) => a.slot - b.slot));

export interface SaveOptions {
  /** Kennung des schreibenden Tabs. */
  writer: string;
  /** Wahr = Platz übernehmen, auch wenn er leer ist oder einem anderen Tab gehört. */
  claim?: boolean;
  /** Vorherigen Inhalt mit diesem Anlass sichern (zusätzlich zur Zehn-Minuten-Regel). */
  backup?: BackupReason;
  /** Beim Verlassen der Seite: sofort schreiben, ohne vorher zu lesen, und bis zum Erfolg zusätzlich notieren. */
  urgent?: boolean;
}

/**
 * Schreibt einen Abzug. Fehler: 'conflict' (anderer Tab), 'missing' (Platz inzwischen gelöscht oder geräumt),
 * 'quota' (Speicher voll, auch nach dem Verwerfen automatischer Sicherungen), 'unavailable'.
 */
export async function saveSnapshot(slot: SlotId, snapshot: Snapshot, options: SaveOptions): Promise<SlotMeta> {
  const meta: SlotMeta = { slot, ...snapshot.meta };
  const record: SlotRecord = { meta, writer: options.writer };
  const payload: Payload = { json: snapshot.json, checksum: snapshot.checksum };
  if (options.urgent) {
    if (isPersistent()) urgentNote = { slot, drop: jot(NOTE.realm, { slot, record, payload } satisfies UrgentNote) };
    const note = urgentNote;
    await putNow(['slots', slot, record], ['saves', slot, payload]);
    settleNote(slot, note);
    return meta;
  }
  const older = urgentNote;
  const write = (withBackup: boolean) => withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
    const current = await tx.get<SlotRecord>('slots', slot);
    if (!options.claim && !current) throw new StorageError('missing', 'Der Platz dieses Reichs ist nicht mehr da.');
    if (!options.claim && current?.writer !== options.writer) {
      throw new StorageError('conflict', 'Dieses Reich wird inzwischen in einem anderen Fenster gespielt.');
    }
    if (!withBackup) {
      for (const old of await backupsOf(tx, slot)) if (old.reason === 'auto') await tx.remove('backups', old.id);
    } else if (current) {
      const newest = options.backup ? undefined : (await backupsOf(tx, slot)).find((b) => b.reason === 'auto');
      // Auch eine zurückgestellte Uhr darf die Sicherungen nicht dauerhaft aussetzen.
      if (options.backup || !newest || Math.abs(meta.savedAt - newest.createdAt) >= BACKUP.autoInterval) {
        await putBackup(tx, slot, options.backup ?? 'auto', await tx.get<Payload>('saves', slot), current.meta, meta.savedAt);
      }
    }
    await tx.put('saves', slot, payload);
    await tx.put('slots', slot, record);
  });
  try {
    await write(true);
  } catch (error) {
    // Bei vollem Speicher weichen zuerst die automatischen Sicherungen; ausdrückliche Sicherungen sind Pflicht.
    if (!(error instanceof StorageError) || error.code !== 'quota' || options.backup) throw error;
    await write(false);
  }
  settleNote(slot, older);
  return meta;
}

/** Sichert einen Abzug als Wiederherstellungspunkt, ohne den Platz selbst zu verändern. */
export const backupSnapshot = (slot: SlotId, snapshot: Snapshot, reason: BackupReason): Promise<void> =>
  withStores(['backups'], 'readwrite', (tx) => putBackup(tx, slot, reason, snapshot, { slot, ...snapshot.meta }, snapshot.meta.savedAt));

export interface Loaded {
  state: GameState;
  /** Behobene Kleinigkeiten als deutsche Sätze; meist leer. */
  repairs: string[];
  /** Ursprüngliche Version, falls umgewandelt wurde. */
  migratedFrom: number | null;
}

/** Text → geprüfter Zustand. Wirft 'corrupt' oder 'tooNew'. */
export function parseState(json: string): Loaded {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (error) {
    throw new StorageError('corrupt', 'Der Spielstand ist nicht lesbar.', { cause: error });
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new StorageError('corrupt', 'Der Spielstand ist nicht lesbar.');
  const migrated = migrate(raw as RawState);
  try {
    return { ...validateState(migrated.raw), migratedFrom: migrated.from === SAVE_VERSION ? null : migrated.from };
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('corrupt', 'Der Aufbau des Spielstands ist beschädigt.', { cause: error });
  }
}

/** Lädt einen Platz mit Prüfsumme, Migration und Reparatur. Vor einer Migration wird das Original gesichert. */
export async function loadSlot(slot: SlotId, now: number): Promise<Loaded> {
  const { payload, record } = await withStores(['slots', 'saves'], 'readonly', async (tx) => ({
    payload: await tx.get<Payload>('saves', slot), record: await tx.get<SlotRecord>('slots', slot),
  }));
  if (!payload && !record) throw new StorageError('missing', 'Auf diesem Platz liegt kein Spielstand.');
  if (!intact(payload)) throw new StorageError('corrupt', 'Die Prüfsumme stimmt nicht: Der Spielstand ist beschädigt.');
  const loaded = parseState(payload.json);
  if (loaded.migratedFrom !== null) {
    const meta = record?.meta ?? { slot, ...metaOf(loaded.state, now) };
    await withStores(['backups'], 'readwrite', (tx) => putBackup(tx, slot, 'migration', payload, meta, now));
  }
  return loaded;
}

/** Neueste Sicherung, die sich tatsächlich laden lässt. */
export async function newestValidBackup(slot: SlotId): Promise<BackupInfo | null> {
  const records = await withStores(['backups'], 'readonly', (tx) => backupsOf(tx, slot));
  for (const record of records) {
    if (!intact(record)) continue;
    try {
      parseState(record.json);
      return toInfo(record);
    } catch { /* nächste, ältere Sicherung versuchen */ }
  }
  return null;
}

/** Setzt einen Platz auf eine Sicherung zurück; der bisherige Inhalt wird – falls unversehrt – selbst gesichert. */
export async function restoreBackup(id: string, writer: string, now: number): Promise<SlotMeta> {
  const restored = await withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
    const record = await tx.get<BackupRecord>('backups', id);
    if (!record || !intact(record)) throw new StorageError('corrupt', 'Diese Sicherung ist nicht mehr lesbar.');
    parseState(record.json);
    const { slot } = record;
    const current = await tx.get<SlotRecord>('slots', slot);
    if (current) await putBackup(tx, slot, 'restore', await tx.get<Payload>('saves', slot), current.meta, now);
    const meta: SlotMeta = { ...record.meta, savedAt: now };
    await tx.put('saves', slot, { json: record.json, checksum: record.checksum } satisfies Payload);
    await tx.put('slots', slot, { meta, writer } satisfies SlotRecord);
    return meta;
  });
  settleNote(restored.slot);
  return restored;
}

/** Löscht einen Platz samt aller Sicherungen endgültig. */
export async function deleteSlot(slot: SlotId): Promise<void> {
  await withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
    await tx.remove('slots', slot);
    await tx.remove('saves', slot);
    for (const backup of await backupsOf(tx, slot)) await tx.remove('backups', backup.id);
  });
  settleNote(slot);
  // Auch eine Notiz aus einer früheren Sitzung, die sich nicht nachholen ließ, darf das Reich nicht zurückbringen.
  if ((readNote(NOTE.realm) as UrgentNote | null)?.slot === slot) erase(NOTE.realm);
}

/** Unveränderter, geprüfter Text eines Platzes (für den Export aus dem Menü). */
export async function readSlotJson(slot: SlotId): Promise<string> {
  const payload = await withStores(['saves'], 'readonly', (tx) => tx.get<Payload>('saves', slot));
  if (!payload) throw new StorageError('missing', 'Auf diesem Platz liegt kein Spielstand.');
  if (!intact(payload)) throw new StorageError('corrupt', 'Der Spielstand ist beschädigt und kann nicht ausgegeben werden.');
  return payload.json;
}

// ───────────────────────────── Einstellungen ─────────────────────────────

export const DEFAULT_SETTINGS: Settings = {
  music: 0.6, sfx: 0.8, ambience: 0.6, haptics: true, reducedMotion: false, showGrid: true, dayNight: true, numberFormat: 'short',
};

/** Übernimmt nur gültige Werte; alles andere fällt auf den Vorgabewert zurück. */
export function sanitizeSettings(raw: unknown, defaults: Settings = DEFAULT_SETTINGS): Settings {
  const source = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const volume = (key: 'music' | 'sfx' | 'ambience') => {
    const v = source[key];
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : defaults[key];
  };
  const flag = (key: 'haptics' | 'reducedMotion' | 'showGrid' | 'dayNight') => (typeof source[key] === 'boolean' ? source[key] : defaults[key]);
  return {
    music: volume('music'), sfx: volume('sfx'), ambience: volume('ambience'),
    haptics: flag('haptics'), reducedMotion: flag('reducedMotion'), showGrid: flag('showGrid'), dayNight: flag('dayNight'),
    numberFormat: source.numberFormat === 'short' || source.numberFormat === 'full' ? source.numberFormat : defaults.numberFormat,
  };
}

/** Eine Notiz vom letzten Verlassen ist neuer als die Datenbank; die nächste Änderung schreibt sie dort fest. */
export const loadSettings = async (defaults: Settings = DEFAULT_SETTINGS): Promise<Settings> =>
  sanitizeSettings(readNote(NOTE.settings) ?? await withStores(['settings'], 'readonly', (tx) => tx.get('settings', 'app')), defaults);
export async function saveSettings(settings: Settings): Promise<void> {
  const drop = isPersistent() ? jot(NOTE.settings, settings) : null;
  await putNow(['settings', 'app', settings]);
  drop?.();
}

/** Kleine dauerhafte Merker, z. B. ob ein Hinweis schon weggetippt wurde. */
export const loadFlag = (name: string): Promise<boolean> =>
  withStores(['settings'], 'readonly', async (tx) => (await tx.get('settings', `flag:${name}`)) === true);
export const saveFlag = (name: string, value: boolean): Promise<void> => putNow(['settings', `flag:${name}`, value]);

// ───────────────────────────── Dauerhaftigkeit ─────────────────────────────

export { initDb, keepInMemory };

/** Bittet den Browser, die Daten nicht eigenmächtig zu löschen. Rückgabe: zugesagt? */
export async function requestPersistence(): Promise<boolean> {
  try {
    const { storage } = navigator;
    if (!storage?.persist) return false;
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return false;
  }
}
