import { capacity } from '../../game/engine/resources';
import type { ResourceId } from '../../game/types';
import { growthPerMinute, popCap } from '../../game/systems/population';
import { xpForNext } from '../../game/systems/progression';
import { openScreen, openSheet, useGame } from '../../store';
import { rate, tight } from '../../utils/format';
import { RESOURCE_MAP } from '../../game/data/resources';
import { analyse } from '../economy/insight';
import { AnimatedNumber, Icon } from '../kit';

const SHOWN: readonly ResourceId[] = ['gold', 'wood', 'stone', 'food'];

/** Dauerhaft sichtbare Kernwerte. Jede Zelle öffnet ihre Detailansicht. */
export function TopBar() {
  const state = useGame();
  // Beruhigte Raten: der Sekundenstatus einzelner Gebäude würde die Zahlen springen lassen.
  const { rates } = analyse(state);
  const cap = popCap(state);
  const growth = growthPerMinute(state);
  return (
    <header className="topbar">
      <button type="button" className="topbar__cell topbar__level" aria-label={`Königreichslevel ${state.level}`} onClick={() => openSheet('age', {})}>
        <span className="topbar__top"><Icon name="ui:crown" size={20} />{state.level}</span>
        <span className="topbar__xp"><i style={{ transform: `scaleX(${Math.min(1, state.xp / xpForNext(state.level))})` }} /></span>
      </button>
      {SHOWN.map((res) => {
        const net = rates[res].net;
        const full = state.resources[res] >= capacity(state, res) - 0.5;
        return (
          <button key={res} type="button" className="topbar__cell" data-full={full} data-testid={`top-${res}`}
            aria-label={`${RESOURCE_MAP[res].name}: ${Math.floor(state.resources[res])}`} onClick={() => openSheet('resource', { res })}>
            <span className="topbar__top"><Icon name={`res:${res}`} size={20} /><AnimatedNumber value={state.resources[res]} format={tight} /></span>
            <span className="topbar__rate" data-tone={full ? undefined : net > 0.05 ? 'good' : net < -0.05 ? 'bad' : undefined}>{full ? 'voll' : rate(net)}</span>
          </button>
        );
      })}
      <button type="button" className="topbar__cell" aria-label={`Bewohner: ${state.population.total} von ${cap}`} onClick={() => openScreen('population')}>
        <span className="topbar__top"><Icon name="ui:population" size={20} />{tight(state.population.total)}</span>
        <span className="topbar__rate" data-tone={growth < 0 ? 'bad' : growth > 0 ? 'good' : undefined}>von {tight(cap)}</span>
      </button>
    </header>
  );
}
