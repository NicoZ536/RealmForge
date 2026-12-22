/**
 * Spielstände auf dem Gerät: fünf Plätze, je bis zu drei automatische und drei anlassbezogene Sicherungen.
 * Jeder Schreibvorgang legt Kopfdaten, Inhalt und fällige Sicherung in EINER Transaktion ab.
 */
import { SAVE_VERSION } from '../game/data/balance';
import type { AgeIndex, GameState, Settings } from '../game/types';
import { checksum } from './checksum';
import { initDb, isPersistent, withStores, type StoreTx } from './db';
import { StorageError } from './errors';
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

const intact = (p: Payload | undefined): p is Payload => !!p && typeof p.json === 'string' && checksum(p.json) === p.checksum;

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
  /** Beim Verlassen der Seite: sofort schreiben, ohne vorher zu lesen. */
  urgent?: boolean;
}

/**
 * Schreibt einen Abzug. Fehler: 'conflict' (anderer Tab), 'quota' (Speicher voll, auch nach dem
 * Verwerfen automatischer Sicherungen), 'unavailable'.
 */
export async function saveSnapshot(slot: SlotId, snapshot: Snapshot, options: SaveOptions): Promise<SlotMeta> {
  const meta: SlotMeta = { slot, ...snapshot.meta };
  const record: SlotRecord = { meta, writer: options.writer };
  const payload: Payload = { json: snapshot.json, checksum: snapshot.checksum };
  if (options.urgent) {
    await withStores(['slots', 'saves'], 'readwrite', async (tx) => { await Promise.all([tx.put('slots', slot, record), tx.put('saves', slot, payload)]); });
    return meta;
  }
  const write = (withBackup: boolean) => withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
    const current = await tx.get<SlotRecord>('slots', slot);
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
  return withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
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
}

/** Löscht einen Platz samt aller Sicherungen endgültig. */
export const deleteSlot = (slot: SlotId): Promise<void> => withStores(['slots', 'saves', 'backups'], 'readwrite', async (tx) => {
  await tx.remove('slots', slot);
  await tx.remove('saves', slot);
  for (const backup of await backupsOf(tx, slot)) await tx.remove('backups', backup.id);
});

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

export const loadSettings = async (defaults: Settings = DEFAULT_SETTINGS): Promise<Settings> =>
  sanitizeSettings(await withStores(['settings'], 'readonly', (tx) => tx.get('settings', 'app')), defaults);
export const saveSettings = (settings: Settings): Promise<void> =>
  withStores(['settings'], 'readwrite', (tx) => tx.put('settings', 'app', settings));

/** Kleine dauerhafte Merker, z. B. ob ein Hinweis schon weggetippt wurde. */
export const loadFlag = (name: string): Promise<boolean> =>
  withStores(['settings'], 'readonly', async (tx) => (await tx.get('settings', `flag:${name}`)) === true);
export const saveFlag = (name: string, value: boolean): Promise<void> =>
  withStores(['settings'], 'readwrite', (tx) => tx.put('settings', `flag:${name}`, value));

// ───────────────────────────── Dauerhaftigkeit ─────────────────────────────

export { initDb, isPersistent };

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
