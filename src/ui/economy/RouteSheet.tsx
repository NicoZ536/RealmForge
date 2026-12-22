import { useState } from 'react';
import { ROUTES } from '../../game/data/balance-trade';
import { RESOURCE_MAP } from '../../game/data/resources';
import { capacity } from '../../game/engine/resources';
import {
  createRoute, partnerName, previewRoute, routeCapacity, routeLimit, routePartners, routePrice, setRouteAmount, tradableGoods, type RoutePartner,
} from '../../game/systems/trade';
import type { GameState, ResourceId, TradeRoute } from '../../game/types';
import { act, goto, useGame } from '../../store';
import { duration, rate, short } from '../../utils/format';
import { ActionButton, Button, Empty, Icon, Section, Sheet } from '../kit';
import type { SheetProps } from '../shell/SheetHost';
import { AmountPicker } from './AmountPicker';
import { amount as plain, analyse } from './insight';
import { Segments } from './parts';
import { partnerIcon, price } from './TradeTab';
import css from './economy.module.css';

type Mode = TradeRoute['mode'];

/** Waren einer Route, die besten zuerst: beim Verkauf begehrte und reichlich vorhandene. */
function goodsFor(state: GameState, partner: RoutePartner, mode: Mode): ResourceId[] {
  if (mode === 'buy') return partner.offers;
  const worth = (r: ResourceId) => (partner.wants.includes(r) ? 1e9 : 0) + state.resources[r] * RESOURCE_MAP[r].baseValue;
  return tradableGoods(state).filter((r) => state.seen[r.id]).map((r) => r.id).sort((a, b) => worth(b) - worth(a));
}

export function RouteSheet({ id, onClose }: SheetProps<'route'>) {
  const state = useGame();
  const route = id === undefined ? null : state.trade.routes.find((r) => r.id === id);
  if (id !== undefined && !route) return <Sheet title="Handelsroute" onClose={onClose}><Empty icon="ui:route">Diese Handelsroute besteht nicht mehr.</Empty></Sheet>;
  return route ? <EditRoute state={state} route={route} onClose={onClose} /> : <NewRoute state={state} onClose={onClose} />;
}

function Plan({ state, partner, mode, res, amount }: { state: GameState; partner: TradeRoute['partner']; mode: Mode; res: ResourceId; amount: number }) {
  const plan = previewRoute(state, partner, mode, res, amount);
  const perMinute = (plan.amount * 60) / plan.travel;
  const net = analyse(state).rates[res].net;
  const reserve = ROUTES.reserve[res];
  const { name } = RESOURCE_MAP[res];
  return (
    <>
      <dl className={css.preview}>
        <div><dt>{mode === 'sell' ? 'Erlös je Fahrt' : 'Kosten je Fahrt'}</dt><dd className={mode === 'sell' ? 'k-good' : 'k-bad'}>{mode === 'sell' ? '+' : '−'}{short(plan.gold)} Gold</dd></div>
        <div><dt>Gold pro Minute</dt><dd>{rate(plan.goldPerMinute)}</dd></div>
        <div><dt>Fahrzeit</dt><dd>{duration(plan.travel)}</dd></div>
        <div><dt>{name} pro Minute</dt><dd>{rate(mode === 'sell' ? -perMinute : perMinute)}</dd></div>
      </dl>
      <p className={css.note}>
        {mode === 'sell'
          ? net >= perMinute ? `Deine Herstellung deckt die Lieferungen, übrig bleiben ${plain(net - perMinute)} pro Minute.`
            : `Die Route braucht mehr ${name}, als übrig bleibt (derzeit ${rate(net)} pro Minute). Fehlt Ware, fährt die Karawane mit weniger oder wartet.`
          : `Auf Lager sind ${short(state.resources[res])} von ${short(capacity(state, res))}.`}
        {mode === 'sell' && reserve !== undefined && ' Ein Viertel des Lagers bleibt immer für dein Volk zurück.'}
      </p>
    </>
  );
}

function EditRoute({ state, route, onClose }: { state: GameState; route: TradeRoute; onClose: () => void }) {
  const [picked, setPicked] = useState(route.amount);
  const max = routeCapacity(state, route.res);
  const count = Math.min(picked, max);
  return (
    <Sheet title={partnerName(route.partner)} lead={<Icon name={partnerIcon(route.partner)} size={40} />} sub={`${route.mode === 'sell' ? 'Verkauf' : 'Einkauf'} von ${RESOURCE_MAP[route.res].name}`} onClose={onClose}
      footer={<ActionButton variant="primary" blocker={count === route.amount ? 'Ladung unverändert' : null} onClick={() => { if (act((s) => setRouteAmount(s, route.id, count), { sound: 'tap' }).ok) onClose(); }}>Ladung übernehmen</ActionButton>}>
      <Section title="Ladung je Fahrt" icon={`res:${route.res}`} aside={`Die Wagen fassen ${short(max)}`}><AmountPicker label="Ladung" all="Voll" value={count} max={max} onChange={setPicked} /></Section>
      <Plan state={state} partner={route.partner} mode={route.mode} res={route.res} amount={count} />
      <p className={css.note}>Die neue Ladung gilt ab der nächsten Ankunft. Für andere Waren oder Ziele löse die Route auf und lege sie neu an.</p>
    </Sheet>
  );
}

