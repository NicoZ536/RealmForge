import { CONTRACT_CLIENTS, CONTRACTS, KINGDOM_DISTANCE, MARKET, MERCHANT_NAMES, OFFERS, REGION_DISTANCE, REGION_WANTS, ROUTES } from '../data/balance-trade';
import { BUILDING_MAP } from '../data/buildings';
import { KINGDOM_IDS, KINGDOM_MAP } from '../data/kingdoms';
import { RECIPE_MAP } from '../data/recipes';
import { REGION_IDS, REGION_MAP } from '../data/regions';
import { RESOURCE_MAP, RESOURCES } from '../data/resources';
import type {
  ActionResult, BuildingTypeId, Cost, GameState, KingdomId, MarketEntry, MerchantOffer, RegionId, ResourceDef, ResourceId, TradeContract,
  TradeRoute, TradeState,
} from '../types';
import { fullMod, mod } from '../engine/derived';
import { addEffect, addLog, nextId } from '../engine/effects';
import { unmetRequirements } from '../engine/metrics';
import { computeRates } from '../engine/rates';
import { canAfford, capacity, costValue, count, entries, freeSpace, gain, missingText, spend } from '../engine/resources';
import { pick, pickWeighted, randomFrom, randomInt } from '../engine/rng';
import { emit } from '../engine/signals';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const done: { ok: true; value: undefined } = { ok: true, value: undefined };
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const between = (state: GameState, [min, max]: readonly [number, number]): number => min + randomFrom(state) * (max - min);
/** Wahr, wenn in diesem Schritt eine Taktgrenze überschritten wurde. */
const crossed = (state: GameState, dt: number, interval: number): boolean =>
  Math.floor(state.time / interval) !== Math.floor((state.time - dt) / interval);

export const initialTrade = (): TradeState => ({
  market: {}, offers: [], contracts: [], routes: [], nextOfferIn: 300, nextContractIn: 120, historyIn: MARKET.historyInterval,
});

const buildingLevel = (state: GameState, type: BuildingTypeId): number =>
  state.buildings.reduce((max, b) => (b.type === type ? Math.max(max, b.level) : max), 0);
export const marketLevel = (state: GameState): number => buildingLevel(state, 'market');
export const hasMarket = (state: GameState): boolean => marketLevel(state) > 0;

// ───────────────────────────── Markt: Preise ─────────────────────────────

/** Aktuelle Spannen: Anteil am Marktwert beim Verkauf und beim Einkauf. */
export function spreads(state: GameState): { sell: number; buy: number } {
  const sell = MARKET.sellSpread * Math.max(0.3, 1 + mod(state, 'trade.sell'));
  const buy = MARKET.buySpread / Math.max(0.3, 1 + mod(state, 'trade.buy'));
  // Der Mindestabstand schließt Gewinne durch reines Hin- und Herhandeln aus. Er bemisst sich am bestmöglichen Verkaufspreis,
  // damit niemand bei ruhendem Marktplatz günstiger einkauft und nach dem Fortsetzen teurer verkauft.
  const best = MARKET.sellSpread * Math.max(0.3, 1 + fullMod(state, 'trade.sell'));
  return { sell, buy: Math.max(buy, best * MARKET.minSpreadRatio) };
}

/**
 * Markttiefe: Warenwert, der den Nachfrage-Index um den Faktor e bewegt. Handelshaus und Hafen zählen mit ihrer Stufe,
 * nicht mit ihrer Besetzung: Sonst ließe sich die Tiefe zwischen Kauf und Verkauf kostenlos umschalten.
 */
export function marketDepth(state: GameState): number {
  const level = Math.max(1, marketLevel(state));
  return (MARKET.depthByAge[state.age] ?? 250) * (1 + MARKET.depthPerLevel * (level - 1)) * Math.max(0.2, 1 + fullMod(state, 'trade.capacity'));
}

/** Waren, die auf dem Markt geführt werden. */
export const tradableGoods = (state: GameState): ResourceDef[] =>
  RESOURCES.filter((r) => r.tradable && (state.seen[r.id] || r.age <= state.age));
export const canBuyGood = (state: GameState, res: ResourceId): boolean => RESOURCE_MAP[res].tradable && RESOURCE_MAP[res].age <= state.age;

interface Factor { label: string; factor: number }

