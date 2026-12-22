/** Malt Weltkarte und Landschaftsbilder abseits des Hauptthreads, damit die Navigation währenddessen reagiert. */
import { runPaint, type PaintJob, type Painted } from './paint-jobs';

export interface PaintRequest { id: number; job: PaintJob }
export interface PaintReply { id: number; result: Painted | null }

const port = self as unknown as { postMessage(message: PaintReply, transfer: Transferable[]): void };

self.addEventListener('message', (event: MessageEvent<PaintRequest>) => {
  const { id, job } = event.data;
  try {
    const result = runPaint(job);
    port.postMessage({ id, result }, result.owner ? [result.rgba.buffer, result.owner.buffer] : [result.rgba.buffer]);
  } catch {
    port.postMessage({ id, result: null }, []);
  }
});
