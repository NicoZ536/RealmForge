import { QUEST_MAP } from '../../game/data/quests';
import { claimChallenge, questProgress, questReward, type ChallengeKind } from '../../game/systems/quests';
import type { GameState } from '../../game/types';
import { duration } from '../../utils/format';
import { Button, Empty, Icon } from '../kit';
import { JumpButton, Objectives, RewardLine } from './QuestParts';
import type { Claim } from './QuestBook';
import { questIcon, untilNextDay, untilNextWeek } from './logic';
import s from './quests.module.css';

const TEXT: Record<ChallengeKind, { title: string; next: string; settle: string }> = {
  daily: { title: 'Aushang des Tages', next: 'Neue Zettel in', settle: 'Um Mitternacht wechselt der Aushang. Erfüllte Aufgaben werden dir dann von selbst gutgeschrieben.' },
  weekly: { title: 'Aushang der Woche', next: 'Neue Zettel in', settle: 'In der Nacht zum Montag wechselt der Aushang. Erfüllte Aufgaben werden dir dann von selbst gutgeschrieben.' },
};

/** Reiter „Tag“ und „Woche“: Zettel am Schwarzen Brett. */
export function NoticeBoard({ state, kind, onClaim }: { state: GameState; kind: ChallengeKind; onClaim: Claim }) {
  // Bis zu diesem echten Zeitpunkt ist simuliert, im laufenden Spiel also „jetzt“.
  const now = new Date(state.lastSeen);
  const list = state.quests[kind];
  const left = kind === 'daily' ? untilNextDay(now) : untilNextWeek(now);
  const done = list.filter((c) => c.claimed).length;
  return (
    <section className={s.board}>
      <header className={s.boardHead}>
        <h2>{TEXT[kind].title}</h2>
        <span><Icon name="ui:time" size={24} />{TEXT[kind].next} <b>{duration(Math.max(60, left))}</b></span>
      </header>
      {list.length === 0 && <div className={s.note}><Empty icon="ui:calendar">Noch hängt kein Zettel am Brett.</Empty></div>}
      <ul>
        {list.map((entry, index) => {
          const def = QUEST_MAP[entry.id];
          if (!def) return null;
          const progress = questProgress(state, entry);
          const reward = questReward(state, def.id);
          return (
            <li key={def.id} className={s.note} data-claimed={entry.claimed} data-done={progress.done}>
              <div className={s.noteHead}>
                <Icon name={questIcon(def, progress)} size={48} />
                <h3>{def.name}</h3>
              </div>
              {entry.claimed ? <span className={s.noteStamp}>Erledigt</span> : (
                <>
                  <p className={s.story}>{def.text}</p>
                  <Objectives progress={progress} />
                  <RewardLine state={state} reward={reward} checkStorage={progress.done} />
                  {progress.done
                    ? <Button variant="gold" block icon="ui:gift" onClick={(e) => onClaim(e.currentTarget, reward, (st) => claimChallenge(st, kind, index))}>Einsammeln</Button>
                    : <JumpButton state={state} def={def} progress={progress} />}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className={s.boardFoot}>{list.length > 0 && done === list.length ? 'Alles erledigt. Das Volk dankt dir.' : TEXT[kind].settle}</p>
    </section>
  );
}
