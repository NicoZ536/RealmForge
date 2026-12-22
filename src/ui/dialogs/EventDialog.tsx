import { useEffect, useRef, useState } from 'react';
import { entries, freeSpace } from '../../game/engine/resources';
import { eventView, outcomeAmount, resolveEvent, type EventChoiceView, type EventGain, type EventResolution, type EventView } from '../../game/systems/events';
import type { GameState } from '../../game/types';
import { act, openEvent, useGame } from '../../store';
import { percent, short } from '../../utils/format';
import { effectText, isGood } from '../effects';
import { Button, CostList, Dialog, Icon, Illustration } from '../kit';
import s from '../quests/event.module.css';
import type { DialogProps } from '../shell/DialogHost';

interface Outcome { view: EventView; choice: EventChoiceView; result: EventResolution }

/** Freier Platz je Symbol („res:food“) für Gewinne, die nicht ganz ins Lager passen. */
type StorageRoom = Readonly<Record<string, number>>;
function storageRoom(state: GameState, view: EventView, index: number): StorageRoom {
  const room: Record<string, number> = {};
  for (const o of view.def.choices[index]?.outcomes ?? []) {
    if (o.kind !== 'resource') continue;
    // Was die Entscheidung selbst kostet, macht vorher Platz.
    const free = freeSpace(state, o.res) + (view.choices[index]?.cost[o.res] ?? 0);
    if (outcomeAmount(state, view.def, o) >= free + 1) room[`res:${o.res}`] = Math.floor(free);
  }
  return room;
}

/** Ereignis mit Entscheidung: erst wählen, dann bestätigen, danach die Folgen. */
export function EventDialog({ uid, onClose }: DialogProps<'event'>) {
  const state = useGame();
  const [chosen, setChosen] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const view = outcome?.view ?? eventView(state, uid);
  const gone = view === null;
  useEffect(() => { if (gone) onClose(); }, [gone, onClose]);
  if (!view) return null;

  const others = state.events.pending.filter((p) => p.uid !== uid);
  if (outcome) return <Result {...outcome} next={others[0]?.uid ?? null} waiting={others.length} onClose={onClose} />;

  const selected = chosen === null ? null : view.choices[chosen] ?? null;
  const decide = () => {
    if (chosen === null || !selected) return;
    const result = act((st) => resolveEvent(st, uid, chosen));
    if (result.ok) setOutcome({ view, choice: selected, result: result.value });
  };
  return (
    // Kein Schließen durch Danebentippen: Ereignisse können mitten im schnellen Sammeln auftauchen.
    <Dialog title={view.def.name} hero={<Hero view={view} waiting={others.length} />}
      footer={<>
        <Button onClick={onClose} sub="bleibt unter Aufgaben">Später</Button>
        <Button variant="primary" disabled={!selected || selected.blocker !== null} onClick={decide}>{selected ? 'So sei es' : 'Wähle zuerst'}</Button>
      </>}>
      <p className={s.text}>{view.def.text}</p>
      <div role="radiogroup" aria-label="Deine Entscheidung" className={s.choices}>
        {view.choices.map((choice, i) => (
          <Choice key={choice.label} choice={choice} room={storageRoom(state, view, i)} have={state.resources} selected={chosen === i} onSelect={() => setChosen(i)} />
        ))}
      </div>
      <More />
    </Dialog>
  );
}

/** Pfeil am unteren Rand, solange darunter noch Entscheidungen liegen; Antippen rollt dorthin. */
function More() {
  const end = useRef<HTMLSpanElement>(null);
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const mark = end.current;
    if (!mark || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver((list) => setBelow(list.at(-1)?.isIntersecting === false), { root: mark.parentElement });
    watch.observe(mark);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <button type="button" className={s.more} data-below={below} tabIndex={below ? 0 : -1} aria-hidden={!below} onClick={() => end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })}>
        Weitere Entscheidungen<Icon name="ui:down" size={20} />
      </button>
      <span ref={end} className={s.end} />
    </>
  );
}

function Hero({ view, waiting }: { view: EventView; waiting: number }) {
  return (
    <div className={s.hero} data-low={view.choices.length > 2}>
      <Illustration id={view.def.illustration} />
      {waiting > 0 && <span className={s.count}>{waiting === 1 ? 'Noch ein Ereignis wartet' : `Noch ${waiting} Ereignisse warten`}</span>}
    </div>
  );
}

