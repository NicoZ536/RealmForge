/** Aktualisierung der App: bereitliegende Version melden und auf Wunsch starten. */
import { useSyncExternalStore } from 'react';
import { applyUpdate, pwa, registerPwa as register, type PwaState } from '../services/pwa';
import { session } from './session';
import { toast } from './ui';

export const usePwa = (): PwaState => useSyncExternalStore(pwa.subscribe, pwa.getState, pwa.getState);

/** Das Hauptmenü zeigt eine neue Version selbst an; wer gerade spielt, erfährt es einmal per Meldung. */
let announced = false;
function announce(): void {
  const { phase } = session.getState();
  if (announced || !pwa.getState().updateReady || (phase !== 'menu' && phase !== 'playing')) return;
  announced = true;
  if (phase === 'playing') toast('Eine neue Version liegt bereit', { icon: 'ui:sparkle', goto: 'settings', duration: 8000 });
}

/** Einmal beim Start: Service Worker anmelden und neue Versionen verfolgen. */
export function registerPwa(): void {
  pwa.subscribe(announce);
  session.subscribe(announce);
  register();
}

/** Sichert und startet die neue Version. Falsch, wenn das Sichern misslang oder nichts bereitliegt. */
export const updateApp = (): Promise<boolean> =>
  applyUpdate(async () => (session.getState().phase === 'playing' ? session.saveNow() : true));
