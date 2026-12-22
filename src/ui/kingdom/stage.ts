/** Zugriff auf die laufende Dorfansicht für Partikel und Zahlenflug aus Leisten und Blättern heraus. */
import type { KingdomScene, ScreenPoint } from '../../gfx/scene/KingdomScene';
import { gather } from '../../game/systems/gathering';
import { AGES } from '../../game/data/ages';
import { GATHER_MAP } from '../../game/data/gathering';
import type { ActionResult, GatherId } from '../../game/types';
import { act, audio, game, settings } from '../../store';
import { short } from '../../utils/format';

export const stage: {
  scene: KingdomScene | null;
  /** Zuletzt angetippter freier Boden; für kurze Zeit beginnt dort der nächste Bau. */
  ground: { x: number; y: number; at: number } | null;
} = { scene: null, ground: null };

const GROUND_MS = 45_000;
export const buildNear = (): { x: number; y: number } | undefined => {
  const { ground } = stage;
  return ground && performance.now() - ground.at < GROUND_MS ? { x: ground.x, y: ground.y } : undefined;
};

let lastRefusal = -Infinity;

/** Ein Handgriff: bucht sofort und zeigt Ertrag, Splitter und Glückstreffer an `at` (Koordinaten der Zeichenfläche). */
export function gatherAt(id: GatherId, at: ScreenPoint, splinters: boolean): ActionResult<{ amount: number; crit: boolean }> {
  const result = act((s) => gather(s, id), { save: false, silent: true });
  const { scene } = stage;
  if (result.ok) {
    const { amount, crit } = result.value;
    scene?.spawnFloat(`+${short(amount)}`, at, crit ? 'crit' : 'gain');
    if (splinters) scene?.burst(id, at);
    if (crit) scene?.burst('cheer', { x: at.x, y: at.y - 24 });
    return result;
  }
  // Bei Dauerfeuer auf ein volles Lager genügt ein Hinweis je Sekunde.
  const now = performance.now();
  if (now - lastRefusal > 900) {
    lastRefusal = now;
    const state = game.peek();
    const def = GATHER_MAP[id];
    scene?.spawnFloat(state && state.age < def.age ? `Ab „${AGES[def.age]!.name}“` : result.error, at, 'error');
    audio.play('error');
  }
  return result;
}

const calm = (): boolean => settings.get().reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/** Kurzer Ausschlag eines Bedienelements, ohne auf das nächste Zeichnen zu warten. */
export function kick(el: Element | null | undefined, strong = false): void {
  if (!el || calm() || typeof el.animate !== 'function') return;
  el.animate(
    strong
      ? [{ transform: 'scale(1)' }, { transform: 'scale(1.4) rotate(-14deg)' }, { transform: 'scale(1)' }]
      : [{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(4px) rotate(-16deg)' }, { transform: 'translateY(0) rotate(0)' }],
    { duration: strong ? 260 : 130, easing: 'ease-out' },
  );
}
