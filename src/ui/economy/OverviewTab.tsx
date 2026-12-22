import { useState } from 'react';
import { RESOURCE_MAP } from '../../game/data/resources';
import { capacity } from '../../game/engine/resources';
import { goldFlow, type GoldFlow } from '../../game/systems/economy';
import { contractBlocker, offerBlocker } from '../../game/systems/trade';
import type { GameState } from '../../game/types';
import { goto, openScreen, openSheet, setTab } from '../../store';
import { duration, long, rate, short } from '../../utils/format';
import { AnimatedNumber, Button, Icon, ProgressBar, Section } from '../kit';
import { forecast, issues, routeGold, signed, upcoming, type Insight, type Jump } from './insight';
import { cx } from './parts';
import css from './economy.module.css';

export function jumpTo(jump: Jump): void {
  switch (jump.to) {
    case 'building': return openSheet('building', { uid: jump.uid });
    case 'shops': return openScreen('economy', 'production', { type: jump.type });
    case 'resource': return openSheet('resource', { res: jump.res });
    case 'workers': return goto('workers');
    case 'storage': return openScreen('economy', 'storage', { sort: 'fill' });
    case 'finance': return setTab('economy', 'finance');
  }
}

/** Schatzkammer: Bestand, Goldfluss je Minute und Stunde. */
export function Treasury({ state, insight, flow }: { state: GameState; insight: Insight; flow: GoldFlow }) {
  const cap = capacity(state, 'gold');
  const ahead = forecast(state, 'gold', insight);
  const tone = flow.net > 0.05 ? 'good' : flow.net < -0.05 ? 'bad' : undefined;
  return (
    <section className={css.treasury} aria-label="Schatzkammer">
      <button type="button" className={css.treasuryTop} onClick={() => openSheet('resource', { res: 'gold' })} aria-label={`Gold: ${long(state.resources.gold)} von ${long(cap)}`}>
        <Icon name="res:gold" size={48} />
        <span className={css.treasuryGold}><AnimatedNumber value={state.resources.gold} format={long} /><small>von {long(cap)}</small></span>
      </button>
      <ProgressBar value={state.resources.gold / cap} tone="gold" thin smooth />
      <dl className={css.treasuryFlow} data-tone={tone}>
        <div><dt>pro Minute</dt><dd>{rate(flow.net)}</dd></div>
        <div><dt>pro Stunde</dt><dd>{signed(flow.net * 60)}</dd></div>
        <div><dt>{ahead?.kind === 'empty' ? 'leer in' : 'voll in'}</dt><dd>{ahead ? (ahead.seconds > 359_999 ? 'über 4 T' : duration(ahead.seconds)) : state.resources.gold >= cap * 0.995 ? 'ist voll' : '–'}</dd></div>
      </dl>
    </section>
  );
}

export const PART_ICONS = { taxes: 'ui:crown', buildings: 'building:market', wages: 'happy:work', upkeep: 'ui:hammer', military: 'ui:sword' } as const;

/** Einnahmen und Ausgaben als Balken auf gemeinsamer Skala. */
export function LedgerRow({ icon, label, value, max, hint, open, onClick }: {
  icon: string; label: string; value: number; max: number; hint?: string; open?: boolean; onClick?: () => void;
}) {
  const body = (
    <>
      <Icon name={icon} size={24} />
      <span className={css.ledgerMain}>
        <span className={css.ledgerLabel}>{label}{hint && <small>{hint}</small>}</span>
        <span className={css.ledgerBar}><i data-tone={value < 0 ? 'bad' : 'good'} style={{ width: `${Math.max(value === 0 ? 0 : 1, (Math.abs(value) / Math.max(1e-6, max)) * 100)}%` }} /></span>
      </span>
      <b className={cx(css.ledgerValue, value < -0.05 ? 'k-bad' : value > 0.05 && 'k-good')}>{rate(value)}</b>
    </>
  );
  return onClick ? <button type="button" className={css.ledgerRow} aria-expanded={open} onClick={onClick}>{body}</button> : <div className={css.ledgerRow}>{body}</div>;
}

const FIRST = 4;

