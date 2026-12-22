import { FESTIVAL } from '../../game/data/balance';
import { holdFestival } from '../../game/systems/population';
import type { GameState } from '../../game/types';
import { act } from '../../store';
import { duration } from '../../utils/format';
import { ActionButton, CostList, Illustration, Pill, ProgressBar } from '../kit';
import { festival } from './insight';
import s from './population.module.css';

/** Volksfest: Kosten, Wirkung, laufendes Fest und Abklingzeit. */
export function FestivalPanel({ state }: { state: GameState }) {
  const { cost, blocker, active, cooldown } = festival(state);
  return (
    <div className={s.feast}>
      <div className={s.feastArt}>
        <Illustration id="festival" />
        <span className={s.feastTags}>
          <Pill tone="good" icon="ui:happy">+{FESTIVAL.happiness} Zufriedenheit</Pill>
          <Pill tone="dark" icon="ui:time">{duration(FESTIVAL.duration)}</Pill>
        </span>
      </div>
      {active > 0
        ? <ProgressBar value={active / FESTIVAL.duration} tone="gold" smooth label={`Das Volk feiert noch ${duration(active)}`} />
        : cooldown > 0
          ? <ProgressBar value={1 - cooldown / FESTIVAL.cooldown} tone="blue" smooth label={`Das Volk ruht sich aus: ${duration(cooldown)}`} />
          : (
            <>
              <div className={s.feastCost}><span className="k-muted">Kosten</span><CostList cost={cost} have={state.resources} /></div>
              <ActionButton variant="gold" icon="res:ale" blocker={blocker} onClick={() => act(holdFestival, { sound: 'rush' })}>Fest feiern</ActionButton>
            </>
          )}
      <p className={s.note}>Zwischen zwei Festen liegen mindestens {FESTIVAL.cooldown / 60} Minuten.</p>
    </div>
  );
}
