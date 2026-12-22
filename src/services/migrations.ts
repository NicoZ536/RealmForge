import { SAVE_VERSION } from '../game/data/balance';
import { StorageError } from './errors';

export type RawState = Record<string, unknown>;
/** Hebt einen Rohzustand genau eine Version an; `version` setzt das Rahmenwerk selbst. */
export type Migration = (raw: RawState) => RawState;

/**
 * Schlüssel = Ausgangsversion. Bei jeder Änderung an SAVE_VERSION kommt hier ein Schritt hinzu.
 * Reine Ergänzungen (neue Ressourcen, Regionen, Felder) brauchen keine Migration: validateState füllt sie auf.
 */
export const MIGRATIONS: Record<number, Migration> = {};

export function migrate(raw: RawState, target = SAVE_VERSION, steps = MIGRATIONS): { raw: RawState; from: number } {
  const from = typeof raw.version === 'number' && Number.isInteger(raw.version) ? raw.version : NaN;
  if (Number.isNaN(from)) throw new StorageError('corrupt', 'Dem Spielstand fehlt die Versionsangabe.');
  if (from > target) throw new StorageError('tooNew', 'Dieser Spielstand stammt aus einer neueren Version von Realmforge. Aktualisiere das Spiel und versuche es erneut.');
  let current = raw;
  for (let version = from; version < target; version++) {
    const step = steps[version];
    if (!step) throw new StorageError('corrupt', `Spielstände der Version ${from} lassen sich nicht mehr übernehmen.`);
    try {
      current = { ...step(current), version: version + 1 };
    } catch (error) {
      if (error instanceof StorageError) throw error;
      throw new StorageError('corrupt', 'Der alte Spielstand konnte nicht umgewandelt werden.', { cause: error });
    }
  }
  return { raw: current, from };
}
