import { useEffect, useState } from 'react';
import { CONTRACTS, OFFERS, ROUTES } from '../../game/data/balance-trade';
import { REGION_MAP } from '../../game/data/regions';
import { RESOURCE_MAP } from '../../game/data/resources';
import type { Rates } from '../../game/engine/rates';
import { entries } from '../../game/engine/resources';
import {
  acceptOffer, canBuyGood, contractBlocker, dismissContract, dismissOffer, fulfillContract, hasMarket, offerBlocker, partnerBlocker, partnerName, previewBuy, previewRoute,
  previewSell, priceInfo, removeRoute, routeCapacity, routeLimit, toggleRoute, tradableGoods, tradehouseLevel, travelTime,
} from '../../game/systems/trade';
import type { GameState, MerchantOffer, RegionId, ResourceId, TradeContract, TradeRoute } from '../../game/types';
import { act, confirm, goto, openSheet, useUi } from '../../store';
import { duration, rate, short } from '../../utils/format';
import { ActionButton, Button, CostList, Empty, Icon, IconButton, Pill, ProgressBar } from '../kit';
import { cx, LockedFeature, ResIcon, Segments, Sparkline } from './parts';
import css from './economy.module.css';

const VIEWS = ['goods', 'offers', 'contracts', 'routes'] as const;
export type TradeView = (typeof VIEWS)[number];
const isView = (v: unknown): v is TradeView => VIEWS.includes(v as TradeView);

/** Stückpreis: unter 100 mit Nachkommastellen, weil viele Waren nur wenige Goldstücke kosten. */
export const price = (v: number): string =>
  (v < 100 ? v.toLocaleString('de-DE', { minimumFractionDigits: v < 10 ? 2 : 1, maximumFractionDigits: v < 10 ? 2 : 1 }) : short(v));

export function TradeTab({ state, rates }: { state: GameState; rates: Rates }) {
  const params = useUi((s) => s.params);
  const [view, setView] = useState<TradeView>(isView(params.view) ? params.view : 'goods');
  const wish = typeof params.res === 'string' && params.res in RESOURCE_MAP ? (params.res as ResourceId) : null;
  useEffect(() => { if (wish && RESOURCE_MAP[wish].tradable) openSheet('trade', { res: wish }); }, [wish]);
  if (!hasMarket(state)) {
    return (
      <LockedFeature state={state} type="market" art="merchant" title="Noch kein Markt">
        Auf dem Marktplatz kaufst und verkaufst du Waren zu schwankenden Preisen. Fahrende Händler und Auftraggeber finden nur dorthin, wo ein Markt steht.
      </LockedFeature>
    );
  }
  const { offers, contracts, routes } = state.trade;
  return (
    <>
      <Segments label="Handel" value={view} onChange={setView} items={[
        { id: 'goods', label: 'Waren' }, { id: 'offers', label: 'Händler', badge: offers.length }, { id: 'contracts', label: 'Aufträge', badge: contracts.length },
        { id: 'routes', label: 'Routen', badge: routes.filter((r) => r.active && r.lastResult && r.lastResult !== 'ok').length },
      ]} />
      {view === 'goods' && <Market state={state} />}
      {view === 'offers' && <Offers state={state} />}
      {view === 'contracts' && <Contracts state={state} rates={rates} />}
      {view === 'routes' && <Routes state={state} />}
    </>
  );
}

// ───────────────────────────── Waren ─────────────────────────────

type MarketSort = 'stock' | 'dear' | 'cheap';

/** Abweichung vom üblichen Preis in Klartext. */
export function demandText(demand: number): string {
  const off = Math.round((demand - 1) * 100);
  return Math.abs(off) < 2 ? 'üblicher Preis' : `${Math.abs(off)} % ${off > 0 ? 'teurer' : 'billiger'} als üblich`;
}

