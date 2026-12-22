import { PRESTIGE, WONDER } from '../../game/data/balance-prestige';
import { unmetRequirements } from '../../game/engine/metrics';
import { canAfford } from '../../game/engine/resources';
import { buyablePerks } from '../../game/systems/prestige';
import { nextAge } from '../../game/systems/progression';
import { activeWonder, hasWonderSite, wonderProgress } from '../../game/systems/wonders';
import { openSheet, useGame, usePwa } from '../../store';
import { duration } from '../../utils/format';
import { Icon, IconButton } from '../kit';
import css from './kingdom.module.css';
import { isBoon, running } from './running';

/** Rechte Leiste: Reichsweites, das erst erscheint, sobald es eine Rolle spielt, sowie Chronik und Einstellungen. */
export function RealmButtons() {
  const state = useGame();
  const { updateReady } = usePwa();
  const next = nextAge(state);
  const ripe = next !== null && unmetRequirements(state, next.requirements).length === 0;
  const perks = buyablePerks(state);
  const effects = running(state);
  const burden = effects.some((e) => !isBoon(e));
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
      {/* Nach einer Gründung beginnt das Reich wieder im ersten Zeitalter, die Vermächtnisse bleiben aber jederzeit käuflich. */}
      {(state.age >= PRESTIGE.minAge || state.prestige.count > 0 || state.prestige.points > 0) && (
        <span className={css.flagged}>
          <button type="button" className={css.call} onClick={() => openSheet('prestige', {})} data-testid="prestige-button"
            aria-label={perks > 0 ? `Dynastie und Vermächtnis: ${perks} ${perks === 1 ? 'Vermächtnis' : 'Vermächtnisse'} erhältlich` : 'Dynastie und Vermächtnis'}>
            <Icon name="ui:legacy" size={32} />
            <span>Dynastie</span>
          </button>
          {perks > 0 && <span className="k-dot" aria-hidden>{perks > 9 ? '9+' : perks}</span>}
        </span>
      )}
      {effects.length > 0 && (
        <span className={css.flagged}>
          <button type="button" className={css.call} onClick={() => openSheet('effects', {})} aria-label={`Laufende Wirkungen: ${effects.length}${burden ? ', darunter Nachteile' : ''}`} data-testid="effects-button">
            <Icon name="ui:sparkle" size={32} />
            <span>Wirkung</span>
          </button>
          <span className="k-dot" data-tone={burden ? 'bad' : 'good'} aria-hidden>{effects.length}</span>
        </span>
      )}
      <IconButton variant="wood" icon="ui:scroll" label="Chronik" onClick={() => openSheet('log', {})} data-testid="log-button" />
      <span className={css.flagged}>
        <IconButton variant="wood" icon="ui:gear" label={updateReady ? 'Einstellungen: neue Version bereit' : 'Einstellungen'} onClick={() => openSheet('settings', {})} data-testid="settings-button" />
        {updateReady && <span className="k-dot" aria-hidden>!</span>}
      </span>
    </div>
  );
}