function NewRoute({ state, onClose }: { state: GameState; onClose: () => void }) {
  const partners = routePartners(state);
  const [partnerId, setPartner] = useState<RoutePartner['id'] | null>(partners[0]?.id ?? null);
  const [mode, setMode] = useState<Mode>('sell');
  const [wishRes, setRes] = useState<ResourceId | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const partner = partners.find((p) => p.id === partnerId) ?? partners[0];
  if (!partner) {
    return (
      <Sheet title="Neue Handelsroute" lead={<Icon name="ui:route" size={40} />} onClose={onClose}>
        <Empty icon="ui:lock">
          <p>Noch kennt dein Handelshaus kein Ziel. Erschließe eine Region oder schließe mit einem Nachbarreich einen Handelsvertrag.</p>
        </Empty>
        <Button block variant="primary" icon="nav:map" onClick={() => goto('regions')}>Regionen ansehen</Button>
        <Button block icon="ui:treaty" onClick={() => goto('diplomacy')}>Zur Diplomatie</Button>
      </Sheet>
    );
  }
  const goods = goodsFor(state, partner, mode);
  const res = wishRes && goods.includes(wishRes) ? wishRes : goods[0];
  const max = res ? routeCapacity(state, res) : 0;
  const count = Math.min(max, picked ?? max);
  const full = state.trade.routes.length >= routeLimit(state);
  return (
    <Sheet title="Neue Handelsroute" lead={<Icon name="ui:route" size={40} />} onClose={onClose}
      footer={res && (
        <ActionButton variant="primary" icon="ui:route" blocker={full ? 'Alle Karawanen sind bereits unterwegs' : null}
          onClick={() => { if (act((s) => createRoute(s, { partner: partner.id, mode, res, amount: count }), { sound: 'coins' }).ok) onClose(); }}>Karawane losschicken</ActionButton>
      )}>
      <Section title="Ziel" icon="nav:map">
        <div className={css.partners} role="radiogroup" aria-label="Ziel">
          {partners.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === partner.id} className={css.partner} onClick={() => { setPartner(p.id); setPicked(null); }}>
              <Icon name={partnerIcon(p.id)} size={36} />
              <span><b>{p.name}</b><span>{duration(p.travel)}</span></span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Ware" icon="ui:storage" aside={mode === 'sell' ? 'Preis je Stück' : 'Kosten je Stück'}>
        <Segments label="Richtung" value={mode} onChange={(m) => { setMode(m); setRes(null); setPicked(null); }} items={[{ id: 'sell', label: 'Verkaufen' }, { id: 'buy', label: 'Einkaufen' }]} />
        {goods.length === 0 ? <p className={css.lead}>{partner.name} hat derzeit nichts anzubieten.</p> : (
          <div className={css.goodsGrid} role="radiogroup" aria-label="Ware">
            {goods.map((g) => (
              <button key={g} type="button" role="radio" aria-checked={g === res} className={css.goodTile} aria-label={`${RESOURCE_MAP[g].name}, ${price(routePrice(state, partner.id, mode, g))} Gold${partner.wants.includes(g) ? ', begehrt' : ''}`}
                onClick={() => { setRes(g); setPicked(null); }}>
                {mode === 'sell' && partner.wants.includes(g) && <span className={css.wanted}><Icon name="ui:star" size={16} /></span>}
                <Icon name={`res:${g}`} size={32} />
                <span>{price(routePrice(state, partner.id, mode, g))}</span>
              </button>
            ))}
          </div>
        )}
        {mode === 'sell' && partner.wants.length > 0 && <p className={css.starNote}><Icon name="ui:star" size={16} />Begehrt: Dafür zahlt {partner.name} deutlich mehr.</p>}
      </Section>
      {res && (
        <Section title={`Ladung: ${RESOURCE_MAP[res].name}`} icon={`res:${res}`} aside={`höchstens ${short(max)}`}>
          <AmountPicker label="Ladung" all="Voll" value={count} max={max} onChange={setPicked} />
          <Plan state={state} partner={partner.id} mode={mode} res={res} amount={count} />
        </Section>
      )}
    </Sheet>
  );
}
