import type { ReactNode } from 'react';
import { RESOURCE_MAP } from '../../game/data/resources';
import { WONDER_MAP } from '../../game/data/wonders';
import { wonderProgress } from '../../game/systems/wonders';
import type { Cost, GameState, WonderId } from '../../game/types';
import { duration, short } from '../../utils/format';
import { EffectList } from '../effects';
import { CostList, Icon, ProgressBar } from '../kit';
import { ROMAN } from '../quests/logic';
import { stageCost, stageDuration, storageGaps, type Condition } from './logic';
import s from './wonders.module.css';

export type StageStatus = 'done' | 'building' | 'next' | 'later';
export function stageStatus(state: GameState, id: WonderId, index: number): StageStatus {
  const { stage, buildLeft } = state.wonders[id];
  if (index < stage) return 'done';
  if (index > stage) return 'later';
  return buildLeft > 0 ? 'building' : 'next';
}
const STATUS_TEXT: Record<StageStatus, string> = { done: 'vollendet', building: 'im Bau', next: 'als Nächstes', later: 'später' };

/** Fünf Etappen zum Antippen; die gewählte zeigt oben die Vorschau. */
export function StageStrip({ state, id, selected, onSelect }: { state: GameState; id: WonderId; selected: number; onSelect: (index: number) => void }) {
  return (
    <ol className={s.strip}>
      {WONDER_MAP[id].stages.map((stage, i) => {
        const status = stageStatus(state, id, i);
        return (
          <li key={stage.name}>
            <button type="button" data-status={status} aria-pressed={selected === i} aria-label={`Etappe ${i + 1}: ${stage.name}, ${STATUS_TEXT[status]}`} onClick={() => onSelect(i)}>
              {status === 'done' ? <Icon name="ui:check" size={24} /> : status === 'building' ? <Icon name="ui:hammer" size={24} /> : i === 4 ? <Icon name="ui:crown" size={24} /> : null}
              <span>{ROMAN[i]}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function StageDetails({ state, id, index, planning, priced }: { state: GameState; id: WonderId; index: number; /** Ohne Bauplatz: Kosten nur zur Einordnung. */ planning: boolean; /** Kosten stehen bereits am Startknopf. */ priced: boolean }) {
  const stage = WONDER_MAP[id].stages[index];
  if (!stage) return null;
  const status = stageStatus(state, id, index);
  const progress = status === 'building' ? wonderProgress(state, id) : null;
  return (
    <article className={s.stage} data-status={status}>
      <header>
        <h3>{stage.name}</h3>
        <span>Etappe {ROMAN[index]}, {planning && status === 'next' ? 'der erste Schritt' : STATUS_TEXT[status]}</span>
      </header>
      {progress && <ProgressBar value={progress.fraction} tone="gold" smooth label={`Noch ${duration(progress.secondsLeft)}`} />}
      <p className={s.label}>{status === 'done' ? 'Wirkt dauerhaft' : 'Wirkt dauerhaft nach der Vollendung'}</p>
      <EffectList effects={stage.effects} />
      {(status === 'next' || status === 'later') && !priced && (
        <>
          <p className={s.label}>Kosten und Bauzeit</p>
          <StageCost state={state} id={id} index={index} payable={status === 'next' && !planning} />
        </>
      )}
    </article>
  );
}

/** Kosten und Bauzeit einer Etappe; `payable` vergleicht mit dem Lager. */
export function StageCost({ state, id, index, payable }: { state: GameState; id: WonderId; index: number; payable: boolean }) {
  const cost = stageCost(state, id, index);
  return (
    <>
      <div className={s.price}>
        <CostList cost={cost} {...(payable ? { have: state.resources } : {})} size={24} />
        <span className={s.time}><Icon name="ui:time" size={24} title="Bauzeit" />{duration(stageDuration(state, id, index))}</span>
      </div>
      {payable && <StorageGaps state={state} cost={cost} />}
    </>
  );
}

/** Hinweis, wenn selbst ein volles Lager die Kosten nicht deckt. */
export function StorageGaps({ state, cost }: { state: GameState; cost: Cost }) {
  const gaps = storageGaps(state, cost);
  if (gaps.length === 0) return null;
  return (
    <p className={s.gaps}>
      <Icon name="ui:storage" size={24} />
      <span>Dein Lager ist noch zu klein: {gaps.map((g) => `${RESOURCE_MAP[g.res].name} bis ${short(g.capacity)}`).join(', ')}.</span>
    </p>
  );
}

export function Conditions({ list, onOpen }: { list: readonly Condition[]; /** Führt zur offenen Bedingung. */ onOpen?: (condition: Condition) => void }) {
  return (
    <ul className={s.conditions}>
      {list.map((c) => {
        const content: ReactNode = <><Icon name={c.met ? 'ui:check' : 'ui:lock'} size={24} title={c.met ? 'Erfüllt' : 'Noch offen'} /><span>{c.text}</span></>;
        return (
          <li key={c.text} data-met={c.met}>
            {!c.met && onOpen ? <button type="button" onClick={() => onOpen(c)}>{content}<Icon name="ui:arrow-right" size={24} title="Hinführen" /></button> : <div>{content}</div>}
          </li>
        );
      })}
    </ul>
  );
}

