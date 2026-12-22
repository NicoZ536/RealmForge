/** Merkt sich den Verlauf der Zufriedenheit seit dem Laden (nur zur Anzeige, wird nicht gespeichert). */
import { game } from '../../store';

export interface MoodSample { time: number; value: number }
/** Abstand der Messpunkte und Länge des Rückblicks in Spielsekunden. */
const STEP = 5, WINDOW = 600;

export function createMoodLog() {
  let owner: object | null = null;
  let samples: MoodSample[] = [];
  return {
    record(state: { time: number; population: { happiness: number } } | null): void {
      if (!state) return;
      const last = samples[samples.length - 1];
      // Anderes Spiel, neue Dynastie oder ein Sprung über lange Abwesenheit: Der alte Verlauf passt nicht mehr.
      if (owner !== state || (last && (state.time < last.time || state.time - last.time > WINDOW))) samples = [];
      owner = state;
      if (samples.length > 0 && state.time - samples[samples.length - 1]!.time < STEP) return;
      samples.push({ time: state.time, value: state.population.happiness });
      while (samples[0] && samples[0].time < state.time - WINDOW) samples.shift();
    },
    read: (): readonly MoodSample[] => samples,
  };
}

export const moodLog = createMoodLog();
game.subscribe(() => moodLog.record(game.peek()));
