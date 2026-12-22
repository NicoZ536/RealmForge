/**
 * Sorgt dafür, dass nur ein Tab spielt: Web Locks, ersatzweise Zurufe per BroadcastChannel.
 * Letzte Verteidigungslinie ist die Schreiberkennung im Speicher (Fehler 'conflict').
 */
const NAME = 'realmforge-spiel';
const ANSWER_TIME = 350;

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

type Message = { type: 'frage' | 'belegt' | 'abgeben'; from: string };

export interface TabLock {
  /** Versucht, das Spielrecht zu bekommen; `force` nimmt es dem anderen Tab ab, nachdem er gesichert hat. */
  acquire(force?: boolean): Promise<boolean>;
  release(): void;
}

export function createTabLock(id: string, /** Ein anderer Tab übernimmt: sofort sichern und anhalten. */ onLost: () => void): TabLock {
  let held = false;
  let letGo: (() => void) | null = null;
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
  // Node hielte den Prozess sonst offen.
  (channel as unknown as { unref?: () => void } | null)?.unref?.();
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel kennt kein Ziel
  const send = (type: Message['type']) => channel?.postMessage({ type, from: id } satisfies Message);
  let occupied: (() => void) | null = null;

  const release = () => {
    held = false;
    letGo?.();
    letGo = null;
  };
  const lose = () => {
    if (!held) return;
    onLost();
    release();
  };
  channel?.addEventListener('message', (event: MessageEvent<Message>) => {
    const { type, from } = event.data;
    if (from === id) return;
    if (type === 'frage' && held) send('belegt');
    if (type === 'belegt') occupied?.();
    if (type === 'abgeben') lose();
  });
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  const viaLocks = (manager: LockManager, steal: boolean): Promise<boolean> => new Promise((resolve) => {
    manager.request(NAME, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(false);
        return undefined;
      }
      held = true;
      resolve(true);
      return new Promise<void>((done) => { letGo = done; });
    }).catch((error: unknown) => {
      // AbortError: ein anderer Tab hat die Sperre an sich genommen. Sonst sind Sperren hier nicht nutzbar.
      if (error instanceof DOMException && error.name === 'AbortError') {
        letGo = null;
        lose();
      } else {
        held = true;
      }
      resolve(held);
    });
  });
  const viaChannel = async (): Promise<boolean> => {
    if (channel) {
      let taken = false;
      occupied = () => { taken = true; };
      send('frage');
      await wait(ANSWER_TIME);
      occupied = null;
      if (taken) return false;
    }
    held = true;
    return true;
  };

  return {
    release,
    async acquire(force = false) {
      if (held) return true;
      if (force) {
        send('abgeben');
        await wait(ANSWER_TIME);
      }
      if (!locks) return force ? (held = true) : viaChannel();
      return (await viaLocks(locks, false)) || (force && viaLocks(locks, true));
    },
  };
}
