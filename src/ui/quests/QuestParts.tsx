import type { ReactNode } from 'react';
import type { Cost, GameState, QuestDef } from '../../game/types';
import type { ClaimedReward, QuestProgress } from '../../game/systems/quests';
import { closeAllSheets, confirm, goto, openScreen, openSheet, ROUTES } from '../../store';
import { short } from '../../utils/format';
import { Button, CostList, Icon, ProgressBar } from '../kit';
import { costText, isWasteful, questJump, rewardLoss, type Jump } from './logic';
import s from './quests.module.css';

/** Pfeil zum Auf- und Zuklappen. */
export const Fold = ({ open }: { open: boolean }) => <span className={s.fold} data-open={open} aria-hidden />;

/** Ziele mit Häkchen; ab zwei Schritten mit Zähler und Balken. */
export function Objectives({ progress }: { progress: QuestProgress }) {
  return (
    <ul className={s.objectives}>
      {progress.objectives.map((o) => (
        <li key={o.label} data-done={o.done}>
          <span className={s.box}>{o.done && <Icon name="ui:check" size={24} title="Erledigt" />}</span>
          <span className={s.goal}>
            <span className={s.goalLine}>
              <span>{o.label}</span>
              {o.target > 1 && <b>{short(o.value)} / {short(o.target)}</b>}
            </span>
            {o.target > 1 && <ProgressBar thin value={o.value / o.target} tone={o.done ? 'green' : 'gold'} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Belohnung samt Hinweis, was nicht mehr ins Lager passt. */
export function RewardLine({ state, reward, checkStorage }: { state: GameState; reward: ClaimedReward; checkStorage: boolean }) {
  const lost: Cost = checkStorage ? rewardLoss(state, reward.resources) : {};
  return (
    <div className={s.reward}>
      <span className={s.rewardItems} aria-label="Belohnung">
        {Object.keys(reward.resources).length > 0 && <CostList cost={reward.resources} size={24} />}
        {reward.xp > 0 && <span className="k-cost" title="Erfahrung"><Icon name="ui:level" size={24} title="Erfahrung" />{short(reward.xp)}</span>}
      </span>
      {Object.keys(lost).length > 0 && (
        <p className={s.full}><Icon name="ui:storage" size={24} /><span>Lager zu voll: {costText(lost)} {isSingle(lost) ? 'passt' : 'passen'} nicht mehr hinein.</span></p>
      )}
    </div>
  );
}
const isSingle = (cost: Cost): boolean => Object.values(cost).reduce((sum, n) => sum + n, 0) === 1;

export function runJump(jump: Jump): void {
  const route = ROUTES[jump.target];
  if (!jump.sheet && (jump.tab || jump.params)) {
    openScreen(route.screen, jump.tab ?? route.tab, jump.params);
    return;
  }
  if (!jump.sheet) {
    // Zeitalter, Dynastie und Weltwunder öffnen sich über den Aufgaben; alles andere räumt sie weg.
    goto(jump.target);
    return;
  }
  closeAllSheets();
  openScreen(route.screen, route.tab);
  (openSheet as (name: string, params: object) => void)(jump.sheet.name, jump.sheet.params);
}

export function JumpButton({ state, def, progress, variant }: { state: GameState; def: QuestDef; progress: QuestProgress; variant?: 'primary' }) {
  const jump = questJump(state, def, progress);
  return <Button block icon="ui:arrow-right" sub={jump.label} {...(variant ? { variant } : {})} onClick={() => runJump(jump)}>Zeig mir, wo</Button>;
}

/** Fragt nach, bevor ein spürbarer Teil der Belohnung verfällt. */
export async function acceptLoss(state: GameState, reward: ClaimedReward): Promise<boolean> {
  if (!isWasteful(state, reward.resources)) return true;
  return confirm({
    title: 'Das Lager ist zu voll', icon: 'ui:storage', confirm: 'Trotzdem holen', cancel: 'Noch warten', danger: true,
    text: `Beim Einsammeln verfallen ${costText(rewardLoss(state, reward.resources))}. Verbrauche erst etwas davon oder baue ein Lagerhaus aus.`,
  });
}

/** Zeile „Zwischenstand“ für zugeklappte Aufgaben. */
export function Summary({ progress }: { progress: QuestProgress }) {
  const open = progress.objectives.find((o) => !o.done);
  const value = progress.objectives.reduce((sum, o) => sum + (o.target > 0 ? Math.min(1, o.value / o.target) : 1), 0) / Math.max(1, progress.objectives.length);
  const label: ReactNode = open ? (open.target > 1 ? `${short(open.value)} / ${short(open.target)}` : `${progress.objectives.filter((o) => o.done).length} / ${progress.objectives.length}`) : 'Erfüllt';
  return <ProgressBar value={value} tone={open ? 'gold' : 'green'} label={label} />;
}
