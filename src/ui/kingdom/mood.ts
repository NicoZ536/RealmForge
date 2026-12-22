/** Leitet aus dem Spielstand ab, welche Stimmung über dem Dorf liegt. Verändert nie den Zustand. */
import { FESTIVAL } from '../../game/data/balance';
import { EVENT_MAP, EVENTS } from '../../game/data/events';
import { raidForecast } from '../../game/systems/military';
import type { GameState, IllustrationId } from '../../game/types';
import { MOODS, type MoodId, type SceneMood } from '../../gfx/scene/mood';

const MOOD_OF: Partial<Record<IllustrationId, MoodId>> = {
  storm: 'storm', drought: 'drought', harvest: 'harvest', festival: 'festival', feast: 'festival', bandits: 'raid',
};
/** Nachwirkungen von Ereignissen tragen nur einen Namen; hierüber finden sie zu ihrem Bild zurück. */
const MOOD_OF_EFFECT = new Map<string, MoodId>(EVENTS.flatMap((e) => {
  const mood = MOOD_OF[e.illustration];
  return mood ? e.choices.flatMap((c) => [...c.outcomes, ...(c.failOutcomes ?? [])].flatMap((o) => (o.kind === 'effect' ? [[o.name, mood] as const] : []))) : [];
}));

/** So lange (Spielsekunden) bleibt ein Ereignis nach der Entscheidung noch zu sehen. */
const LINGER = 60;

/**
 * Liefert eine Funktion, die zu jedem Stand die Stimmung nennt: offene Ereignisse, laufende Wirkungen, ein Volksfest
 * und drohende Überfälle. Entschiedene Ereignisse klingen nach, statt schlagartig zu enden.
 */
export function createMoodWatch(): (state: GameState) => SceneMood {
  const until = new Map<MoodId, number>();
  let known: GameState | null = null, clock = 0;
  return (state) => {
    // Anderer Spielstand oder zurückgesetzte Zeit: Nachklang verwerfen.
    if (state !== known || state.time < clock) until.clear();
    known = state;
    clock = state.time;
    for (const p of state.events.pending) {
      const event = EVENT_MAP[p.event], mood = event && MOOD_OF[event.illustration];
      if (mood) until.set(mood, state.time + LINGER);
    }
    const mood: SceneMood = {};
    for (const id of MOODS) if ((until.get(id) ?? 0) > state.time) mood[id] = true;
    for (const e of state.effects) {
      const id = MOOD_OF_EFFECT.get(e.name);
      if (id) mood[id] = true;
    }
    if (state.festivalReadyAt - FESTIVAL.cooldown + FESTIVAL.duration > state.time) mood.festival = true;
    if (raidForecast(state).warned) mood.raid = true;
    return mood;
  };
}
