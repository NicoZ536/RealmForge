import { audio, type SfxName } from '../audio';
import { BUILDING_MAP } from '../game/data/buildings';
import { MAP } from '../game/data/balance';
import { buildBlocker, checkPlacement, findBuilding, findSpot, moveBuilding, placeBuilding } from '../game/systems/buildings';
import type { ActionResult, BuildingTypeId, GameState, Rotation } from '../game/types';
import { game } from './game';
import { recover, saveSoon, session } from './session';
import { startPlacement, toast, ui } from './ui';

export interface ActOptions {
  /** Kurz danach sichern. Standard: wahr. Für schnelle Wiederholungen (Sammeln) abschalten. */
  save?: boolean;
  /** Keine Meldung und kein Ton bei Fehlschlag; das Ergebnis wertet der Aufrufer selbst aus. */
  silent?: boolean;
  /** Ton bei Erfolg, sofern die Aktion nicht schon ein Signal mit Ton sendet. */
  sound?: SfxName;
}

/**
 * Einziger Weg der Oberfläche, das Spiel zu verändern: führt die Aktion aus, veröffentlicht, sichert
 * und meldet Fehlschläge. Wirft nie.
 */
export function act<T>(action: (state: GameState) => ActionResult<T>, options: ActOptions = {}): ActionResult<T> {
  const reject = (error: string): ActionResult<T> => {
    if (!options.silent) toast(error, { tone: 'bad', icon: 'ui:warning', sound: 'error', duration: 2600, urgent: true });
    return { ok: false, error };
  };
  const state = game.peek();
  const { phase, catchUp } = session.getState();
  if (!state || phase !== 'playing') return reject('Es läuft gerade kein Spiel');
  if (catchUp) return reject('Einen Moment noch: Dein Reich berichtet, was geschehen ist');
  let result: ActionResult<T>;
  try {
    result = action(state);
  } catch (error) {
    recover(error);
    game.publish();
    return { ok: false, error: 'Etwas ist schiefgelaufen' };
  }
  if (!result.ok) return reject(result.error);
  if (options.sound) audio.play(options.sound);
  if (options.save !== false) saveSoon();
  game.publish();
  return result;
}

// ───────────────────────────── Bauplatzwahl ─────────────────────────────

/** Beginnt den Bau mit dem nächsten freien Platz um `near` (Standard: Dorfmitte). Zeigt sonst, was fehlt. */
export function beginBuild(type: BuildingTypeId, near: { x: number; y: number } = { x: MAP.center, y: MAP.center }): boolean {
  const state = game.getState();
  const blocker = buildBlocker(state, type);
  const spot = blocker ? null : findSpot(state, type, Math.round(near.x), Math.round(near.y));
  if (!spot) {
    toast(blocker ?? 'Dafür ist nirgends mehr Platz', { tone: 'bad', icon: 'ui:warning', sound: 'error', urgent: true });
    return false;
  }
  startPlacement({ mode: 'new', type, ...spot, rot: 0 });
  return true;
}

export function beginMove(uid: number): boolean {
  const building = findBuilding(game.getState(), uid);
  if (!building || building.region) return false;
  startPlacement({ mode: 'move', uid, type: building.type, x: building.x, y: building.y, rot: building.rot });
  return true;
}

/** Gültigkeit der aktuellen Vorschau (Kacheln für die Einfärbung), null ohne Bauplatzwahl. */
export function placementCheck(): ReturnType<typeof checkPlacement> | null {
  const { placement: p } = ui.get();
  return p && checkPlacement(game.getState(), p.type, p.x, p.y, p.rot, p.mode === 'move' ? p.uid : -1);
}

/**
 * Baut bzw. versetzt an der gewählten Stelle. Straßen und Zierwerk bleiben für das nächste Stück in der
 * Hand, solange sie bezahlbar sind; `direction` setzt die Reihe fort.
 */
export function confirmPlacement(direction: { x: number; y: number } = { x: 1, y: 0 }): ActionResult<number> {
  const { placement: p } = ui.get();
  if (!p) return { ok: false, error: 'Es ist kein Bauplatz gewählt' };
  if (p.mode === 'move') {
    const moved = act((s) => moveBuilding(s, p.uid, p.x, p.y, p.rot), { sound: 'place' });
    if (!moved.ok) return moved;
    ui.set({ placement: null });
    return { ok: true, value: p.uid };
  }
  const built = act((s) => placeBuilding(s, p.type, p.x, p.y, p.rot as Rotation));
  if (!built.ok) return built;
  const state = game.getState();
  const next = BUILDING_MAP[p.type].category === 'decor' && !buildBlocker(state, p.type)
    ? findSpot(state, p.type, p.x + direction.x, p.y + direction.y, p.rot) : null;
  ui.set({ placement: next ? { ...p, ...next } : null });
  return built;
}