function Choice({ choice, room, have, selected, onSelect }: { choice: EventChoiceView; room: StorageRoom; have: Parameters<typeof CostList>[0]['have']; selected: boolean; onSelect: () => void }) {
  const risky = choice.chance < 1;
  return (
    <button type="button" role="radio" aria-checked={selected} className={s.choice} data-blocked={choice.blocker !== null} onClick={onSelect}>
      <span className={s.label}>{choice.label}{selected && <Icon name="ui:check" size={24} />}</span>
      {entries(choice.cost).length > 0 && <span className={s.cost}><b>Kostet</b><CostList cost={choice.cost} {...(have ? { have } : {})} /></span>}
      {risky ? (
        <>
          <span className={s.odds}>
            <span className={s.scale} aria-hidden><i style={{ width: `${choice.chance * 100}%` }} /></span>
            <b>{percent(choice.chance)} Aussicht</b>
          </span>
          <span className={s.branch}><b className="k-good">Gelingt es</b><Gains gains={choice.preview} room={room} /></span>
          <span className={s.branch}><b className="k-bad">Misslingt es</b><Gains gains={choice.risk} /></span>
        </>
      ) : <Gains gains={choice.preview} room={room} />}
      {choice.blocker && <span className={s.blocked}><Icon name="ui:lock" size={24} />{choice.blocker}</span>}
    </button>
  );
}

function Gains({ gains, room }: { gains: readonly EventGain[]; room?: StorageRoom }) {
  if (gains.length === 0) return <span className={s.none}>keine unmittelbaren Folgen</span>;
  return (
    <span className={s.gains}>
      {gains.map((g) => (
        <span key={g.text} data-tone={g.tone} className={s.gain}>
          <Icon name={g.icon} size={24} />
          <span>
            {g.text}
            {room?.[g.icon] !== undefined && <small className={s.room}>{room[g.icon] === 0 ? 'Lager ist voll' : `nur ${short(room[g.icon]!)} ${room[g.icon] === 1 ? 'passt' : 'passen'} ins Lager`}</small>}
            {g.effects && (
              <small>{g.effects.map((e) => <span key={e.mod} className={isGood(e) ? 'k-good' : 'k-bad'}>{effectText(e)}</span>)}</small>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}

function Result({ view, choice, result, next, waiting, onClose }: Outcome & { next: number | null; waiting: number; onClose: () => void }) {
  const risky = choice.chance < 1;
  const proceed = () => {
    // Vor dem Schließen einreihen, damit nahtlos das nächste Ereignis erscheint.
    if (next !== null) openEvent(next);
    onClose();
  };
  return (
    <Dialog key="result" title={view.def.name}
      hero={(
        <div className={s.hero}>
          <Illustration id={view.def.illustration} />
          {risky && <span className={s.verdict} data-success={result.success}>{result.success ? 'Geglückt' : 'Missglückt'}</span>}
        </div>
      )}
      footer={next === null
        ? <Button variant="primary" onClick={onClose}>Weiter</Button>
        : <><Button onClick={onClose}>Schließen</Button><Button variant="primary" sub={waiting === 1 ? 'eines wartet noch' : `${waiting} warten noch`} onClick={proceed}>Nächstes Ereignis</Button></>}>
      <p className={s.decision}>„{choice.label}“</p>
      <p className={s.text} role="status">{result.text}</p>
      <h3 className={s.heading}>Folgen</h3>
      <ul className={s.outcome}>
        {result.gains.map((g, i) => (
          <li key={g.text} data-tone={g.tone} style={{ animationDelay: `${120 + i * 90}ms` }}>
            <Icon name={g.icon} size={24} />
            <span>
              <b>{g.text}</b>
              {g.effects && <small>{g.effects.map((e) => effectText(e)).join(', ')}</small>}
            </span>
          </li>
        ))}
        {result.gains.length === 0 && <li><Icon name="ui:event" size={24} /><span>Alles bleibt, wie es war.</span></li>}
      </ul>
      {entries(choice.cost).length > 0 && <p className={s.spent}><span>Ausgegeben</span><CostList cost={choice.cost} /></p>}
    </Dialog>
  );
}
