import { PRESTIGE, WONDER } from '../../game/data/balance-prestige';
import { unmetRequirements } from '../../game/engine/metrics';
import { canAfford } from '../../game/engine/resources';
import { nextAge } from '../../game/systems/progression';
import { activeWonder, hasWonderSite, wonderProgress } from '../../game/systems/wonders';
import { openSheet, useGame } from '../../store';
import { duration } from '../../utils/format';
import { Icon, IconButton } from '../kit';
import css from './kingdom.module.css';

/** Rechte Leiste: Reichsweites, das erst erscheint, sobald es eine Rolle spielt, sowie Chronik und Einstellungen. */
export function RealmButtons() {
  const state = useGame();
  const next = nextAge(state);
  const ripe = next !== null && unmetRequirements(state, next.requirements).length === 0;
  const wonder = activeWonder(state);
  const wonderLeft = wonder ? wonderProgress(state, wonder)?.secondsLeft : undefined;
  return (
    <div className={css.right}>
      {ripe && (
        <button type="button" className={css.call} data-ready={canAfford(state, next.cost)} data-testid="age-button" onClick={() => openSheet('age', {})} aria-label={`Neues Zeitalter möglich: ${next.name}`}>
          <Icon name="ui:crown" size={32} />
          <span>Zeitalter</span>
        </button>
      )}
      {(hasWonderSite(state) || state.age >= WONDER.gloryAge) && (
        <button type="button" className={css.call} onClick={() => openSheet('wonders', wonder ? { wonder } : {})} aria-label="Weltwunder" data-testid="wonder-button">
          <Icon name="ui:star" size={32} />
          <span>{wonderLeft === undefined ? 'Wunder' : duration(wonderLeft)}</span>
        </button>
      )}
      {state.age >= PRESTIGE.minAge && (
        <button type="button" className={css.call} onClick={() => openSheet('prestige', {})} aria-label="Dynastie und Vermächtnis" data-testid="prestige-button">
          <Icon name="ui:legacy" size={32} />
          <span>Dynastie</span>
        </button>
      )}
      <IconButton variant="wood" icon="ui:scroll" label="Chronik" onClick={() => openSheet('log', {})} data-testid="log-button" />
      <IconButton variant="wood" icon="ui:gear" label="Einstellungen" onClick={() => openSheet('settings', {})} data-testid="settings-button" />
    </div>
  );
}
