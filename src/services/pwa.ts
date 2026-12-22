/**
 * Installierbare App: Service Worker, Aktualisierung, Startbildschirm-Hinweis. Das Hochformat hält das Manifest fest;
 * iOS beachtet es nicht, dort greift der Drehhinweis der Oberfläche.
 */
import { registerSW } from 'virtual:pwa-register';

export interface PwaState {
  /** Neue Version liegt bereit; `applyUpdate()` startet sie. */
  updateReady: boolean;
  /** Alle Dateien liegen auf dem Gerät. */
  offlineReady: boolean;
}

let state: PwaState = { updateReady: false, offlineReady: false };
const listeners = new Set<() => void>();
let activate: (() => Promise<void>) | null = null;
let registration: ServiceWorkerRegistration | undefined;
let reloading = false;

function set(patch: Partial<PwaState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const pwa = {
  getState: (): PwaState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

const UPDATE_INTERVAL = 60 * 60_000;
/** Meldet sich der neue Service Worker so lange nicht (ms), wird trotzdem neu geladen. */
const ACTIVATE_TIMEOUT = 3000;

function reload(): void {
  if (reloading) return;
  reloading = true;
  location.reload();
}

/** Einmal beim Start aufrufen. Prüft stündlich sowie bei jeder Rückkehr zur App auf eine neue Version. */
export function registerPwa(): void {
  if (activate || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  let lastCheck = Date.now();
  activate = registerSW({
    immediate: true,
    onNeedRefresh: () => set({ updateReady: true }),
    onNeedReload: reload,
    onRegisteredSW: (_url, registered) => {
      if (!registered) return;
      registration = registered;
      const check = () => {
        if (Date.now() - lastCheck < UPDATE_INTERVAL || !navigator.onLine) return;
        lastCheck = Date.now();
        registered.update().catch(() => undefined);
      };
      setInterval(check, UPDATE_INTERVAL);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    },
    onRegisterError: (error) => console.warn('[PWA] Service Worker nicht registriert', error),
  });
  // Aktiv wird ein Service Worker erst, wenn alle Dateien auf dem Gerät liegen – in dieser oder einer früheren Sitzung.
  navigator.serviceWorker.ready.then(() => set({ offlineReady: true }), () => undefined);
}

/** Sichert zuerst den Spielstand und lädt danach die neue Version. Scheitert das Sichern, bleibt alles, wie es ist. */
export async function applyUpdate(saveFirst: () => Promise<boolean>): Promise<boolean> {
  if (!state.updateReady || !activate) return false;
  if (!(await saveFirst())) return false;
  // In der allerersten Sitzung steuert noch kein Service Worker die Seite. Dann bleibt der Wechsel des Steuernden aus,
  // auf den registerSW wartet; deshalb zählt hier auch, dass der neue aktiv ist.
  const { waiting } = registration ?? {};
  waiting?.addEventListener('statechange', () => { if (waiting.state === 'activated') reload(); });
  await activate();
  await new Promise((resolve) => { setTimeout(resolve, ACTIVATE_TIMEOUT); });
  reload();
  return true;
}

/** Läuft das Spiel als App vom Startbildschirm? */
export const isStandalone = (): boolean =>
  typeof window !== 'undefined'
  && ((navigator as Navigator & { standalone?: boolean }).standalone === true
    || ['standalone', 'fullscreen'].some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches));

export const isIos = (): boolean =>
  typeof navigator !== 'undefined'
  && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** Lohnt der Hinweis „Teilen → Zum Home-Bildschirm“? iOS bietet dafür keine automatische Abfrage. */
export const shouldSuggestInstall = (): boolean => isIos() && !isStandalone();
