import type { ActiveEffect, GameState } from '../../game/types';
import { duration } from '../../utils/format';
import { EffectList } from '../effects';
import { Icon } from '../kit';
import css from './building.module.css';
import { isBoon } from './running';

/** Zeitlich begrenzte Wirkungen mit Namen, Folgen und Restzeit; Gutes und Schlechtes unterscheiden sich in der Farbe. */
export function RunningEffects({ state, effects }: { state: GameState; effects: readonly ActiveEffect[] }) {
  if (effects.length === 0) return null;
  return (
    <ul className={css.running} aria-label="Laufende Wirkungen">
      {effects.map((e) => (
        <li key={e.id} data-tone={isBoon(e) ? 'good' : 'bad'}>
          <b>{e.name}</b>
          <span className={css.left}><Icon name="ui:time" size={20} title="noch" />{duration(e.until - state.time)}</span>
          <EffectList effects={e.effects} />
        </li>
      ))}
    </ul>
  );
}