export function OverviewTab({ state, insight }: { state: GameState; insight: Insight }) {
  const [all, setAll] = useState(false);
  const flow = goldFlow(state);
  const list = issues(state, insight);
  const shown = all ? list : list.slice(0, FIRST);
  const soon = upcoming(state, insight).slice(0, 6);
  const parts = flow.parts.filter((p) => Math.abs(p.perMinute) > 0.005);
  const max = Math.max(...parts.map((p) => Math.abs(p.perMinute)), 0);
  const routes = routeGold(state);
  const contracts = state.trade.contracts.filter((c) => contractBlocker(state, c) === null);
  const offers = state.trade.offers.filter((o) => offerBlocker(state, o) === null);
  return (
    <>
      <Treasury state={state} insight={insight} flow={flow} />

      {list.length > 0 ? (
        <Section title="Hier hakt es" icon="ui:warning" aside={list.length === 1 ? '1 Hinweis' : `${list.length} Hinweise`}>
          <ul className={css.issues}>
            {shown.map((it) => (
              <li key={it.id}>
                <button type="button" className={css.issue} data-tone={it.tone} onClick={() => jumpTo(it.jump)}>
                  <Icon name={it.icon} size={40} />
                  <span><b>{it.title}</b><span>{it.text}</span></span>
                  <Icon name="ui:arrow-right" size={20} />
                </button>
              </li>
            ))}
          </ul>
          {list.length > FIRST && <Button block small onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : `${list.length - FIRST} weitere zeigen`}</Button>}
        </Section>
      ) : (
        <div className={css.calm}>
          <Icon name="ui:happy" size={40} />
          <p>{insight.shops.length > 0 ? 'Alles läuft rund. Kein Betrieb steht still und die Vorräte reichen.' : 'Noch arbeitet hier niemand. Errichte ein Holzfällerlager oder eine Farm, damit Waren von selbst entstehen.'}</p>
          {insight.shops.length === 0 && <Button small variant="primary" icon="ui:hammer" onClick={() => goto('build')}>Bauen</Button>}
        </div>
      )}

      {contracts.length + offers.length > 0 && (
        <Section title="Gelegenheiten" icon="ui:trade">
          <ul className={css.issues}>
            {contracts.map((c) => (
              <li key={c.id}>
                <button type="button" className={css.issue} data-tone="good" onClick={() => openScreen('economy', 'market', { view: 'contracts' })}>
                  <Icon name="ui:scroll" size={40} />
                  <span><b>Auftrag lieferbar</b><span>{c.client} zahlt {short(c.rewardGold)} Gold.</span></span>
                  <Icon name="ui:arrow-right" size={20} />
                </button>
              </li>
            ))}
            {offers.map((o) => (
              <li key={o.id}>
                <button type="button" className={css.issue} data-tone="good" onClick={() => openScreen('economy', 'market', { view: 'offers' })}>
                  <Icon name={`res:${o.get.res}`} size={40} />
                  <span><b>{o.merchant}</b><span>{short(o.get.amount)} {RESOURCE_MAP[o.get.res].name} gegen {short(o.give.amount)} {RESOURCE_MAP[o.give.res].name}</span></span>
                  <Icon name="ui:arrow-right" size={20} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {soon.length > 0 && (
        <Section title="Bald voll oder leer" icon="ui:storage">
          <div className={css.soon}>
            {soon.map((u) => (
              <button key={u.res} type="button" className={css.soonItem} data-kind={u.kind} onClick={() => openSheet('resource', { res: u.res })}>
                <Icon name={`res:${u.res}`} size={32} />
                <span><b>{RESOURCE_MAP[u.res].name}</b><span>{u.kind === 'empty' ? 'leer' : 'voll'} in {duration(u.seconds)}</span></span>
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Goldfluss" icon="res:gold" aside="pro Minute">
        <div className={css.ledger}>
          {parts.map((p) => <LedgerRow key={p.id} icon={PART_ICONS[p.id]} label={p.label} value={p.perMinute} max={max} />)}
          <div className={css.ledgerSum}><span>Netto</span><b className={flow.net < 0 ? 'k-bad' : 'k-good'}>{rate(flow.net)}</b></div>
        </div>
        {Math.abs(routes) > 0.05 && <p className={css.note}>Dazu kommen im Schnitt {rate(routes)} pro Minute durch Handelsrouten, ausgezahlt bei jeder Ankunft.</p>}
        <Button block small icon="happy:taxes" onClick={() => setTab('economy', 'finance')}>Steuern und Ausgaben</Button>
      </Section>
    </>
  );
}
