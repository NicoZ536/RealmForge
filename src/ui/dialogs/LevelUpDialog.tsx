import { TALENTS } from '../../game/data/talents';
import { levelGold, talentBlocker } from '../../game/systems/progression';
import { closeAllSheets, goto, useGame } from '../../store';
import { short } from '../../utils/format';
import { Button, Dialog, Icon } from '../kit';
import { TALENT_ICON } from '../research/icons';
import css from '../menu/dialogs.module.css';
import type { DialogProps } from '../shell/DialogHost';

const SHOWN = 3;

/** Neues Königreichslevel; mehrere Aufstiege auf einmal werden zusammengefasst. */
export function LevelUpDialog({ level, from, onClose }: DialogProps<'levelUp'>) {
  const state = useGame();
  const steps = level - from;
  let gold = 0;
  for (let l = from + 1; l <= level; l++) gold += levelGold(l);
  const learnable = TALENTS.filter((t) => talentBlocker(state, t.id) === null);
  // Noch nicht begonnene Talente sind die spannenderen Vorschläge.
  const ideas = [...learnable.filter((t) => !state.talents[t.id]), ...learnable.filter((t) => state.talents[t.id])].slice(0, SHOWN);
  const learn = (): void => { onClose(); closeAllSheets(); goto('talents'); };

  return (
    <Dialog title={`Königreichslevel ${level}`} onClose={onClose}
      hero={(
        <div className={`${css.hero} ${css.level}`} aria-hidden>
          <span className={css.rays} />
          <span className={css.medal}><Icon name="ui:level" size={120} /><b>{level}</b></span>
        </div>
      )}
      footer={<>
        <Button onClick={onClose} data-testid="level-close">Weiter</Button>
        {state.talentPoints > 0 && learnable.length > 0 && <Button variant="gold" icon="ui:star" onClick={learn} data-testid="level-talents">Talente</Button>}
      </>}>
      <p className={css.lead}>{steps > 1 ? `${state.kingdomName} ist gleich ${steps} Level aufgestiegen.` : `Das Ansehen von ${state.kingdomName} wächst.`}</p>
      <div className={css.rewards}>
        <div className={css.reward}><Icon name="res:gold" size={48} /><b>+{short(gold)}</b><span>Gold</span></div>
        <div className={css.reward}><Icon name="ui:star" size={48} /><b>+{steps}</b><span>{steps === 1 ? 'Talentpunkt' : 'Talentpunkte'}</span></div>
      </div>
      {ideas.length > 0 && (
        <>
          <h3 className={css.heading}>Das kannst du jetzt lernen</h3>
          <ul className={css.rows}>
            {ideas.map((t) => (
              <li key={t.id} className={css.row}><Icon name={TALENT_ICON[t.id] ?? 'ui:star'} size={32} /><span><b>{t.name}</b>{t.description}</span></li>
            ))}
          </ul>
          {state.talentPoints > 1 && <p className={`k-muted ${css.lead}`}>Du hast {state.talentPoints} Talentpunkte übrig.</p>}
        </>
      )}
    </Dialog>
  );
}
