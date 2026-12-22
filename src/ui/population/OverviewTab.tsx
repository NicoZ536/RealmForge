import { useEffect, useRef } from 'react';
import { POPULATION } from '../../game/data/balance';
import { RESOURCE_MAP } from '../../game/data/resources';
import { happinessTarget, jobless } from '../../game/systems/population';
import type { GameState } from '../../game/types';
import { openSheet, setTab, useUi } from '../../store';
import { duration, percent, rate, short } from '../../utils/format';
import { AnimatedNumber, Icon, Section } from '../kit';
import { FestivalPanel } from './FestivalPanel';
import { LeverList, points } from './LeverList';
import { MoodBar } from './MoodBar';
import { Village } from './Village';
import { composition, factors, growth, homes, meals, mood, people, type Verdict } from './insight';
import { topLevers } from './levers';
import s from './population.module.css';

export const SIGN: Record<Verdict, string> = { good: 'ui:check', warn: 'ui:warning', bad: 'ui:close' };

export function OverviewTab({ state }: { state: GameState }) {
  // Hinführungen (z. B. die Festaufgabe) zeigen direkt auf das Volksfest am Ende der Seite.
  const params = useUi((u) => u.params);
  const feast = useRef<HTMLDivElement>(null);
  useEffect(() => { if (params.focus === 'festival') feast.current?.scrollIntoView?.({ block: 'center' }); }, [params]);
  return (
    <>
      <Village state={state} />
      <Residents state={state} />
      <Mood state={state} />
      <Section title="Speiseplan" icon="happy:food" aside={`${rate(-state.population.total * POPULATION.foodPerMin)} Nährwert/min`}><Table state={state} /></Section>
      <Housing state={state} />
      <div ref={feast}><Section title="Volksfest" icon="res:ale"><FestivalPanel state={state} /></Section></div>
    </>
  );
}

function Residents({ state }: { state: GameState }) {
  const c = composition(state);
  const g = growth(state);
  const width = Math.max(c.cap, c.total);
  const waiting = jobless(state);
  const parts = [
    { id: 'workers', label: 'Arbeiter', n: c.workers }, { id: 'troops', label: 'Krieger', n: c.troops },
    { id: 'free', label: 'Frei', n: c.free }, { id: 'vacant', label: 'Freie Betten', n: c.vacant },
  ].filter((p) => p.n > 0 || p.id === 'free');
  return (
    <div className={s.board}>
      <div className={s.census}>
        <p className={s.big}><AnimatedNumber value={c.total} /><small>/{short(c.cap)} Bewohner</small></p>
        <p className={s.flow} data-tone={g.perMinute > 0 ? 'good' : g.perMinute < 0 ? 'bad' : undefined}>
          <b>{rate(g.perMinute)}</b>/min
        </p>
      </div>
      <div className={s.stack} role="img" aria-label={parts.map((p) => `${p.label}: ${p.n}`).join(', ')}>
        {parts.filter((p) => p.n > 0).map((p) => <i key={p.id} data-part={p.id} style={{ flexGrow: p.n / width }} />)}
      </div>
      <ul className={s.legend}>
        {parts.map((p) => <li key={p.id}><i data-part={p.id} />{p.label} <b>{short(p.n)}</b></li>)}
      </ul>
      {c.free > 0 && waiting === 0 && <p className={s.note}>Alle Stellen sind besetzt. {people(c.free)} {c.free === 1 ? 'steht' : 'stehen'} für neue Betriebe und das Heer bereit.</p>}
      {waiting > 0 && <button type="button" className={s.link} onClick={() => setTab('population', 'workers')}>{people(waiting)} {waiting === 1 ? 'kann' : 'können'} eine offene Stelle antreten<Icon name="ui:arrow-right" size={20} /></button>}
      <h3 className={s.sub}>
        {g.headline}
        {g.next !== null && <small>{g.perMinute > 0 ? 'nächste Ankunft' : 'nächster Abschied'} in {duration(g.next)}</small>}
      </h3>
      <ul className={s.reasons}>
        {g.reasons.map((r) => <li key={r.id} data-verdict={r.verdict}><Icon name={SIGN[r.verdict]} size={20} /><b>{r.title}</b><span>{r.text}</span></li>)}
      </ul>
    </div>
  );
}

function Mood({ state }: { state: GameState }) {
  const { happiness } = state.population;
  const target = happinessTarget(state);
  const face = mood(happiness);
  const list = factors(state);
  const levers = topLevers(state, list, 3);
  const trend = Math.round(target) - Math.round(happiness);
  return (
    <Section title="Zufriedenheit" icon="ui:happiness">
      <button type="button" className={s.moodCard} onClick={() => openSheet('happiness', {})} aria-label={`Zufriedenheit ${Math.round(happiness)} von 100, ${face.name}. Einzelheiten öffnen`}>
        <span className={s.moodHead}>
          <Icon name={face.icon} size={48} />
          <span className={s.moodValue}>{Math.round(happiness)}</span>
          <span className={s.moodName}><b>{face.name}</b><small>{trend === 0 ? 'bleibt stabil' : `${trend > 0 ? 'steigt' : 'fällt'} auf ${Math.round(target)}`}</small></span>
          <span className={s.more}>Einzelheiten<Icon name="ui:arrow-right" size={20} /></span>
        </span>
        <MoodBar value={happiness} target={target} />
        <span className={s.factorStrip}>
          {list.map((f) => <span key={f.id} data-tone={f.value >= 0.05 ? 'good' : f.value <= -0.05 ? 'bad' : undefined}><Icon name={`happy:${f.id}`} size={24} title={f.label} />{points(f.value)}</span>)}
        </span>
      </button>
      {levers.length > 0 && <h3 className={s.sub}>Das hebt die Stimmung</h3>}
      <LeverList levers={levers} empty="Mehr kannst du für dein Volk im Augenblick nicht tun." />
    </Section>
  );
}

function Table({ state }: { state: GameState }) {
  return (
    <div className={s.table}>
      {meals(state).map((m) => (
        <button key={m.res} type="button" className={s.plate} data-verdict={m.verdict} onClick={() => openSheet('resource', { res: m.res })}>
          <Icon name={`res:${m.res}`} size={48} />
          <span>
            <b>{RESOURCE_MAP[m.res].name}{!!m.share && <small> {percent(m.share)}</small>}</b>
            {m.perMinute > 0 && <span>{rate(-m.perMinute)}/min</span>}
            <span className={s.plateNote}>{m.note}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Housing({ state }: { state: GameState }) {
  const h = homes(state);
  return (
    <Section title="Wohnraum" icon="happy:housing" aside={`${short(state.population.total)} von ${short(composition(state).cap)} belegt`}>
      <div className={s.street}>
        {h.list.map((home) => (
          <button key={home.type} type="button" className={s.home} onClick={() => openSheet('build', { category: 'housing' })}>
            <Icon name={`building:${home.type}`} size={64} />
            <b>{home.count > 1 ? `${home.count}× ` : ''}{home.name}</b>
            <span>{short(home.capacity)} Plätze</span>
            {home.pending > 0 && <span className="k-good">+{Math.floor(home.pending)} im Bau</span>}
          </button>
        ))}
        <button type="button" className={`${s.home} ${s.homeNew}`} onClick={() => openSheet('build', { category: 'housing' })}>
          <Icon name="ui:hammer" size={48} /><b>Haus bauen</b>
        </button>
      </div>
      {h.bonus > 0 && <p className={s.note}>Forschung und Boni schaffen {short(h.bonus)} weitere Plätze.</p>}
    </Section>
  );
}
