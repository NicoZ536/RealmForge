import { useState } from 'react';
import { AGES } from '../../game/data/ages';
import { ECONOMY, POPULATION, PRODUCTION } from '../../game/data/balance';
import { goldFlow, setTax, taxIncome } from '../../game/systems/economy';
import type { GameState } from '../../game/types';
import { act, goto } from '../../store';
import { percent, rate, short } from '../../utils/format';
import { Button, Icon, Section } from '../kit';
import { amount, billLines, hourBook, routeGold, taxOptions, type BookLine, type Insight } from './insight';
import { LedgerRow, PART_ICONS, Treasury } from './OverviewTab';
import { cx, HistoryChart, Net } from './parts';
import css from './economy.module.css';

const face = (mood: number) => (mood >= 60 ? 'ui:happy' : mood >= 35 ? 'ui:neutral' : 'ui:sad');

export function FinanceTab({ state, insight }: { state: GameState; insight: Insight }) {
  const [open, setOpen] = useState<string | null>(null);
  const flow = goldFlow(state);
  const options = taxOptions(state, (level) => taxIncome(state, level));
  const current = options[state.economy.tax]!;
  const dueLater = state.age < ECONOMY.wagesFromAge;
  const parts = flow.parts.filter((p) => Math.abs(p.perMinute) > 0.005);
  const max = Math.max(...parts.map((p) => Math.abs(p.perMinute)), 0);
  const routes = routeGold(state);
  return (
    <>
      <Treasury state={state} insight={insight} flow={flow} />
      {state.economy.unpaid > 0.02 && (
        <p className={css.alarm}><Icon name="ui:warning" size={24} /><span>{percent(state.economy.unpaid)} der Ausgaben sind nicht gedeckt. Alle Betriebe arbeiten {percent(state.economy.unpaid * PRODUCTION.unpaidPenalty)} langsamer.</span></p>
      )}

      <Section title="Steuern" icon="happy:taxes" aside={`Zufriedenheit ${Math.round(state.population.happiness)}`}>
        <div className={css.taxes} role="radiogroup" aria-label="Steuersatz">
          <div className={css.taxHead} aria-hidden><span>Satz</span><span>Gold/min</span><span>Stimmung</span></div>
          {options.map((o) => (
            <button key={o.level} type="button" role="radio" aria-checked={o.level === current.level} className={css.tax}
              aria-label={`${o.name}: ${amount(o.income)} Gold pro Minute, Zufriedenheit ${Math.round(o.target)}`}
              onClick={() => { if (o.level !== current.level) act((s) => setTax(s, o.level), { sound: 'coins' }); }}>
              <span className={css.taxName}>
                <span className={css.radio} aria-hidden />
                {o.name}
              </span>
              <span><b>{amount(o.income)}</b>{o.level !== current.level && <Net value={o.income - current.income} unit="" />}</span>
              <span><Icon name={face(o.target)} size={24} /><b>{Math.round(o.target)}</b>{o.level !== current.level && <Net value={o.mood - current.mood} unit="" />}</span>
              {o.level !== current.level && o.target < POPULATION.minHappinessForGrowth && (
                <span className={css.taxWarn}>{o.target < POPULATION.declineBelowHappiness ? 'Bewohner würden abwandern.' : 'Niemand würde mehr zuziehen.'}</span>
              )}
            </button>
          ))}
        </div>
        <p className={css.note}>Die Stimmung zeigt, wo sich die Zufriedenheit nach einigen Minuten einpendelt. Zufriedene Bewohner arbeiten schneller und zahlen mehr.</p>
      </Section>

      <Section title="Einnahmen und Ausgaben" icon="res:gold" aside="pro Minute">
        <div className={css.ledger}>
          {parts.map((p) => (
            <div key={p.id}>
              <LedgerRow icon={PART_ICONS[p.id]} label={p.label} value={p.perMinute} max={max} open={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} />
              {open === p.id && (
                <ul className={css.bill}>
                  {billLines(state, p.id).map((l) => (
                    <li key={l.label}><Icon name={l.icon} size={24} /><span>{short(l.count)}× {l.label}</span><b>{amount(l.perMinute)}</b></li>
                  ))}
                  {p.id === 'wages' && <li className={css.billAction}><Button small block icon="happy:work" onClick={() => goto('workers')}>Arbeiter verteilen</Button></li>}
                  {p.id === 'military' && <li className={css.billAction}><Button small block icon="ui:sword" onClick={() => goto('military')}>Zum Heer</Button></li>}
                </ul>
              )}
            </div>
          ))}
          <div className={css.ledgerSum}><span>Netto</span><b className={cx(flow.net < 0 ? 'k-bad' : 'k-good')}>{rate(flow.net)}</b></div>
        </div>
        {dueLater && <p className={css.note}>Löhne und Gebäudeunterhalt werden erst fällig ab: {AGES[ECONOMY.wagesFromAge]!.name}.</p>}
        {Math.abs(routes) > 0.05 && <p className={css.note}>Handelsrouten bringen im Schnitt weitere {rate(routes)} pro Minute, ausgezahlt bei jeder Ankunft.</p>}
      </Section>

      <Section title="Kassenbuch" icon="ui:scroll" aside="letzte Stunde"><Book state={state} /></Section>

      <Section title="Goldbestand" icon="ui:time" aside="letzte Stunde">
        <HistoryChart values={state.economy.goldHistory} interval={60} format={(v) => `${short(v)} Gold`} label="Goldbestand der letzten Stunde"
          empty="Der Verlauf beginnt, sobald dein Schatzmeister zwei Minuten Buch geführt hat." />
      </Section>
    </>
  );
}

/** Alles Gold, das in der letzten Stunde wirklich geflossen ist, auch einmalige Zahlungen. */
function Book({ state }: { state: GameState }) {
  const book = hourBook(state);
  if (book.income.length + book.expense.length === 0) return <p className={css.note}>Noch ist keine Münze geflossen. Hier siehst du bald, was Steuern, Handel und Aufträge bringen und wofür du Gold ausgibst.</p>;
  const max = Math.max(...[...book.income, ...book.expense].map((l) => l.amount));
  const rows = (title: string, list: readonly BookLine[], sign: 1 | -1, sum: number) => list.length > 0 && (
    <>
      <h3 className={css.bookHead}><span>{title}</span><span>{rate(sum * sign)}</span></h3>
      {list.map((l) => <LedgerRow key={l.id} icon={l.icon} label={l.label} value={l.amount * sign} max={max} />)}
    </>
  );
  const net = book.earned - book.spent;
  return (
    <div className={css.ledger} data-testid="kassenbuch">
      {rows('Einnahmen', book.income, 1, book.earned)}
      {rows('Ausgaben', book.expense, -1, book.spent)}
      <div className={css.ledgerSum}><span>Unterm Strich</span><b className={cx(net < 0 ? 'k-bad' : 'k-good')}>{rate(net)}</b></div>
    </div>
  );
}
