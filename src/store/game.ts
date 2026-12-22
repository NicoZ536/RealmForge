import { useSyncExternalStore } from 'react';
import { touch } from '../game/engine/derived';
import type { GameState } from '../game/types';

/**
 * Hält den einen GameState. Er wird in-place verändert; Änderungen werden über `publish()` sichtbar,
 * das die Versionsnummer erhöht und alle Abonnenten benachrichtigt.
 */
let state: GameState | null = null;
/** Zuletzt gezeigter Zustand: Ansichten, die beim Verlassen des Spiels noch einmal zeichnen, brechen so nicht ab. */
let shown: GameState | null = null;
let version = 0;
const listeners = new Set<() => void>();

export const game = {
  /** Aktueller Zustand; wirft außerhalb eines laufenden Spiels. */
  getState(): GameState {
    if (!state) throw new Error('Es läuft kein Spiel');
    return state;
  },
  /** Aktueller Zustand oder null. */
  peek: (): GameState | null => state,
  get version(): number { return version; },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  /** Meldet Änderungen am Zustand. Aufgerufen von Schleife und act(); selten von Hand nötig. */
  publish(): void {
    version++;
    for (const listener of listeners) listener();
  },
};

/** Nur für die Laufzeit: Zustand einsetzen oder entfernen. */
export function setGame(next: GameState | null): void {
  state = next;
  if (next) shown = next;
  game.publish();
}

/** Ersetzt den Inhalt, behält aber das Objekt, damit bestehende Verweise gültig bleiben. */
export function replaceContent(target: GameState, source: GameState): void {
  for (const key of Object.keys(target)) if (!(key in source)) delete (target as unknown as Record<string, unknown>)[key];
  Object.assign(target, source);
  touch(target);
}

function visible(): GameState {
  if (!shown) throw new Error('Es läuft kein Spiel');
  return shown;
}

/**
 * Zustand mit Neuzeichnen bei jeder Veröffentlichung (mindestens einmal pro Sekunde).
 * Da immer dasselbe Objekt geliefert wird, dürfen Kinder mit `memo` es nicht als einzige Prop bekommen.
 */
export function useGame(): GameState {
  useSyncExternalStore(game.subscribe, () => version, () => version);
  return visible();
}

/** Zeichnet nur neu, wenn sich der gewählte Wert ändert. Der Selektor MUSS einen Grundwert (Zahl, Text, Wahrheitswert, null) liefern. */
export function useGameValue<T extends string | number | boolean | null | undefined>(selector: (state: GameState) => T): T {
  const read = () => selector(visible());
  return useSyncExternalStore(game.subscribe, read, read);
}