/** Benennbare Einflüsse auf das Nachfrage-Gleichgewicht einer Ware. */
function influences(state: GameState, res: ResourceId): Factor[] {
  const out: Factor[] = [];
  const key = `market.${res}`;
  for (const effect of state.effects) {
    for (const e of effect.effects) if (e.mod === key && e.add !== 0) out.push({ label: effect.name, factor: Math.max(0.1, 1 + e.add) });
  }
  for (const id of KINGDOM_IDS) {
    const kingdom = state.kingdoms[id];
    const def = KINGDOM_MAP[id];
    if (!kingdom.treaty || !def) continue;
    const shift = MARKET.treatyShift + (kingdom.alliance ? MARKET.allianceShift : 0);
    if (def.buys.includes(res)) out.push({ label: `${def.name} kauft auf`, factor: 1 + shift });
    else if (def.sells.includes(res)) out.push({ label: `Lieferungen aus ${def.name}`, factor: 1 - shift });
  }
  for (const id of REGION_IDS) {
    if (id === 'green_valley' || state.regions[id].status !== 'claimed') continue;
    const def = REGION_MAP[id];
    if (def?.resources.includes(res)) out.push({ label: `Reiche Vorkommen: ${def.name}`, factor: 1 + MARKET.regionShift });
  }
  const surplus = computeRates(state)[res].net * RESOURCE_MAP[res].baseValue * MARKET.surplusMinutes;
  if (surplus > 0) {
    const load = surplus / marketDepth(state);
    const cut = Math.round(100 * MARKET.surplusMax * (load / (1 + load))) / 100;
    if (cut > 0) out.push({ label: 'Eigene Überproduktion', factor: 1 - cut });
  }
  return out;
}

/** Nachfrage-Index, auf den sich der Markt ohne weiteren Handel einpendelt. */
export function equilibrium(state: GameState, res: ResourceId): number {
  return clamp(influences(state, res).reduce((p, i) => p * i.factor, 1), MARKET.equilibriumMin, MARKET.equilibriumMax);
}

const demandOf = (state: GameState, res: ResourceId): number =>
  clamp(state.trade.market[res]?.demand ?? equilibrium(state, res), MARKET.demandMin, MARKET.demandMax);

function entryFor(state: GameState, res: ResourceId): MarketEntry {
  return (state.trade.market[res] ??= { demand: equilibrium(state, res), history: [] });
}

export interface PriceInfo {
  /** Stückpreise in Gold für die erste Einheit. */
  sell: number;
  buy: number;
  demand: number;
  equilibrium: number;
  /** Wohin sich der Preis ohne weiteren Handel bewegt. */
  trend: 'up' | 'down' | 'stable';
  reasons: { label: string; percent: number }[];
  /** Verlauf des Nachfrage-Index, älteste zuerst; endet mit dem aktuellen Wert. */
  history: number[];
}

const percent = (factor: number): number => Math.round((factor - 1) * 100);

export function priceInfo(state: GameState, res: ResourceId): PriceInfo {
  const base = RESOURCE_MAP[res].baseValue;
  const spread = spreads(state);
  const demand = demandOf(state, res);
  const eq = equilibrium(state, res);
  const reasons = influences(state, res).map((i) => ({ label: i.label, percent: percent(i.factor) }));
  const stock = percent(demand / eq);
  if (stock !== 0) reasons.push({ label: stock < 0 ? 'Volle Händlerlager' : 'Leere Händlerlager', percent: stock });
  return {
    sell: base * demand * spread.sell,
    buy: base * demand * spread.buy,
    demand,
    equilibrium: eq,
    trend: demand < eq * 0.98 ? 'up' : demand > eq * 1.02 ? 'down' : 'stable',
    reasons: reasons.filter((r) => r.percent !== 0).sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent)),
    history: [...(state.trade.market[res]?.history ?? []), demand],
  };
}

/**
 * Fläche unter der Nachfragekurve. Verkaufen senkt die Nachfrage um demand * dv / Tiefe, also exponentiell;
 * das Integral macht den Erlös unabhängig davon, ob in einem oder in vielen Schritten gehandelt wird.
 */
function sellCurve(demand: number, value: number, depth: number): { area: number; demand: number } {
  const toFloor = depth * Math.log(demand / MARKET.demandMin);
  if (value <= toFloor) {
    const after = demand * Math.exp(-value / depth);
    return { area: depth * (demand - after), demand: after };
  }
  return { area: depth * (demand - MARKET.demandMin) + MARKET.demandMin * (value - toFloor), demand: MARKET.demandMin };
}

function buyCurve(demand: number, value: number, depth: number): { area: number; demand: number } {
  const toCeiling = depth * Math.log(MARKET.demandMax / demand);
  if (value <= toCeiling) {
    const after = demand * Math.exp(value / depth);
    return { area: depth * (after - demand), demand: after };
  }
  return { area: depth * (MARKET.demandMax - demand) + MARKET.demandMax * (value - toCeiling), demand: MARKET.demandMax };
}

