/** Nimmt Bildaufträge der Karte an: bevorzugt im Web Worker, sonst einzeln nacheinander im Hauptthread. */
import { runPaint, type PaintJob, type Painted } from './paint-jobs';
import type { PaintReply, PaintRequest } from './paint-worker';

interface Open { job: PaintJob; done: (result: Painted) => void }
const open = new Map<number, Open>();
let nextId = 1;
/** undefined = noch nicht versucht, null = nicht verfügbar. */
let worker: Worker | null | undefined;

/** Ersatzweg: je Auftrag eine eigene Aufgabe, damit zwischen zwei Bildern Eingaben durchkommen. */
function paintHere(id: number): void {
  setTimeout(() => {
    const entry = open.get(id);
    if (!entry) return;
    open.delete(id);
    entry.done(runPaint(entry.job));
  }, 0);
}

function dropWorker(): void {
  worker?.terminate();
  worker = null;
  for (const id of open.keys()) paintHere(id);
}

function startWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const made = new Worker(new URL('./paint-worker.ts', import.meta.url), { type: 'module' });
    made.addEventListener('message', ({ data: { id, result } }: MessageEvent<PaintReply>) => {
      if (!result) return paintHere(id);
      const entry = open.get(id);
      open.delete(id);
      entry?.done(result);
    });
    made.addEventListener('error', dropWorker);
    return made;
  } catch {
    return null;
  }
}

export function paint(job: PaintJob): Promise<Painted> {
  if (worker === undefined) worker = startWorker();
  const id = nextId++;
  return new Promise((done) => {
    open.set(id, { job, done });
    const request: PaintRequest = { id, job };
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker, kein Fenster
    if (worker) worker.postMessage(request);
    else paintHere(id);
  });
}
