import { audio } from '../audio';
import type { Settings } from '../game/types';
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings } from '../services/storage';
import { setNumberFormat } from '../utils/format';
import { createStore, useStore } from './observable';

export const settings = createStore<Settings>(DEFAULT_SETTINGS);
settings.subscribe(() => setNumberFormat(settings.get().numberFormat));

export function useSettings(): Settings;
export function useSettings<S>(selector: (settings: Settings) => S): S;
export function useSettings<S>(selector?: (settings: Settings) => S): S | Settings {
  return useStore(settings, (s) => (selector ? selector(s) : s));
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Übernimmt Änderungen sofort (auch hörbar) und sichert sie kurz darauf. */
export function updateSettings(patch: Partial<Settings>): void {
  settings.set(sanitizeSettings({ ...settings.get(), ...patch }));
  audio.applySettings(settings.get());
  if (timer) clearTimeout(timer);
  // Regler liefern viele Zwischenwerte; gesichert wird erst der letzte.
  timer = setTimeout(flushSettings, 300);
}

/** Sichert eine noch ausstehende Änderung sofort, z. B. beim Verlassen der Seite. */
export function flushSettings(): void {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  saveSettings(settings.get()).catch((error) => console.warn('[Einstellungen] nicht gesichert', error));
}

/** Lädt gesicherte Einstellungen; beim ersten Start gilt die Systemvorgabe für reduzierte Bewegung. */
export async function initSettings(): Promise<void> {
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  try {
    settings.set(await loadSettings({ ...DEFAULT_SETTINGS, reducedMotion }));
  } catch (error) {
    console.warn('[Einstellungen] nicht lesbar, Vorgaben gelten', error);
  }
  audio.applySettings(settings.get());
}
