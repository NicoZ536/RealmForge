/** Erzeugt Node-seitig fortgeschrittene Reiche als Exporttext; die Suite läuft gegen den Build und kennt /src nicht. */
import type { AgeIndex, GameState } from '../../../src/game/types';
import { createGame } from '../../../src/game/engine/state';
import { encodeSave } from '../../../src/services/transfer';
import { makeDemo } from '../../support/demo';

export interface RealmOptions {
  age: AgeIndex;
  name?: string;
  /** So viele Sekunden liegt der letzte Spielmoment zurück. */
  awaySeconds?: number;
  /** Letzte Änderungen am fertigen Zustand. */
  prepare?: (state: GameState) => void;
}

const QUIET = 1_000_000;

/** Exporttext eines Reichs. Zufallsereignisse und Überfälle ruhen, damit Tests nur sehen, was sie selbst auslösen. */
export async function realmText({ age, name = 'Eichenfurt', awaySeconds = 0, prepare }: RealmOptions): Promise<string> {
  const state = createGame({ kingdomName: name, rulerName: 'Mira', seed: 4711, now: Date.now() });
  state.events.nextIn = QUIET;
  state.military.nextRaidIn = QUIET;
  if (age > 0) makeDemo(state, age);
  prepare?.(state);
  state.lastSeen = Date.now() - awaySeconds * 1000;
  return encodeSave(JSON.stringify(state));
}
