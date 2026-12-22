import { useState } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import { CATEGORY_NAMES, RARITY_NAMES, RESOURCE_MAP } from '../../game/data/resources';
import { capacity, entries } from '../../game/engine/resources';
import { gather, gatherPower } from '../../game/systems/gathering';
import { hasMarket, priceInfo } from '../../game/systems/trade';
import type { Cost, ResourceId } from '../../game/types';
import { act, openScreen, openSheet, useGame } from '../../store';
import { fine, long, percent } from '../../utils/format';
import { analyse, fillState, forecast, forecastText, shopText } from '../economy/insight';
import { Arrow, cx, Net, ResIcon, SPARK_MIN, Sparkline } from '../economy/parts';
import { builtWith, consumers, flowLines, gatherFor, kingdomsWith, producers, routeLines, type FlowLine, type Way } from '../economy/resourceInfo';
import { demandText, price } from '../economy/TradeTab';
import css from '../economy/economy.module.css';
import { Button, Icon, ProgressBar, Section, Sheet } from '../kit';
import { RunningEffects } from '../kingdom/RunningEffects';
import { runningOnResource } from '../kingdom/running';
import type { SheetProps } from '../shell/SheetHost';

const FEW = 4;

/** Alles über eine Ware: Bestand, Herkunft, Verwendung, Preis. */
export function ResourceSheet({ res, onClose }: SheetProps<'resource'>) {
  const state = useGame();
  const def = RESOURCE_MAP[res];
  const insight = analyse(state);
  const { rates } = insight;
  const rate = rates[res];
  const cap = capacity(state, res);
  const stock = state.resources[res];
  const fill = fillState(state, res, insight);
  const ahead = forecastText(forecast(state, res, insight));
  const sources = flowLines(state, res, rates, 'sources');
  const sinks = flowLines(state, res, rates, 'sinks');
  const routes = routeLines(state, res);
  const idle = insight.shops.filter((s) => s.outputs[res] !== undefined && !rate.sources.some((p) => p.uid === s.b.uid));
  const ways = producers(state, res).filter((w) => w.owned === 0 || w.lock);
  const uses = consumers(state, res);
  const buildings = builtWith(state, res);
  const sellers = kingdomsWith(state, res, 'sells');
  const buyers = kingdomsWith(state, res, 'buys');
  const hand = gatherFor(state, res);
  const market = def.tradable && hasMarket(state);
  const info = def.tradable ? priceInfo(state, res) : null;
  return (
    <Sheet title={def.name} sub={`${CATEGORY_NAMES[def.category]} · ${RARITY_NAMES[def.rarity]}`} lead={<ResIcon res={res} size={48} />} onClose={onClose}
      footer={(hand || market) && (
        <div className={css.footButtons}>
          {hand && <Button block variant={market ? 'default' : 'primary'} icon={`gather:${hand.id}`} disabled={fill.full} sub={fill.full ? 'Lager voll' : `+${fine(gatherPower(state, hand.id))} je Tippen`}
            onClick={() => act((s) => gather(s, hand.id), { save: false })}>{hand.verb}</Button>}
          {market && <Button block variant="gold" icon="ui:trade" onClick={() => openSheet('trade', { res, mode: stock < 1 ? 'buy' : 'sell' })}>Handeln</Button>}
        </div>
      )}>
      <p className={css.lead}>{def.description}</p>
      <div className={css.stockBig}>
        <div><b>{long(stock)}</b><span>von {long(cap)}</span></div>
        <ProgressBar value={fill.share} tone={fill.full ? 'gold' : fill.low ? 'red' : 'green'} smooth label={fill.full ? 'Lager voll' : ahead ?? percent(fill.share)} />
      </div>
      <dl className={css.triple}>
        <div><dt>Zugang</dt><dd><Net value={rate.produced} unit="" /></dd></div>
        <div><dt>Verbrauch</dt><dd><Net value={-rate.consumed} unit="" /></dd></div>
        <div><dt>Netto/min</dt><dd><Net value={rate.net} unit="" /></dd></div>
      </dl>

      {info && def.tradable && market && (
        <button type="button" className={css.priceRow} onClick={() => openSheet('trade', { res })}>
          {info.history.length >= SPARK_MIN && <Sparkline values={info.history} count={Math.min(18, info.history.length)} rows={12} />}
          <span><b>{price(info.sell)} Gold je Stück</b><span>{demandText(info.demand)}</span></span>
          <Icon name="ui:arrow-right" size={20} />
        </button>
      )}

      <RunningEffects state={state} effects={runningOnResource(state, res)} />

      <Section title="Woher es kommt" icon="ui:plus" aside="pro Minute">
        {sources.length === 0 && routes.every((r) => r.perMinute <= 0) && idle.length === 0 && <p className={css.lead}>Gerade kommt nichts nach.</p>}
        <Flows lines={sources} sign={1} />
        {routes.filter((r) => r.perMinute > 0).map((r) => <RouteRow key={r.id} label={r.label} perMinute={r.perMinute} />)}
        {idle.map((s) => (
          <button key={s.b.uid} type="button" className={css.flow} onClick={() => openSheet('building', { uid: s.b.uid })}>
            <Icon name={`building:${s.b.type}`} size={32} /><span><b>{BUILDING_MAP[s.b.type].name}</b><span className="k-bad">{shopText(state, s, insight)}</span></span><b>0</b>
          </button>
        ))}
        {(ways.length > 0 || sellers.length > 0) && <Ways title="Weitere Quellen" ways={ways} />}
        {sellers.length > 0 && <p className={css.note}>{sellers.map((k) => KINGDOM_MAP[k].name).join(' und ')} {sellers.length === 1 ? 'bietet' : 'bieten'} {def.name} auf Handelsrouten günstig an.</p>}
      </Section>

      <Section title="Wohin es geht" icon="ui:minus" aside="pro Minute">
        {sinks.length === 0 && routes.every((r) => r.perMinute >= 0) && <p className={css.lead}>Derzeit verbraucht niemand davon.</p>}
        <Flows lines={sinks} sign={-1} />
        {routes.filter((r) => r.perMinute < 0).map((r) => <RouteRow key={r.id} label={r.label} perMinute={r.perMinute} />)}
      </Section>

      <Section title="Wofür du es brauchst" icon="ui:hammer">
        <p className={css.pills}>{def.uses.map((u) => <span key={u}>{u}</span>)}</p>
        {uses.length > 0 && <Ways title="Rezepte" ways={uses} />}
        {buildings.length > 0 && (
          <>
            <h3 className={css.small}>Bau und Ausbau</h3>
            <ul className={css.builds}>{buildings.map((b) => <li key={b}><Icon name={`building:${b}`} size={40} /><span>{BUILDING_MAP[b].name}</span></li>)}</ul>
          </>
        )}
        {buyers.length > 0 && <p className={css.note}>{buyers.map((k) => KINGDOM_MAP[k].name).join(' und ')} {buyers.length === 1 ? 'zahlt' : 'zahlen'} auf Handelsrouten einen Aufpreis.</p>}
      </Section>
    </Sheet>
  );
}

