import { useSyncExternalStore } from 'react';

/** Kleinster gemeinsamer Nenner für Laufzeitzustände: unveränderliche Objekte, flache Aktualisierung. */
export interface Store<T extends object> {
  get(): T;
  set(patch: Partial<T> | ((state: T) => Partial<T>)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      const changed = (Object.keys(next) as (keyof T)[]).some((key) => !Object.is(next[key], state[key]));
      if (!changed) return;
      state = { ...state, ...next };
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** Der Selektor muss einen Wert oder einen bestehenden Verweis liefern, nie ein neu erzeugtes Objekt. */
export const useStore = <T extends object, S>(store: Store<T>, selector: (state: T) => S): S =>
  useSyncExternalStore(store.subscribe, () => selector(store.get()), () => selector(store.get()));
