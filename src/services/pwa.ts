/** Installierbare App: Service Worker, Aktualisierung, Startbildschirm-Hinweis, Hochformat. */
import { registerSW } from 'virtual:pwa-register';

export interface PwaState {
  /** Neue Version liegt bereit; `applyUpdate()` startet sie. */
  updateReady: boolean;
  /** Alle Dateien liegen auf dem Gerät. */
  offlineReady: boolean;
}

let state: PwaState = { updateReady: false, offlineReady: false };
const listeners = new Set<() => void>();
let activate: ((reload?: boolean) => Promise<void>) | null = null;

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

/** Einmal beim Start aufrufen. Prüft stündlich sowie bei jeder Rückkehr zur App auf eine neue Version. */
export function registerPwa(): void {
  if (activate || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  let lastCheck = Date.now();
  activate = registerSW({
    immediate: true,
    onNeedRefresh: () => set({ updateReady: true }),
    onOfflineReady: () => set({ offlineReady: true }),
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      const check = () => {
        if (Date.now() - lastCheck < UPDATE_INTERVAL || !navigator.onLine) return;
        lastCheck = Date.now();
        registration.update().catch(() => undefined);
      };
      setInterval(check, UPDATE_INTERVAL);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    },
    onRegisterError: (error) => console.warn('[PWA] Service Worker nicht registriert', error),
  });
}

/** Sichert zuerst den Spielstand und lädt danach die neue Version. Scheitert das Sichern, bleibt alles, wie es ist. */
export async function applyUpdate(saveFirst: () => Promise<boolean>): Promise<boolean> {
  if (!state.updateReady || !activate) return false;
  if (!(await saveFirst())) return false;
  set({ updateReady: false });
  await activate(true);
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

/** Hochformat festhalten, wo der Browser es zulässt (iOS nicht; dort greift der Drehhinweis der Oberfläche). */
export async function tryLockPortrait(): Promise<boolean> {
  try {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: 'portrait') => Promise<void> };
    if (!orientation?.lock) return false;
    await orientation.lock('portrait');
    return true;
  } catch {
    return false;
  }
}