function Flows({ lines, sign }: { lines: readonly FlowLine[]; sign: 1 | -1 }) {
  return lines.map((l) => {
    const body = (
      <>
        <Icon name={l.icon} size={32} />
        <span><b>{l.count > 1 ? `${l.count}× ` : ''}{l.label}</b></span>
        <Net value={l.perMinute * sign} unit="" />
      </>
    );
    return l.type
      ? <button key={l.key} type="button" className={css.flow} onClick={() => (l.uid !== null ? openSheet('building', { uid: l.uid }) : openScreen('economy', 'production', { type: l.type! }))}>{body}</button>
      : <div key={l.key} className={css.flow}>{body}</div>;
  });
}

const RouteRow = ({ label, perMinute }: { label: string; perMinute: number }) => (
  <button type="button" className={css.flow} onClick={() => openScreen('economy', 'market', { view: 'routes' })}>
    <Icon name="ui:route" size={32} /><span><b>Route: {label}</b><span>im Schnitt je Fahrt</span></span><Net value={perMinute} unit="" />
  </button>
);

/** Rezepte als Kette; gesperrte nennen ihre Bedingung. */
function Ways({ title, ways }: { title: string; ways: readonly Way[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? ways : ways.slice(0, FEW);
  return (
    <>
      {ways.length > 0 && <h3 className={css.small}>{title}</h3>}
      <ul className={css.ways}>
        {shown.map(({ recipe, lock, owned }) => (
          <li key={recipe.id} data-locked={lock !== null || undefined}>
            <Icon name={`building:${recipe.building}`} size={40} />
            <span>
              <b>{recipe.name}</b>
              <span className={css.chain}><Batch cost={recipe.inputs} />{entries(recipe.inputs).length > 0 && <Arrow />}<Batch cost={recipe.outputs} /></span>
              <span className={cx('k-hint', css.wayHint)}>{lock ? <><Icon name="ui:lock" size={16} />{lock}</> : `${BUILDING_MAP[recipe.building].name}${owned === 0 ? ', noch nicht gebaut' : ''}`}</span>
            </span>
          </li>
        ))}
      </ul>
      {ways.length > FEW && <Button block small onClick={() => setAll(!all)}>{all ? 'Weniger zeigen' : `${ways.length - FEW} weitere zeigen`}</Button>}
    </>
  );
}

const Batch = ({ cost }: { cost: Cost }) => (
  <span className={css.goods}>
    {(entries(cost) as [ResourceId, number][]).map(([r, n]) => <span key={r} className={css.good}><Icon name={`res:${r}`} size={24} title={RESOURCE_MAP[r].name} />{n.toLocaleString('de-DE')}</span>)}
  </span>
);
