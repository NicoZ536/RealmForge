import { useState } from 'react';
import { MARKET } from '../../game/data/balance-trade';
import { RESOURCE_MAP } from '../../game/data/resources';
import { capacity } from '../../game/engine/resources';
import { buy, canBuyGood, hasMarket, previewBuy, previewSell, priceInfo, sell, spreads } from '../../game/systems/trade';
import { act, openSheet, useGame } from '../../store';
import { short } from '../../utils/format';
import { ActionButton, Button, Icon, Section, Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';
import { stepFor, tradeBlocker, tradeLimit, type TradeMode } from './insight';
import { cx, HistoryChart, LockedFeature, ResIcon } from './parts';
import { AmountPicker } from './AmountPicker';
import { demandText, price } from './TradeTab';
import css from './economy.module.css';

const TREND = { up: 'Tendenz steigend', down: 'Tendenz fallend', stable: 'Preis stabil' } as const;

export function TradeSheet({ res, mode: wish = 'sell', onClose }: SheetProps<'trade'>) {
  const state = useGame();
  const def = RESOURCE_MAP[res];
  const [mode, setMode] = useState<TradeMode>(wish);
  const [picked, setPicked] = useState<number | null>(null);
  if (!hasMarket(state)) {
    return <Sheet title={`${def.name} handeln`} lead={<ResIcon res={res} />} onClose={onClose}><LockedFeature state={state} type="market" art="merchant" title="Noch kein Markt">Zum Kaufen und Verkaufen brauchst du einen Marktplatz.</LockedFeature></Sheet>;
  }
  const info = priceInfo(state, res);
  const max = tradeLimit(state, mode, res);
  const step = stepFor(max);
  const count = Math.min(max, picked ?? Math.max(Math.min(max, 1), Math.round(max / 4 / step) * step));
  const deal = (mode === 'sell' ? previewSell : previewBuy)(state, res, count);
  const now = mode === 'sell' ? info.sell : info.buy;
  const after = (now / info.demand) * deal.demandAfter;
  const slip = Math.round((after / now - 1) * 100);
  const spread = spreads(state)[mode] * def.baseValue;
  const stock = state.resources[res];
  const blocker = tradeBlocker(state, mode, res, max, count);
  return (
    <Sheet title={def.name} lead={<ResIcon res={res} size={40} />} sub={`${short(stock)} von ${short(capacity(state, res))} auf Lager`} onClose={onClose}
      footer={(
        <ActionButton variant={mode === 'sell' ? 'gold' : 'primary'} icon="ui:coins" blocker={blocker}
          onClick={() => { if (act((s) => (mode === 'sell' ? sell : buy)(s, res, count)).ok) setPicked(null); }}>
          {mode === 'sell' ? `${short(count)} verkaufen für ${short(deal.gold)} Gold` : `${short(count)} kaufen für ${short(Math.ceil(deal.gold))} Gold`}
        </ActionButton>
      )}>
      <div className={css.modes} role="radiogroup" aria-label="Kaufen oder verkaufen">
        {(['sell', 'buy'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={css.mode} onClick={() => { setMode(m); setPicked(null); }}>
            <span>{m === 'sell' ? 'Verkaufen' : 'Kaufen'}</span>
            <b>{price(info[m])}<Icon name="res:gold" size={20} /></b>
          </button>
        ))}
      </div>

      <AmountPicker label={mode === 'sell' ? 'Verkaufsmenge' : 'Kaufmenge'} value={count} max={max} onChange={setPicked} />
      <dl className={css.preview}>
        <div><dt>Im Schnitt je Stück</dt><dd>{price(deal.unit)} Gold</dd></div>
        <div><dt>Preis danach</dt><dd>{price(after)} Gold{slip !== 0 && <small className={cx(css.slip, 'k-bad')}>{slip > 0 ? '+' : '−'}{Math.abs(slip)} %</small>}</dd></div>
        <div><dt>Gold danach</dt><dd>{short(state.resources.gold + (mode === 'sell' ? deal.gold : -deal.gold))}</dd></div>
        <div><dt>{def.name} danach</dt><dd>{short(stock + (mode === 'sell' ? -count : count))}</dd></div>
      </dl>
      <p className={css.note}>{mode === 'sell' ? 'Je mehr du auf einmal verkaufst, desto tiefer fällt der Preis.' : 'Je mehr du auf einmal kaufst, desto teurer wird es.'} Danach erholt er sich über etwa {Math.round(MARKET.recovery / 60)} Minuten.</p>
      {mode === 'buy' && !canBuyGood(state, res) && <p className={css.note}>Händler führen {def.name} erst in einem späteren Zeitalter. Verkaufen kannst du schon jetzt.</p>}

      <Section title="Preis" icon="nav:economy" aside={<span className={css.trend}>{info.trend !== 'stable' && <Icon name={info.trend === 'up' ? 'ui:up' : 'ui:down'} size={20} />}{TREND[info.trend]}</span>}>
        <p className={css.lead}>{mode === 'sell' ? 'Verkauf' : 'Einkauf'}: {demandText(info.demand)}.</p>
        <HistoryChart values={info.history.map((d) => d * spread)} interval={MARKET.historyInterval} format={(v) => `${price(v)} Gold`} baseline={{ value: spread, label: 'üblich' }} label={`Preisverlauf ${def.name}`}
          empty="Die Händler notieren alle fünf Minuten den Preis. Bald siehst du hier den Verlauf." />
      </Section>
      <Section title="Woran das liegt" icon="ui:info">
        {info.reasons.length === 0 ? <p className={css.lead}>Angebot und Nachfrage halten sich die Waage.</p> : (
          <ul className={css.reasons}>
            {info.reasons.map((r) => <li key={r.label}><span>{r.label}</span><b className={r.percent > 0 ? 'k-good' : 'k-bad'}>{r.percent > 0 ? '+' : '−'}{Math.abs(r.percent)} %</b></li>)}
          </ul>
        )}
      </Section>
      <Button block small icon={`res:${res}`} onClick={() => openSheet('resource', { res })}>Mehr zu {def.name}</Button>
    </Sheet>
  );
}
