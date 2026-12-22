/** Rastert Sprites abseits des Hauptthreads, damit Schieben und Zoomen immer flüssig bleiben. */
import { runJob, type SpriteData, type SpriteJob } from './sprite-jobs';

export interface WorkerRequest { key: string; job: SpriteJob }
export interface WorkerReply { key: string; data: SpriteData | null }

const port = self as unknown as { postMessage(message: WorkerReply, transfer: Transferable[]): void };

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { key, job } = event.data;
  try {
    const data = runJob(job);
    const buffers = [data.color.buffer, data.mask.buffer];
    if (data.shadow) buffers.push(data.shadow.buffer);
    if (data.glow) buffers.push(data.glow.buffer);
    port.postMessage({ key, data }, buffers);
  } catch {
    port.postMessage({ key, data: null }, []);
  }
});
