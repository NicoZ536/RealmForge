/** Ein Schreibvorgang nach dem anderen; während eines laufenden zählt nur der jeweils neueste Abzug. */
import { saveSnapshot, type SaveOptions, type SlotId, type SlotMeta, type Snapshot } from '../services/storage';
import { toStorageError, type StorageError } from '../services/errors';

interface Job { slot: SlotId; snapshot: Snapshot; options: SaveOptions; done: ((ok: boolean) => void)[] }

export interface SaverEvents {
  started(): void;
  saved(meta: SlotMeta): void;
  failed(error: StorageError): void;
  /** Der Platz ist verschwunden. Wahr = das Reich gehört noch hierher und legt ihn neu an. */
  mayReclaim(slot: SlotId): boolean;
}

export function createSaver(events: SaverEvents) {
  let waiting: Job | null = null;
  let running: Promise<void> | null = null;

  async function write(job: Job): Promise<boolean> {
    events.started();
    try {
      events.saved(await saveSnapshot(job.slot, job.snapshot, job.options));
      return true;
    } catch (error) {
      const known = toStorageError(error);
      if (known.code === 'missing' && !job.options.claim && events.mayReclaim(job.slot)) return write({ ...job, options: { ...job.options, claim: true } });
      events.failed(known);
      return false;
    }
  }

  async function drain(): Promise<void> {
    while (waiting) {
      const job = waiting;
      waiting = null;
      const ok = await write(job);
      for (const done of job.done) done(ok);
    }
    running = null;
  }

  return {
    /** Reiht einen bereits gezogenen Abzug ein. Rückgabe: wurde er (oder ein neuerer) geschrieben? */
    save(slot: SlotId, snapshot: Snapshot, options: SaveOptions): Promise<boolean> {
      if (options.urgent) {
        // Nicht anstellen: Die Seite kann jeden Augenblick eingefroren werden.
        if (waiting?.slot === slot) waiting.snapshot = snapshot;
        return write({ slot, snapshot, options, done: [] });
      }
      return new Promise((resolve) => {
        const merged = waiting?.slot === slot ? waiting : null;
        waiting = { slot, snapshot, options: { ...merged?.options, ...options }, done: [...(merged?.done ?? []), resolve] };
        running ??= drain();
      });
    },
    /** Wartet, bis nichts mehr aussteht. */
    idle: async (): Promise<void> => { if (running) await running; },
  };
}