export interface TradePreview {
  amount: number;
  /** Gesamterlös bzw. Gesamtkosten in Gold. */
  gold: number;
  /** Durchschnittlicher Stückpreis. */
  unit: number;
  demandAfter: number;
}

export function previewSell(state: GameState, res: ResourceId, amount: number): TradePreview {
  const n = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const curve = sellCurve(demandOf(state, res), n * RESOURCE_MAP[res].baseValue, marketDepth(state));
  const gold = curve.area * spreads(state).sell;
  return { amount: n, gold, unit: n > 0 ? gold / n : priceInfo(state, res).sell, demandAfter: curve.demand };
}

export function previewBuy(state: GameState, res: ResourceId, amount: number): TradePreview {
  const n = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const curve = buyCurve(demandOf(state, res), n * RESOURCE_MAP[res].baseValue, marketDepth(state));
  const gold = curve.area * spreads(state).buy;
  return { amount: n, gold, unit: n > 0 ? gold / n : priceInfo(state, res).buy, demandAfter: curve.demand };
}

/** Größte ganze Menge, für die `gold(amount)` das Budget nicht übersteigt. */
function largest(limit: number, budget: number, gold: (amount: number) => number): number {
  let low = 0, high = Math.max(0, Math.floor(limit + 1e-6));
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (gold(middle) <= budget) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Verkaufbare Menge nach Vorrat und Platz in der Schatzkammer. */
export const maxSell = (state: GameState, res: ResourceId): number =>
  largest(state.resources[res], freeSpace(state, 'gold'), (n) => previewSell(state, res, n).gold);
/** Kaufbare Menge nach Gold und Lagerplatz. */
export const maxBuy = (state: GameState, res: ResourceId): number =>
  largest(freeSpace(state, res), state.resources.gold, (n) => previewBuy(state, res, n).gold);

const EPS = 1e-6;

function tradeBlocker(state: GameState, res: ResourceId, amount: number): string | null {
  if (!hasMarket(state)) return 'Dafür brauchst du einen Marktplatz';
  if (!RESOURCE_MAP[res]?.tradable) return 'Diese Ware wird nicht gehandelt';
  if (!Number.isFinite(amount) || amount <= 0) return 'Bitte eine Menge wählen';
  return null;
}

export function sell(state: GameState, res: ResourceId, amount: number): ActionResult<TradePreview> {
  const blocker = tradeBlocker(state, res, amount);
  if (blocker) return fail(blocker);
  if (state.resources[res] + EPS < amount) return fail(`Nicht genug ${RESOURCE_MAP[res].name} auf Lager`);
  const deal = previewSell(state, res, amount);
  if (deal.gold > freeSpace(state, 'gold') + EPS) return fail('So viel Gold passt nicht mehr in deine Schatztruhen');
  const entry = entryFor(state, res);
  spend(state, { [res]: Math.min(amount, state.resources[res]) });
  gain(state, 'gold', deal.gold, 'trade');
  entry.demand = deal.demandAfter;
  bookSale(state, res, amount, deal.gold);
  emit({ type: 'coins' });
  return { ok: true, value: deal };
}

export function buy(state: GameState, res: ResourceId, amount: number): ActionResult<TradePreview> {
  const blocker = tradeBlocker(state, res, amount);
  if (blocker) return fail(blocker);
  if (!canBuyGood(state, res)) return fail('Diese Ware führt noch kein Händler');
  if (amount > freeSpace(state, res) + EPS) return fail(`Kein Lagerplatz für so viel ${RESOURCE_MAP[res].name}`);
  const deal = previewBuy(state, res, amount);
  if (state.resources.gold + EPS < deal.gold) return fail('Nicht genug Gold');
  const entry = entryFor(state, res);
  spend(state, { gold: Math.min(deal.gold, state.resources.gold) }, 'trade');
  gain(state, res, amount);
  entry.demand = deal.demandAfter;
  bookPurchase(state, amount, deal.gold);
  emit({ type: 'coins' });
  return { ok: true, value: deal };
}

function bookSale(state: GameState, res: ResourceId, amount: number, gold: number): void {
  count(state, 'sold.count', amount);
  count(state, `sold.${res}`, amount);
  count(state, 'traded.gold', gold);
}

function bookPurchase(state: GameState, amount: number, gold: number): void {
  count(state, 'bought.count', amount);
  count(state, 'traded.gold', gold);
}

/**
 * Marktlage durch ein Ereignis: Der Nachfrage-Index springt einmalig mit und das Gleichgewicht
 * bleibt für `duration` Sekunden verschoben. `demand` ist ein Faktor (1.4 = +40 %).
 */
export function shiftMarket(state: GameState, res: ResourceId, demand: number, name?: string, duration: number = MARKET.shiftDuration): void {
  if (!RESOURCE_MAP[res].tradable || !Number.isFinite(demand) || demand <= 0) return;
  const entry = entryFor(state, res);
  entry.demand = clamp(entry.demand * demand, MARKET.demandMin, MARKET.demandMax);
  addEffect(state, name ?? `Marktlage: ${RESOURCE_MAP[res].name}`, [{ mod: `market.${res}`, add: demand - 1 }], duration);
}

// ───────────────────────────── Händlerangebote ─────────────────────────────

/** Gut lesbare Mengen. */
function neat(amount: number): number {
  if (amount < 20) return Math.floor(amount);
  const step = amount < 200 ? 5 : amount < 2000 ? 25 : amount < 20000 ? 100 : 1000;
  return Math.floor(amount / step) * step;
}

function makeOffer(state: GameState): MerchantOffer | null {
  const goods = tradableGoods(state).filter((r) => r.id !== 'water');
  const roll = randomFrom(state);
  const kind = roll < 0.5 ? 'barter' : roll < 0.8 ? 'goods' : 'gold';
  const target = marketDepth(state) * between(state, OFFERS.size);
  const stockValue = (r: ResourceId): number => state.resources[r] * OFFERS.stockShare * RESOURCE_MAP[r].baseValue;

  const owned = goods.filter((r) => stockValue(r.id) >= Math.max(OFFERS.minValue, target * 0.3));
  const give = kind === 'goods' ? RESOURCE_MAP.gold : pickWeighted(state, owned, (r) => 0.3 + state.resources[r.id] / capacity(state, r.id));
  if (!give) return null;

  const roomValue = (r: ResourceId): number => capacity(state, r) * OFFERS.capacityShare * RESOURCE_MAP[r].baseValue;
  const wanted = goods.filter((r) => r.id !== give.id && r.age <= state.age && freeSpace(state, r.id) > capacity(state, r.id) * 0.2 && roomValue(r.id) >= OFFERS.minValue);
  const get = kind === 'gold' ? RESOURCE_MAP.gold : pickWeighted(state, wanted, (r) => 0.4 + r.age * 0.25);
  if (!get) return null;

  const ratio = between(state, kind === 'barter' ? OFFERS.barter : kind === 'goods' ? OFFERS.goods : OFFERS.gold);
  const value = Math.min(target, stockValue(give.id), roomValue(get.id) / ratio);
  const giveAmount = neat(value / give.baseValue);
  // Der Gegenwert folgt der gerundeten Gabe, damit das Verhältnis nie über `ratio` steigt.
  const getAmount = neat((giveAmount * give.baseValue * ratio) / get.baseValue);
  if (giveAmount < 1 || getAmount < 1 || giveAmount * give.baseValue < Math.max(OFFERS.minValue * 0.5, target * OFFERS.minShare)) return null;
  // Durch Abrunden kleiner Mengen dürfen keine Wucherangebote entstehen.
  if (getAmount * get.baseValue < giveAmount * give.baseValue * 0.9) return null;
  const names = MERCHANT_NAMES.filter((m) => m.age <= state.age && !state.trade.offers.some((o) => o.merchant === m.name));
  if (names.length === 0) return null;
  return {
    id: nextId(state), merchant: pick(state, names).name, expiresAt: state.time + OFFERS.lifetime,
    give: { res: give.id, amount: giveAmount }, get: { res: get.id, amount: getAmount },
  };
}

/** Null = Tausch möglich, sonst Begründung. */
export function offerBlocker(state: GameState, offer: MerchantOffer): string | null {
  if (!hasMarket(state)) return 'Dafür brauchst du einen Marktplatz';
  if (offer.expiresAt <= state.time) return 'Der Händler ist bereits weitergezogen';
  const cost: Cost = { [offer.give.res]: offer.give.amount };
  if (!canAfford(state, cost)) return missingText(state, cost);
  if (freeSpace(state, offer.get.res) + EPS < offer.get.amount) return `Kein Lagerplatz für ${RESOURCE_MAP[offer.get.res].name}`;
  return null;
}

export function acceptOffer(state: GameState, id: number): ActionResult {
  const offer = state.trade.offers.find((o) => o.id === id);
  if (!offer) return fail('Der Händler ist bereits weitergezogen');
  const blocker = offerBlocker(state, offer);
  if (blocker) return fail(blocker);
  const { give, get } = offer;
  spend(state, { [give.res]: give.amount }, 'trade');
  gain(state, get.res, get.amount, 'trade');
  if (give.res === 'gold') bookPurchase(state, get.amount, give.amount);
  else if (get.res === 'gold') bookSale(state, give.res, give.amount, get.amount);
  state.trade.offers = state.trade.offers.filter((o) => o.id !== id);
  count(state, 'merchantDeals');
  emit({ type: 'coins' });
  return done;
}

export function dismissOffer(state: GameState, id: number): ActionResult {
  if (!state.trade.offers.some((o) => o.id === id)) return fail('Der Händler ist bereits weitergezogen');
  state.trade.offers = state.trade.offers.filter((o) => o.id !== id);
  return done;
}

// ───────────────────────────── Handelsaufträge ─────────────────────────────

/** Waren, die das Reich selbst herstellen kann und schon kennt. */
export function producibleGoods(state: GameState): ResourceId[] {
  const set = new Set<ResourceId>();
  for (const b of state.buildings) {
    if (b.level <= 0) continue;
    for (const id of BUILDING_MAP[b.type].recipes ?? []) {
      const recipe = RECIPE_MAP[id];
      if (!recipe || recipe.age > state.age || unmetRequirements(state, recipe.requires).length > 0) continue;
      for (const [res] of entries(recipe.outputs)) if (state.seen[res] && RESOURCE_MAP[res].tradable) set.add(res);
    }
  }
  return [...set];
}

function makeContract(state: GameState): TradeContract | null {
  const goods = producibleGoods(state).filter((r) => r !== 'water');
  if (goods.length === 0) return null;
  const depth = marketDepth(state);
  const rates = computeRates(state);
  const kinds = Math.min(goods.length, randomInt(state, 1, state.age >= 3 ? 3 : 2));
  const wants: Cost = {};
  for (let i = 0; i < kinds; i++) {
    const res = pick(state, goods.filter((r) => !(r in wants)));
    const base = RESOURCE_MAP[res].baseValue;
    const wish = rates[res].produced * between(state, CONTRACTS.minutes);
    const amount = clamp(wish, (depth * CONTRACTS.minDepth) / base, (depth * CONTRACTS.maxDepth) / base) / kinds ** 0.5;
    wants[res] = Math.max(1, neat(Math.min(amount, capacity(state, res) * CONTRACTS.capacityShare)));
  }
  const premium = between(state, CONTRACTS.premium) * (1 + mod(state, 'trade.sell') * CONTRACTS.sellModShare);
  // Die Prämie muss in die Schatzkammer passen; sonst wird der ganze Auftrag kleiner.
  const shrink = Math.min(1, (capacity(state, 'gold') * CONTRACTS.goldShare) / (costValue(wants) * premium));
  if (shrink < 1) for (const [res, amount] of entries(wants)) wants[res] = Math.max(1, neat(amount * shrink));
  const value = costValue(wants);
  let reward: Cost | undefined;
  if (state.age >= 2 && randomFrom(state) < CONTRACTS.bonusChance) {
    const budget = value * between(state, CONTRACTS.bonusValue);
    const pool = CONTRACTS.bonusGoods.filter((r) => !(r in wants) && RESOURCE_MAP[r].age <= state.age && RESOURCE_MAP[r].baseValue <= budget);
    if (pool.length > 0) {
      const res = pick(state, pool);
      reward = { [res]: Math.floor(Math.min(budget / RESOURCE_MAP[res].baseValue, capacity(state, res) * 0.2) + EPS) || 1 };
    }
  }
  const clients = CONTRACT_CLIENTS.filter((c) => c.age <= state.age && !state.trade.contracts.some((t) => t.client === c.name));
  if (clients.length === 0) return null;
  return {
    id: nextId(state), client: pick(state, clients).name, wants, rewardGold: Math.round(value * premium),
    rewardXp: Math.round(CONTRACTS.xpFactor * value ** CONTRACTS.xpExponent), ...(reward ? { reward } : {}),
    expiresAt: state.time + Math.round(between(state, CONTRACTS.lifetime)),
  };
}

export function contractBlocker(state: GameState, contract: TradeContract): string | null {
  if (!hasMarket(state)) return 'Dafür brauchst du einen Marktplatz';
  if (contract.expiresAt <= state.time) return 'Die Lieferfrist ist verstrichen';
  if (!canAfford(state, contract.wants)) return missingText(state, contract.wants);
  if (freeSpace(state, 'gold') + EPS < contract.rewardGold) return 'So viel Gold passt nicht mehr in deine Schatztruhen';
  return null;
}

export function fulfillContract(state: GameState, id: number): ActionResult {
  const contract = state.trade.contracts.find((c) => c.id === id);
  if (!contract) return fail('Dieser Auftrag besteht nicht mehr');
  const blocker = contractBlocker(state, contract);
  if (blocker) return fail(blocker);
  spend(state, contract.wants, 'contract');
  gain(state, 'gold', contract.rewardGold, 'contract');
  for (const [res, amount] of entries(contract.reward ?? {})) gain(state, res, amount, 'contract');
  for (const [res, amount] of entries(contract.wants)) {
    count(state, 'sold.count', amount);
    count(state, `sold.${res}`, amount);
  }
  count(state, 'traded.gold', contract.rewardGold);
  count(state, 'contracts');
  state.trade.contracts = state.trade.contracts.filter((c) => c.id !== id);
  addLog(state, 'ui:scroll', `Auftrag erfüllt: ${contract.client} zahlt ${contract.rewardGold.toLocaleString('de-DE')} Gold.`, 'good');
  grantXp(state, contract.rewardXp);
  emit({ type: 'coins' });
  return done;
}

export function dismissContract(state: GameState, id: number): ActionResult {
  if (!state.trade.contracts.some((c) => c.id === id)) return fail('Dieser Auftrag besteht nicht mehr');
  state.trade.contracts = state.trade.contracts.filter((c) => c.id !== id);
  return done;
}

// ───────────────────────────── Handelsrouten ─────────────────────────────

type PartnerId = TradeRoute['partner'];
const isKingdom = (id: PartnerId): id is KingdomId => (KINGDOM_IDS as readonly string[]).includes(id);
const isRegion = (id: PartnerId): id is RegionId => (REGION_IDS as readonly string[]).includes(id);

export const partnerName = (id: PartnerId): string => (isKingdom(id) ? KINGDOM_MAP[id]?.name : REGION_MAP[id]?.name) ?? id;

export const tradehouseLevel = (state: GameState): number => buildingLevel(state, 'tradehouse');
export const routeLimit = (state: GameState): number =>
  tradehouseLevel(state) > 0 ? ROUTES.baseCount + Math.max(0, Math.floor(mod(state, 'trade.routes') + EPS)) : 0;

/** Null = Partner erreichbar, sonst Begründung. */
export function partnerBlocker(state: GameState, partner: PartnerId): string | null {
  if (isKingdom(partner)) {
    if (!state.kingdoms[partner].discovered) return 'Dieses Reich ist noch unbekannt';
    return state.kingdoms[partner].treaty ? null : 'Benötigt einen Handelsvertrag';
  }
  if (!isRegion(partner) || partner === 'green_valley') return 'Dorthin führt keine Handelsroute';
  return state.regions[partner].status === 'claimed' ? null : 'Region noch nicht erschlossen';
}

export interface RoutePartner {
  id: PartnerId;
  kind: 'region' | 'kingdom';
  name: string;
  /** Sekunden je Fahrt. */
  travel: number;
  /** Zahlt Aufpreis für diese Waren. */
  wants: ResourceId[];
  /** Bietet diese Waren günstig an. */
  offers: ResourceId[];
}

const partnerWants = (id: PartnerId): readonly ResourceId[] => (isKingdom(id) ? (KINGDOM_MAP[id]?.buys ?? []) : (REGION_WANTS[id] ?? []));
const partnerOffers = (id: PartnerId): ResourceId[] =>
  (isKingdom(id) ? (KINGDOM_MAP[id]?.sells ?? []) : (REGION_MAP[id]?.resources ?? [])).filter((r) => RESOURCE_MAP[r].tradable && !partnerWants(id).includes(r));

export function travelTime(state: GameState, partner: PartnerId): number {
  const time = isKingdom(partner)
    ? ROUTES.kingdomTravel * KINGDOM_DISTANCE[partner] * (state.kingdoms[partner].alliance ? 1 - ROUTES.allianceSpeed : 1)
    : ROUTES.regionTravel * REGION_DISTANCE[partner] * (1 - ROUTES.roadSpeed * state.regions[partner].road);
  return Math.max(ROUTES.minTravel, Math.round(time));
}

/** Alle derzeit erreichbaren Handelspartner. */
export function routePartners(state: GameState): RoutePartner[] {
  return [...REGION_IDS, ...KINGDOM_IDS]
    .filter((id) => partnerBlocker(state, id) === null)
    .map((id) => ({
      id, kind: isKingdom(id) ? 'kingdom' : 'region', name: partnerName(id), travel: travelTime(state, id),
      wants: partnerWants(id).filter((r) => RESOURCE_MAP[r].age <= state.age), offers: partnerOffers(id).filter((r) => RESOURCE_MAP[r].age <= state.age),
    }));
}

/** Größte Ladung einer Fahrt für eine Ware. */
export function routeCapacity(state: GameState, res: ResourceId): number {
  const level = tradehouseLevel(state);
  if (level <= 0) return 0;
  const value = ROUTES.capacityValue * ROUTES.capacityGrowth ** (level - 1) * Math.max(0.2, 1 + mod(state, 'trade.capacity'));
  return Math.max(1, Math.floor(value / RESOURCE_MAP[res].baseValue));
}

/** Stückpreis in Gold; unabhängig von der Nachfrage auf dem heimischen Markt. */
export function routePrice(state: GameState, partner: PartnerId, mode: TradeRoute['mode'], res: ResourceId): number {
  const base = RESOURCE_MAP[res].baseValue;
  const spread = spreads(state);
  const friend = isKingdom(partner) ? 1 + ROUTES.relationBonus * clamp(state.kingdoms[partner].relation / 100, 0, 1) : 1;
  const taste = partnerWants(partner).includes(res) ? ROUTES.liked : partnerOffers(partner).includes(res) ? ROUTES.ownGoods : ROUTES.neutral;
  const sale = base * spread.sell * taste * friend;
  if (mode === 'sell') return sale;
  return Math.max((base * spread.buy * ROUTES.cheap) / friend, sale * ROUTES.minRatio);
}

export interface RoutePreview { amount: number; gold: number; unit: number; travel: number; capacity: number; goldPerMinute: number }

export function previewRoute(state: GameState, partner: PartnerId, mode: TradeRoute['mode'], res: ResourceId, amount: number): RoutePreview {
  const cap = routeCapacity(state, res);
  const load = clamp(Number.isFinite(amount) ? Math.floor(amount) : 0, 0, cap);
  const unit = routePrice(state, partner, mode, res);
  const travel = travelTime(state, partner);
  const gold = load * unit;
  return { amount: load, gold, unit, travel, capacity: cap, goldPerMinute: ((mode === 'sell' ? gold : -gold) * 60) / travel };
}

function routeBlocker(state: GameState, partner: PartnerId, mode: TradeRoute['mode'], res: ResourceId, amount: number): string | null {
  if (tradehouseLevel(state) <= 0) return 'Dafür brauchst du ein Handelshaus';
  const blocked = partnerBlocker(state, partner);
  if (blocked) return blocked;
  if (!RESOURCE_MAP[res]?.tradable) return 'Diese Ware wird nicht gehandelt';
  if (mode === 'buy' && (!partnerOffers(partner).includes(res) || !canBuyGood(state, res))) return `${partnerName(partner)} bietet diese Ware nicht an`;
  if (mode === 'sell' && !state.seen[res]) return 'Diese Ware kennst du noch nicht';
  if (!Number.isInteger(amount) || amount < 1) return 'Bitte eine Menge wählen';
  if (amount > routeCapacity(state, res)) return `Die Wagen fassen höchstens ${routeCapacity(state, res).toLocaleString('de-DE')} ${RESOURCE_MAP[res].name}`;
  return null;
}

export interface RouteOptions { partner: PartnerId; mode: TradeRoute['mode']; res: ResourceId; amount: number }

export function createRoute(state: GameState, { partner, mode, res, amount }: RouteOptions): ActionResult<number> {
  const blocker = routeBlocker(state, partner, mode, res, amount);
  if (blocker) return fail(blocker);
  if (state.trade.routes.length >= routeLimit(state)) return fail('Alle Karawanen sind bereits unterwegs');
  const route: TradeRoute = { id: nextId(state), partner, mode, res, amount, left: travelTime(state, partner), active: true, lastResult: null };
  state.trade.routes.push(route);
  addLog(state, 'ui:route', `Neue Handelsroute eingerichtet. ${mode === 'sell' ? 'Ziel' : 'Lieferant'}: ${partnerName(partner)}, Ladung: ${RESOURCE_MAP[res].name}.`, 'good');
  return { ok: true, value: route.id };
}

export function setRouteAmount(state: GameState, id: number, amount: number): ActionResult {
  const route = state.trade.routes.find((r) => r.id === id);
  if (!route) return fail('Handelsroute nicht gefunden');
  const blocker = routeBlocker(state, route.partner, route.mode, route.res, amount);
  if (blocker) return fail(blocker);
  route.amount = amount;
  return done;
}

export function toggleRoute(state: GameState, id: number): ActionResult<boolean> {
  const route = state.trade.routes.find((r) => r.id === id);
  if (!route) return fail('Handelsroute nicht gefunden');
  if (!route.active) {
    const blocked = partnerBlocker(state, route.partner);
    if (blocked) return fail(blocked);
  }
  route.active = !route.active;
  return { ok: true, value: route.active };
}

export function removeRoute(state: GameState, id: number): ActionResult {
  if (!state.trade.routes.some((r) => r.id === id)) return fail('Handelsroute nicht gefunden');
  state.trade.routes = state.trade.routes.filter((r) => r.id !== id);
  return done;
}

/** Wickelt eine Ankunft ab. Kann nicht genug geladen werden, bleibt alles unverändert. */
function runRoute(state: GameState, route: TradeRoute): NonNullable<TradeRoute['lastResult']> {
  const { res, mode } = route;
  const load = Math.min(route.amount, routeCapacity(state, res));
  const minimum = Math.max(1, Math.ceil(load * ROUTES.minLoad));
  const unit = routePrice(state, route.partner, mode, res);
  if (mode === 'sell') {
    const stock = state.resources[res] - capacity(state, res) * (ROUTES.reserve[res] ?? 0);
    const amount = Math.floor(Math.min(load, stock) + EPS);
    if (amount < minimum) return 'noGoods';
    const fits = Math.min(amount, Math.floor(freeSpace(state, 'gold') / unit));
    if (fits < minimum) return 'storageFull';
    spend(state, { [res]: Math.min(fits, state.resources[res]) });
    gain(state, 'gold', fits * unit, 'route');
    bookSale(state, res, fits, fits * unit);
  } else {
    const amount = Math.floor(Math.min(load, freeSpace(state, res)) + EPS);
    if (amount < minimum) return 'storageFull';
    const affordable = Math.min(amount, Math.floor(state.resources.gold / unit));
    if (affordable < minimum) return 'noGold';
    spend(state, { gold: Math.min(affordable * unit, state.resources.gold) }, 'route');
    gain(state, res, affordable);
    bookPurchase(state, affordable, affordable * unit);
  }
  count(state, 'routesRun');
  return 'ok';
}

function tickRoutes(state: GameState, dt: number): void {
  const limit = routeLimit(state);
  state.trade.routes.forEach((route, i) => {
    if (!route.active || i >= limit) return;
    route.left -= dt;
    if (route.left > 0) return;
    if (partnerBlocker(state, route.partner)) {
      route.active = false;
      route.left = travelTime(state, route.partner);
      addLog(state, 'ui:route', `Handelsroute unterbrochen: ${partnerName(route.partner)} empfängt derzeit keine Karawanen.`, 'bad');
      return;
    }
    route.lastResult = runRoute(state, route);
    route.left = route.lastResult === 'ok' ? travelTime(state, route.partner) : ROUTES.retry;
  });
}

// ───────────────────────────── Simulationsschritt ─────────────────────────────

export function tickTrade(state: GameState, dt: number): void {
  const trade = state.trade;
  if (trade.routes.length > 0) tickRoutes(state, dt);
  if (!hasMarket(state)) return;

  if (crossed(state, dt, MARKET.updateInterval)) {
    const step = 1 - Math.exp(-MARKET.updateInterval / MARKET.recovery);
    for (const def of tradableGoods(state)) {
      const entry = entryFor(state, def.id);
      entry.demand = clamp(entry.demand + (equilibrium(state, def.id) - entry.demand) * step, MARKET.demandMin, MARKET.demandMax);
    }
    if (trade.offers.some((o) => o.expiresAt <= state.time)) trade.offers = trade.offers.filter((o) => o.expiresAt > state.time);
    if (trade.contracts.some((c) => c.expiresAt <= state.time)) trade.contracts = trade.contracts.filter((c) => c.expiresAt > state.time);
  }

  trade.historyIn -= dt;
  if (trade.historyIn <= 0) {
    trade.historyIn += MARKET.historyInterval;
    for (const entry of Object.values(trade.market)) {
      entry.history.push(Math.round(entry.demand * 1000) / 1000);
      if (entry.history.length > MARKET.historyPoints) entry.history.splice(0, entry.history.length - MARKET.historyPoints);
    }
  }

  // Volle Listen halten die Uhr an; der nächste Besucher kommt erst, wenn wieder Platz ist.
  if (trade.offers.length < OFFERS.max && (trade.nextOfferIn -= dt) <= 0) {
    const offer = makeOffer(state);
    trade.nextOfferIn = offer ? Math.round(between(state, OFFERS.interval)) : OFFERS.retry;
    if (offer) {
      trade.offers.push(offer);
      emit({ type: 'notice', text: `${offer.merchant} bietet einen Handel an.`, tone: 'neutral', icon: 'ui:trade' });
    }
  }
  if (trade.contracts.length < CONTRACTS.max && (trade.nextContractIn -= dt) <= 0) {
    trade.nextContractIn = Math.round(between(state, CONTRACTS.interval));
    const contract = makeContract(state);
    if (contract) {
      trade.contracts.push(contract);
      emit({ type: 'notice', text: `Neuer Handelsauftrag: ${contract.client}`, tone: 'neutral', icon: 'ui:scroll' });
    }
  }
}
