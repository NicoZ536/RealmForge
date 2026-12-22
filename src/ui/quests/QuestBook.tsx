import { useState } from 'react';
import { EVENT_MAP } from '../../game/data/events';
import { MAIN_QUESTS, QUEST_MAP, SIDE_QUESTS } from '../../game/data/quests';
import { activeQuests, claimQuest, questReward, type ClaimedReward, type QuestProgress } from '../../game/systems/quests';
import type { ActionResult, GameState, QuestDef } from '../../game/types';
import { openEvent } from '../../store';
import { duration } from '../../utils/format';
import { Button, Empty, Icon, Illustration, Section } from '../kit';
import { Fold, JumpButton, Objectives, RewardLine, Summary } from './QuestParts';
import { questIcon, questScene } from './logic';
import s from './quests.module.css';

export type Claim = (from: Element, reward: ClaimedReward, run: (state: GameState) => ActionResult<ClaimedReward>) => void;
interface Entry { def: QuestDef; progress: QuestProgress }

/** Reiter „Aufgaben“: wartende Entscheidungen, Hauptaufgabe, Nebenaufgaben, Vollbrachtes. */
export function QuestBook({ state, onClaim }: { state: GameState; onClaim: Claim }) {
  const [open, setOpen] = useState<string | null>(null);
  const quests = activeQuests(state);
  const main = quests.find((q) => q.def.category === 'main');
  const sides = quests.filter((q) => q.def.category === 'side').sort((a, b) => Number(b.progress.done) - Number(a.progress.done));
  return (
    <>
      <Waiting state={state} />
      {main ? <MainQuest key={main.def.id} state={state} {...main} onClaim={onClaim} /> : (
        <div className={s.main}>
          <div className={s.scene}><Illustration id="dynasty" /></div>
          <div className={s.mainBody}>
            <h2 className={s.mainTitle}>Deine Geschichte ist geschrieben</h2>
            <p className={s.story}>Alle {MAIN_QUESTS.length} Hauptaufgaben sind vollbracht. Was jetzt kommt, bestimmst du allein.</p>
          </div>
        </div>
      )}
      <Section title="Bitten aus dem Volk" icon="ui:chat" />
      {sides.length === 0 && <Empty icon="ui:chat">{SIDE_QUESTS.every((q) => state.quests.done.includes(q.id))
        ? 'Du hast jede Bitte erfüllt. Tages- und Wochenaufgaben kommen weiterhin neu.' : 'Gerade hat niemand eine Bitte an dich. Neue kommen, sobald dein Reich wächst.'}</Empty>}
      <ul className={s.sides}>
        {sides.map((q) => (
          <SideQuest key={q.def.id} state={state} {...q} open={open === q.def.id} onToggle={() => setOpen(open === q.def.id ? null : q.def.id)} onClaim={onClaim} />
        ))}
      </ul>
      <Finished done={state.quests.done} />
    </>
  );
}

function Waiting({ state }: { state: GameState }) {
  const pending = state.events.pending.filter((p) => EVENT_MAP[p.event]);
  if (pending.length === 0) return null;
  return (
    <ul className={s.waiting} aria-label="Offene Entscheidungen">
      {pending.map((p) => {
        const def = EVENT_MAP[p.event]!;
        return (
          <li key={p.uid}>
            <button type="button" onClick={() => openEvent(p.uid)}>
              <Icon name="ui:event" size={48} />
              <span><b>{def.name}</b><small>wartet seit {duration(Math.max(1, state.time - p.at))} auf dein Wort</small></span>
              <Icon name="ui:arrow-right" size={24} title="Entscheiden" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MainQuest({ state, def, progress, onClaim }: Entry & { state: GameState; onClaim: Claim }) {
  const reward = questReward(state, def.id);
  const number = MAIN_QUESTS.findIndex((q) => q.id === def.id) + 1;
  return (
    <article className={s.main} data-done={progress.done} data-testid="main-quest">
      <div className={s.scene}>
        <Illustration id={questScene(def)} />
        <span className={s.seal}><Icon name={questIcon(def, progress)} size={48} /></span>
        <span className={s.chapter}>Hauptaufgabe {number} von {MAIN_QUESTS.length}</span>
      </div>
      <div className={s.mainBody}>
        <h2 className={s.mainTitle}>{def.name}</h2>
        <p className={s.story}>{def.text}</p>
        <Objectives progress={progress} />
        {!progress.done && def.hint && <p className={s.hint}><Icon name="ui:info" size={24} /><span>{def.hint}</span></p>}
        <RewardLine state={state} reward={reward} checkStorage={progress.done} />
        {progress.done
          ? <Button variant="gold" block icon="ui:gift" onClick={(e) => onClaim(e.currentTarget, reward, (st) => claimQuest(st, def.id))}>Belohnung einsammeln</Button>
          : <JumpButton state={state} def={def} progress={progress} variant="primary" />}
      </div>
    </article>
  );
}

function SideQuest({ state, def, progress, open, onToggle, onClaim }: Entry & { state: GameState; open: boolean; onToggle: () => void; onClaim: Claim }) {
  const reward = questReward(state, def.id);
  const panel = `side-${def.id}`;
  return (
    <li className={s.side} data-done={progress.done}>
      <button type="button" className={s.sideHead} aria-expanded={open} aria-controls={panel} onClick={onToggle}>
        <Icon name={questIcon(def, progress)} size={48} />
        <span className={s.sideTitle}>
          <b>{def.name}</b>
          <Summary progress={progress} />
        </span>
        <Fold open={open} />
      </button>
      {open && (
        <div id={panel} className={s.sideBody}>
          <p className={s.story}>{def.text}</p>
          <Objectives progress={progress} />
          {!progress.done && def.hint && <p className={s.hint}><Icon name="ui:info" size={24} /><span>{def.hint}</span></p>}
        </div>
      )}
      {(open || progress.done) && (
        <div className={s.sideFoot}>
          <RewardLine state={state} reward={reward} checkStorage={progress.done} />
          {progress.done
            ? <Button variant="gold" block icon="ui:gift" onClick={(e) => onClaim(e.currentTarget, reward, (st) => claimQuest(st, def.id))}>Einsammeln</Button>
            : <JumpButton state={state} def={def} progress={progress} />}
        </div>
      )}
    </li>
  );
}

function Finished({ done }: { done: readonly string[] }) {
  const [open, setOpen] = useState(false);
  if (done.length === 0) return null;
  return (
    <section className={s.finished}>
      <button type="button" className={s.finishedHead} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="ui:scroll" size={24} />
        <span>{done.length === 1 ? 'Eine Aufgabe vollbracht' : `${done.length} Aufgaben vollbracht`}</span>
        <Fold open={open} />
      </button>
      {open && (
        <ul className={s.finishedList}>
          {done.toReversed().map((id) => {
            const def = QUEST_MAP[id];
            return def && <li key={id}><Icon name={questIcon(def)} size={24} /><span>{def.name}</span>{def.category === 'main' && <Icon name="ui:crown" size={16} title="Hauptaufgabe" />}</li>;
          })}
        </ul>
      )}
    </section>
  );
}