function Market({ state }: { state: GameState }) {
  const [sort, setSort] = useState<MarketSort>('stock');
  const goods = tradableGoods(state).map((def) => ({ def, info: priceInfo(state, def.id), stock: state.resources[def.id] }));
  if (sort === 'stock') goods.sort((a, b) => b.stock * b.info.sell - a.stock * a.info.sell);
  else if (sort === 'dear') goods.sort((a, b) => b.info.demand - a.info.demand);
  else goods.sort((a, b) => a.info.demand - b.info.demand);
  return (
    <>
      <div className={css.sortLine}>
        <span id="market-sort">Zuerst</span>
        <Segments label="Waren sortieren" value={sort} onChange={setSort} items={[{ id: 'stock', label: 'Mein Vorrat' }, { id: 'dear', label: 'Gefragt' }, { id: 'cheap', label: 'Billig' }]} />
      </div>
      <ul className={css.shelf}>
        {goods.map(({ def, info, stock }) => {
          const off = Math.round((info.demand - 1) * 100);
          return (
            <li key={def.id}>
              <button type="button" className={css.ware} onClick={() => openSheet('trade', { res: def.id, mode: stock < 1 && canBuyGood(state, def.id) ? 'buy' : 'sell' })}
                aria-label={`${def.name}: Verkauf ${price(info.sell)}, Einkauf ${price(info.buy)} Gold, ${demandText(info.demand)}, Vorrat ${short(stock)}`}>
                <ResIcon res={def.id} />
                <span className={css.wareMain}><b>{def.name}</b><span>{stock < 1 ? 'kein Vorrat' : `${short(stock)} auf Lager`}</span></span>
                <Sparkline values={info.history} />
                <span className={css.warePrice}>
                  <b>{price(info.sell)}<Icon name="res:gold" size={16} /></b>
                  <span className={cx(off >= 2 && 'k-good', off <= -2 && 'k-bad')}>{Math.abs(off) < 2 ? 'üblich' : `${off > 0 ? '+' : '−'}${Math.abs(off)} %`}{info.trend !== 'stable' && <Icon name={info.trend === 'up' ? 'ui:up' : 'ui:down'} size={16} title={info.trend === 'up' ? 'steigend' : 'fallend'} />}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className={css.note}>Verkaufspreis je Stück, darunter der Abstand zum üblichen Preis. Der Pfeil zeigt, wohin sich der Preis bewegt.</p>
    </>
  );
}

// ───────────────────────────── Händler ─────────────────────────────

/** Vergleich mit dem eigenen Markt, damit die Entscheidung nicht geraten werden muss. */
export function offerVerdict(state: GameState, { give, get }: MerchantOffer): { text: string; good: boolean } {
  if (get.res === 'gold') {
    const market = previewSell(state, give.res, give.amount).gold;
    return { text: `Dein Markt zahlt dafür ${short(market)} Gold`, good: get.amount > market };
  }
  if (give.res === 'gold') {
    if (!canBuyGood(state, get.res)) return { text: 'Auf deinem Markt nicht zu haben', good: true };
    const market = previewBuy(state, get.res, get.amount).gold;
    return { text: `Auf deinem Markt kostet das ${short(market)} Gold`, good: give.amount < market };
  }
  const ratio = (get.amount * RESOURCE_MAP[get.res].baseValue) / (give.amount * RESOURCE_MAP[give.res].baseValue) - 1;
  const off = Math.round(ratio * 100);
  return { text: off === 0 ? 'Gleicher Warenwert' : `Du erhältst ${Math.abs(off)} % ${off > 0 ? 'mehr' : 'weniger'} Warenwert, als du gibst`, good: off > 0 };
}

function Offers({ state }: { state: GameState }) {
  const { offers, nextOfferIn } = state.trade;
  const next = offers.length >= OFFERS.max ? 'Mehr Händler finden gerade keinen Platz.' : `Der nächste Händler wird in etwa ${duration(nextOfferIn)} erwartet.`;
  if (offers.length === 0) return <Empty icon="ui:route"><p>Gerade ist kein Händler in der Stadt.</p><p>{next}</p></Empty>;
  return (
    <>
      <ul className={css.deals}>
        {offers.map((o) => {
          const verdict = offerVerdict(state, o);
          const side = (label: string, item: MerchantOffer['give']) => (
            <button type="button" className={css.barterSide} onClick={() => openSheet('resource', { res: item.res })}>
              <span>{label}</span>
              <ResIcon res={item.res} size={48} />
              <b>{short(item.amount)}</b>
              <span>{RESOURCE_MAP[item.res].name}</span>
              <small>Vorrat {short(state.resources[item.res])}</small>
            </button>
          );
          return (
            <li key={o.id} className={css.deal}>
              <header><h3>{o.merchant}</h3><Pill icon="ui:time" tone={o.expiresAt - state.time < 300 ? 'bad' : undefined}>{duration(o.expiresAt - state.time)}</Pill></header>
              <div className={css.barter}>{side('Du gibst', o.give)}<Icon name="ui:trade" size={32} />{side('Du erhältst', o.get)}</div>
              <p className={cx(css.verdict, verdict.good ? 'k-good' : 'k-muted')}>{verdict.text}.</p>
              <div className={css.dealButtons}>
                <ActionButton variant="primary" blocker={offerBlocker(state, o)} onClick={() => act((s) => acceptOffer(s, o.id))}>Tauschen</ActionButton>
                <IconButton icon="ui:trash" label={`${o.merchant} fortschicken`} onClick={async () => {
                  if (await confirm({ title: 'Händler fortschicken?', text: `${o.merchant} zieht weiter und das Angebot verfällt.`, confirm: 'Fortschicken', danger: true, icon: 'ui:trade' })) act((s) => dismissOffer(s, o.id));
                }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className={css.note}>{next}</p>
    </>
  );
}

// ───────────────────────────── Aufträge ─────────────────────────────

function Contracts({ state, rates }: { state: GameState; rates: Rates }) {
  const { contracts, nextContractIn } = state.trade;
  const next = contracts.length >= CONTRACTS.max ? 'Weitere Auftraggeber warten, bis wieder Platz ist.' : `Der nächste Auftrag kommt in etwa ${duration(nextContractIn)}.`;
  if (contracts.length === 0) return <Empty icon="ui:scroll"><p>Zurzeit liegt kein Auftrag vor.</p><p>{next}</p></Empty>;
  return (
    <>
      <ul className={css.deals}>{contracts.map((c) => <Contract key={c.id} state={state} rates={rates} contract={c} />)}</ul>
      <p className={css.note}>{next} Für nicht erfüllte Aufträge gibt es keine Strafe.</p>
    </>
  );
}

function Contract({ state, rates, contract: c }: { state: GameState; rates: Rates; contract: TradeContract }) {
  const left = c.expiresAt - state.time;
  const market = entries(c.wants).reduce((sum, [res, n]) => sum + previewSell(state, res, n).gold, 0);
  return (
    <li className={css.deal}>
      <header><h3>{c.client}</h3><Pill icon="ui:time" tone={left < 900 ? 'bad' : undefined}>{duration(left)}</Pill></header>
      <ul className={css.wants}>
        {entries(c.wants).map(([res, need]) => {
          const have = Math.min(need, state.resources[res]);
          const missing = need - have;
          const net = rates[res].net;
          const wait = missing > 0.5 && net > 0.05 ? (missing / net) * 60 : null;
          return (
            <li key={res}>
              <button type="button" onClick={() => openSheet('resource', { res })}>
                <ResIcon res={res} />
                <span>
                  <span className={css.wantLine}><b>{RESOURCE_MAP[res].name}</b><b className={missing > 0.5 ? 'k-bad' : 'k-good'}>{short(have)} / {short(need)}</b></span>
                  <ProgressBar thin value={have / need} tone={missing > 0.5 ? 'gold' : 'green'} />
                  {missing > 0.5 && <span className="k-hint">{wait === null ? 'Der Vorrat wächst derzeit nicht' : wait > left ? 'Reicht beim jetzigen Tempo nicht bis zur Frist' : `Beisammen in ${duration(wait)}`}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className={css.reward}>
        <span>Lohn</span>
        <CostList cost={{ gold: c.rewardGold, ...c.reward }} size={24} />
        <span className={css.xp}><Icon name="ui:star" size={20} title="Erfahrung" />{short(c.rewardXp)}</span>
      </div>
      <p className={css.verdict}>Dein Markt würde für die Waren {short(market)} Gold zahlen.</p>
      <div className={css.dealButtons}>
        <ActionButton variant="primary" blocker={contractBlocker(state, c)} onClick={() => act((s) => fulfillContract(s, c.id))}>Liefern</ActionButton>
        <IconButton icon="ui:trash" label={`Auftrag ablehnen: ${c.client}`} onClick={async () => {
          if (await confirm({ title: 'Auftrag ablehnen?', text: `${c.client} sucht sich einen anderen Lieferanten.`, confirm: 'Ablehnen', danger: true, icon: 'ui:scroll' })) act((s) => dismissContract(s, c.id));
        }} />
      </div>
    </li>
  );
}

// ───────────────────────────── Routen ─────────────────────────────

export const partnerIcon = (id: TradeRoute['partner']): string => {
  const region = REGION_MAP[id as RegionId];
  return region ? `building:${region.buildings[0]}` : `crest:${id}`;
};

function resultText(route: TradeRoute): string | null {
  const { name } = RESOURCE_MAP[route.res];
  switch (route.lastResult) {
    case 'noGoods': return ROUTES.reserve[route.res] ? `Wartet: Vom Vorrat (${name}) bleibt ein Viertel des Lagers im Reich` : `Wartet auf Ladung: zu wenig ${name}`;
    case 'noGold': return 'Wartet: Das Gold reicht nicht für den Einkauf';
    case 'storageFull': return route.mode === 'sell' ? 'Wartet: Deine Schatzkammer ist voll' : `Wartet: Lager voll (${name})`;
    default: return null;
  }
}

function Routes({ state }: { state: GameState }) {
  const { routes } = state.trade;
  if (tradehouseLevel(state) <= 0) {
    return (
      <LockedFeature state={state} type="tradehouse" art="caravan" title="Noch keine Karawanen">
        Vom Handelshaus brechen Karawanen auf. Sie bringen Waren selbsttätig in erschlossene Regionen und zu Reichen mit Handelsvertrag, zu festen Preisen.
      </LockedFeature>
    );
  }
  const limit = routeLimit(state);
  const full = routes.length >= limit;
  return (
    <>
      <p className={css.routeCount}><Icon name="ui:route" size={32} /><span><b>{routes.length} von {limit}</b> {limit === 1 ? 'Karawane' : 'Karawanen'} im Einsatz</span></p>
      {routes.length === 0 && <Empty icon="ui:route">Schick eine Karawane los. Sie handelt auch, während du fort bist.</Empty>}
      <ul className={css.deals}>{routes.map((r, i) => <Route key={r.id} state={state} route={r} idle={i >= limit} />)}</ul>
      <ActionButton variant="primary" icon="ui:plus" blocker={full ? 'Weitere Karawanen bringen Forschung, Talente und Boni' : null} onClick={() => openSheet('route', {})}>Neue Handelsroute</ActionButton>
    </>
  );
}

function Route({ state, route: r, idle }: { state: GameState; route: TradeRoute; idle: boolean }) {
  const { name } = RESOURCE_MAP[r.res];
  const plan = previewRoute(state, r.partner, r.mode, r.res, r.amount);
  const blocked = partnerBlocker(state, r.partner);
  const trouble = idle ? 'Ruht: So viele Karawanen hat dein Handelshaus derzeit nicht' : blocked ?? resultText(r);
  const progress = r.active ? 1 - r.left / Math.max(r.left, travelTime(state, r.partner)) : 0;
  return (
    <li className={css.deal} data-off={!r.active || undefined}>
      <header><Icon name={partnerIcon(r.partner)} size={40} /><h3>{partnerName(r.partner)}<small>{r.mode === 'sell' ? 'Verkauf' : 'Einkauf'}</small></h3>{!r.active && <Pill icon="ui:pause">Pausiert</Pill>}</header>
      <div className={css.road} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Fahrt">
        <Icon name="ui:home" size={24} /><span className={css.roadTrack}><span style={{ transform: `translateX(${progress * 100}%)` }}><Icon name="ui:route" size={24} /></span></span><Icon name={partnerIcon(r.partner)} size={24} />
      </div>
      <div className={css.routeFacts}>
        <span><Icon name={`res:${r.res}`} size={24} /><b>{short(plan.amount)}</b> {name}</span>
        <span><Icon name="res:gold" size={24} /><b className={r.mode === 'sell' ? 'k-good' : 'k-bad'}>{r.mode === 'sell' ? '+' : '−'}{short(plan.gold)}</b> ({rate(plan.goldPerMinute)}/min)</span>
        <span><Icon name="ui:time" size={24} />{r.active ? `Ankunft in ${duration(r.left)}` : `Fahrzeit ${duration(plan.travel)}`}</span>
      </div>
      {trouble && <p className={css.trouble}>{trouble}</p>}
      {r.amount > routeCapacity(state, r.res) && <p className="k-hint">Die Wagen fassen derzeit nur {short(routeCapacity(state, r.res))}.</p>}
      <div className={css.dealButtons}>
        <Button small block icon="ui:gear" onClick={() => openSheet('route', { id: r.id })}>Ladung</Button>
        <Button small block icon={r.active ? 'ui:pause' : 'ui:play'} variant={r.active ? 'default' : 'primary'} onClick={() => act((s) => toggleRoute(s, r.id), { sound: 'tap' })}>{r.active ? 'Pause' : 'Weiter'}</Button>
        <IconButton icon="ui:trash" label={`Handelsroute auflösen: ${partnerName(r.partner)}`} onClick={async () => {
          if (await confirm({ title: 'Route auflösen?', text: `Die Karawane nach ${partnerName(r.partner)} kehrt heim. Die laufende Fahrt bringt nichts mehr ein.`, confirm: 'Auflösen', danger: true, icon: 'ui:route' })) act((s) => removeRoute(s, r.id));
        }} />
      </div>
      {blocked && <Button small block onClick={() => goto('diplomacy')}>Zur Diplomatie</Button>}
    </li>
  );
}
