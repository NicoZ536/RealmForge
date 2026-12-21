import type { GameSignal } from '../types';

type Sink = (signal: GameSignal) => void;
let sink: Sink | null = null;

/** Verbindet die Simulation mit der Präsentation. Offline-Berechnungen sammeln Signale hierüber ein. */
export function setSignalSink(next: Sink | null): Sink | null {
  const previous = sink;
  sink = next;
  return previous;
}

export function emit(signal: GameSignal): void {
  sink?.(signal);
}
