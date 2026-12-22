/** Weltwunder, die ihren Bauplatz einem neuen Werk überlassen haben: feste, nicht bebaubare Kulisse am oberen Rand des Reichs. */
import { WONDER_IDS } from '../../game/data/wonders';
import { wondersBeyond } from '../../game/systems/wonders';
import type { GameState, WonderId } from '../../game/types';
import { gridIndex } from './grid';

export interface Monument { id: WonderId; stage: number; /** Kennung der Darstellung; negativ, damit sie nie auf ein Gebäude trifft. */ uid: number; x: number; y: number }

/** Kantenlänge der Grundfläche in Kacheln, wie der Bauplatz. */
export const MONUMENT_SIZE = 4;
/**
 * Je Wunder ein eigener Platz, der auch im letzten Zeitalter außerhalb des bebaubaren Gebiets liegt und hinter den
 * Gebäuden steht, statt welche zu verdecken: rechts oben, links oben, Mitte.
 */
export const MONUMENT_PLACES: readonly (readonly [number, number])[] = [[13, -4], [-4, 13], [1, 1]];

export const monumentsOf = (state: GameState): Monument[] => wondersBeyond(state).map((id) => {
  const i = WONDER_IDS.indexOf(id);
  const [x, y] = MONUMENT_PLACES[i] ?? MONUMENT_PLACES[0]!;
  return { id, stage: state.wonders[id].stage, uid: -10 - i, x, y };
});

export const monumentTiles = (list: readonly Monument[]): number[] =>
  list.flatMap(({ x, y }) => Array.from({ length: MONUMENT_SIZE ** 2 }, (_, i) => gridIndex(x + (i % MONUMENT_SIZE), y + Math.floor(i / MONUMENT_SIZE))));
