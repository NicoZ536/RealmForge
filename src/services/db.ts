/**
 * Dünne Promise-Hülle um IndexedDB mit Rückfall in den Arbeitsspeicher.
 * Alle Zugriffe laufen über `withStores`: eine Transaktion, ganz oder gar nicht.
 */
import { StorageError } from './errors';

export type StoreName = 'slots' | 'saves' | 'backups' | 'settings';
export type StoreKey = string | number;

/** Zugriff innerhalb einer laufenden Transaktion. Darin nur auf diese Methoden warten, sonst schließt sie sich. */
export interface StoreTx {
  get<T>(store: StoreName, key: StoreKey): Promise<T | undefined>;
  getAll<T>(store: StoreName): Promise<T[]>;
  put(store: StoreName, key: StoreKey, value: unknown): Promise<void>;
  remove(store: StoreName, key: StoreKey): Promise<void>;
  /**
   * Schließt sofort ab, statt auf die Antworten zu warten; danach ist kein Zugriff mehr möglich. So hält eine
   * Seite, die gleich eingefroren wird, keine offene Transaktion fest. Verlässlich ist das beim Neuladen nicht (→ journal.ts).
   */
  commit(): void;
}

const DB_NAME = 'realmforge';
const DB_VERSION = 1;
const STORES: readonly StoreName[] = ['slots', 'saves', 'backups', 'settings'];
/** Safari lässt open() gelegentlich hängen; danach wird einmal neu versucht. */
const OPEN_TIMEOUT = 4000;

let connection: IDBDatabase | null = null;
let opening: Promise<IDBDatabase> | null = null;
let memory: Map<StoreName, Map<StoreKey, unknown>> | null = null;

/** Falsch, wenn nur in den Arbeitsspeicher gesichert wird (privater Modus, gesperrter Speicher). */
export const isPersistent = (): boolean => memory === null;

function openOnce(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      action();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('IndexedDB antwortet nicht'))), OPEN_TIMEOUT);
    request.onupgradeneeded = () => {
      for (const name of STORES) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.addEventListener('error', () => finish(() => reject(request.error ?? new Error('IndexedDB nicht verfügbar'))));
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      // iOS trennt Verbindungen im Hintergrund; der nächste Zugriff öffnet dann neu.
      const forget = () => { if (connection === db) connection = null; };
      db.addEventListener('close', forget);
      db.addEventListener('versionchange', () => { db.close(); forget(); });
      finish(() => resolve(db));
    };
  });
}

async function connect(): Promise<IDBDatabase> {
  if (connection) return connection;
  opening ??= openOnce().catch(() => openOnce()).finally(() => { opening = null; });
  connection = await opening;
  return connection;
}

const settle = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.addEventListener('success', () => resolve(request.result));
  request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB-Fehler')));
});

const begin = (db: IDBDatabase, stores: readonly StoreName[], mode: IDBTransactionMode): IDBTransaction => db.transaction([...stores], mode);

async function runIdb<T>(tx: IDBTransaction, work: (tx: StoreTx) => Promise<T>): Promise<T> {
  const done = new Promise<void>((resolve, reject) => {
    tx.addEventListener('complete', () => resolve());
    tx.addEventListener('abort', () => reject(tx.error ?? new Error('Transaktion abgebrochen')));
  });
  done.catch(() => undefined);
  let result: T;
  try {
    result = await work({
      get: <V>(store: StoreName, key: StoreKey) => settle(tx.objectStore(store).get(key) as IDBRequest<V | undefined>),
      getAll: <V>(store: StoreName) => settle(tx.objectStore(store).getAll() as IDBRequest<V[]>),
      put: (store, key, value) => settle(tx.objectStore(store).put(value, key)).then(() => undefined),
      remove: (store, key) => settle(tx.objectStore(store).delete(key)),
      // Safari vor Version 15 kennt commit() nicht; dort schließt sich die Transaktion von selbst.
      commit: () => tx.commit?.(),
    });
  } catch (error) {
    try { tx.abort(); } catch { /* bereits beendet */ }
    await done.catch(() => undefined);
    throw error;
  }
  await done;
  return result;
}

