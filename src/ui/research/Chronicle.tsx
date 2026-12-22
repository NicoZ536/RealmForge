import { AGES } from '../../game/data/ages';
import { HERITAGE_MAP } from '../../game/data/prestige';
import type { GameState } from '../../game/types';
import { duration, long } from '../../utils/format';
import { Icon } from '../kit';
import { AGE_ICON } from './icons';
import css from './sheets.module.css';

/** Ahnenreihe, die heutige Herrschaft zuerst. */
export function Chronicle({ state }: { state: GameState }) {
  const { chronicle, totalPoints, heritage } = state.prestige;
  const past = chronicle.map((entry, i) => ({ ...entry, number: i + 1 })).reverse();
  return (
    <>
      <ol className={css.chronicle}>
        <li data-now>
          <span className={css.ancestor}><Icon name={AGE_ICON[state.age] ?? 'ui:crown'} size={48} /><i>{chronicle.length + 1}</i></span>
          <div>
            <h3>{state.rulerName}</h3>
            <p>{state.kingdomName} · {AGES[state.age]?.name}, Level {state.level}</p>
            <p>Herrscht seit {duration(state.time)}{HERITAGE_MAP[heritage ?? ''] && `, Erbe: ${HERITAGE_MAP[heritage ?? '']?.name}`}</p>
          </div>
        </li>
        {past.map((e) => (
          <li key={e.number}>
            <span className={css.ancestor}><Icon name={AGE_ICON[e.age] ?? 'ui:crown'} size={48} /><i>{e.number}</i></span>
            <div>
              <h3>{e.ruler}</h3>
              <p>{e.kingdom} · {AGES[e.age]?.name}, Level {e.level}</p>
              <p>Herrschte {duration(e.playtime)}</p>
            </div>
            <span className={css.ancestorPoints}>+{long(e.points)}<Icon name="ui:legacy" size={24} /></span>
          </li>
        ))}
      </ol>
      {past.length === 0
        ? <p className={css.lore}>Mit dir beginnt die Familiengeschichte. Jede spätere Dynastie wird hier festgehalten.</p>
        : <p className={css.total}>Insgesamt verdient: <b>{long(totalPoints)} Vermächtnispunkte</b></p>}
    </>
  );
}