/** Arbeitsspeicher-Variante mit derselben Alles-oder-nichts-Zusage. */
let memoryQueue: Promise<unknown> = Promise.resolve();
function runMemory<T>(data: Map<StoreName, Map<StoreKey, unknown>>, work: (tx: StoreTx) => Promise<T>): Promise<T> {
  const task = memoryQueue.then(async () => {
    const draft = new Map(STORES.map((name) => [name, new Map(data.get(name))]));
    const at = (store: StoreName) => draft.get(store) ?? new Map<StoreKey, unknown>();
    const result = await work({
      get: async <V>(store: StoreName, key: StoreKey) => at(store).get(key) as V | undefined,
      getAll: async <V>(store: StoreName) => [...at(store).values()] as V[],
      put: async (store, key, value) => { at(store).set(key, structuredClone(value)); },
      remove: async (store, key) => { at(store).delete(key); },
      commit: () => undefined,
    });
    for (const [name, content] of draft) data.set(name, content);
    return result;
  });
  memoryQueue = task.catch(() => undefined);
  return task;
}

const nameOf = (error: unknown): string => (error && typeof error === 'object' && 'name' in error ? String(error.name) : '');
export const isQuotaError = (error: unknown): boolean => nameOf(error) === 'QuotaExceededError' || nameOf(error) === 'NS_ERROR_DOM_QUOTA_REACHED';

/** Fehler einer im Hintergrund gekappten Verbindung (vor allem iOS): Neuöffnen hilft. */
const isLostConnection = (error: unknown): boolean => ['InvalidStateError', 'UnknownError', 'AbortError'].includes(nameOf(error));

function translate(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  if (isQuotaError(error)) {
    return new StorageError('quota', 'Der Speicher deines Geräts ist voll. Schaffe etwas Platz, damit dein Reich gesichert werden kann.', { cause: error });
  }
  return new StorageError('unavailable', 'Der Gerätespeicher ist gerade nicht erreichbar.', { cause: error });
}

/**
 * Führt `work` in einer Transaktion aus. Ist die Verbindung bereits offen, beginnt die Transaktion
 * noch im selben Aufruf – wichtig für das Speichern beim Verlassen der Seite. `work` kann nach einem
 * Verbindungsabbruch ein zweites Mal laufen und darf daher außerhalb der Transaktion nichts verändern.
 */
export async function withStores<T>(stores: readonly StoreName[], mode: IDBTransactionMode, work: (tx: StoreTx) => Promise<T>): Promise<T> {
  if (memory) return runMemory(memory, work);
  if (connection) {
    try {
      return await runIdb(begin(connection, stores, mode), work);
    } catch (error) {
      if (!isLostConnection(error)) throw translate(error);
      connection = null;
    }
  }
  try {
    return await runIdb(begin(await connect(), stores, mode), work);
  } catch (error) {
    if (isLostConnection(error)) connection = null;
    throw translate(error);
  }
}

/** Hier gibt es grundsätzlich keinen Gerätespeicher (privater Modus, gesperrte Websitedaten); alles andere kann vorübergehen. */
const isForbidden = (error: unknown): boolean => ['SecurityError', 'InvalidStateError', 'NotSupportedError'].includes(nameOf(error));

/**
 * Öffnet die Datenbank. Rückgabe: dauerhaft? Ohne nutzbares IndexedDB wird im Arbeitsspeicher gespielt.
 * Wirft 'unavailable', wenn der Speicher nur gerade nicht antwortet: Darin können Reiche liegen, die der
 * Spieler sonst für gelöscht hielte. Dann erneut versuchen oder bewusst `keepInMemory()` wählen.
 */
export async function initDb(): Promise<boolean> {
  if (memory) return false;
  if (globalThis.indexedDB) {
    try {
      await connect();
      return true;
    } catch (error) {
      if (!isForbidden(error)) throw translate(error);
      console.warn('[Speicher] IndexedDB gesperrt', error);
    }
  }
  console.warn('[Speicher] sichere nur im Arbeitsspeicher');
  keepInMemory();
  return false;
}

/** Sichert ab jetzt nur noch im Arbeitsspeicher. */
export function keepInMemory(): void {
  memory ??= new Map();
}

/** Trennt die Verbindung und vergisst den Arbeitsspeicher (Tests, Neustart). */
export function closeDb(): void {
  connection?.close();
  connection = null;
  opening = null;
  memory = null;
}
