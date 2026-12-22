import { ECONOMY } from '../data/balance';
import { RESOURCE_MAP } from '../data/resources';
import type { Cost, GameState, GoldReason, ResourceId } from '../types';
import { derived } from './derived';

/** Toleranz gegen Fließkomma-Reste. */
const EPS = 1e-6;

export const entries = (cost: Cost): [ResourceId, number][] => Object.entries(cost) as [ResourceId, number][];

export const capacity = (state: GameState, res: ResourceId): number => derived(state).capacity[res];
export const freeSpace = (state: GameState, res: ResourceId): number => Math.max(0, capacity(state, res) - state.resources[res]);

export const canAfford = (state: GameState, cost: Cost): boolean =>
  entries(cost).every(([res, amount]) => state.resources[res] + EPS >= amount);

/** Fehlmengen; leer, wenn bezahlbar. */
export function missing(state: GameState, cost: Cost): [ResourceId, number][] {
  return entries(cost)
    .filter(([res, amount]) => state.resources[res] + EPS < amount)
    .map(([res, amount]) => [res, amount - state.resources[res]]);
}

/** Kosten, die selbst volle Lager nicht decken können. */
export const exceedsCapacity = (state: GameState, cost: Cost): ResourceId[] =>
  entries(cost).filter(([res, amount]) => amount > capacity(state, res)).map(([res]) => res);

/** Fehlende Ware, die auch bei vollem Lager nicht reichen würde: Warten hilft nicht, nur mehr Lagerraum. */
export const storageLimit = (state: GameState, cost: Cost): ResourceId | null =>
  missing(state, cost).find(([res]) => (cost[res] ?? 0) > capacity(state, res))?.[0] ?? null;

/** Begründung, warum Kosten nicht bezahlbar sind. */
export function missingText(state: GameState, cost: Cost): string {
  const small = storageLimit(state, cost);
  if (small) {
    const room = `${Math.floor(capacity(state, small)).toLocaleString('de-DE')} ${RESOURCE_MAP[small].name}`;
    return small === 'gold' ? `Deine Schatzkammer fasst nur ${room}. Erweitere sie zuerst.` : `Dein Lager fasst nur ${room}. Erweitere es zuerst.`;
  }
  const list = missing(state, cost).map(([res]) => RESOURCE_MAP[res].name);
  return `Es fehlt: ${list.join(', ')}`;
}

/** Schreibt eine Goldbewegung ins Kassenbuch: Einnahme bei positiver, Ausgabe bei negativer Menge. */
export function bookGold(state: GameState, reason: GoldReason, amount: number): void {
  if (!amount) return;
  const { goldBook } = state.economy;
  const at = Math.floor(state.time / ECONOMY.bookPage);
  let page = goldBook[goldBook.length - 1];
  if (page?.at !== at) {
    goldBook.push((page = { at, income: {}, expense: {} }));
    while ((goldBook[0]?.at ?? at) <= at - ECONOMY.bookPages) goldBook.shift();
  }
  const side = amount > 0 ? page.income : page.expense;
  side[reason] = (side[reason] ?? 0) + Math.abs(amount);
}

/** Bucht Kosten atomar ab: entweder alles oder nichts. `reason` ordnet Gold im Kassenbuch zu. */
export function spend(state: GameState, cost: Cost, reason: GoldReason = 'other'): boolean {
  if (!canAfford(state, cost)) return false;
  for (const [res, amount] of entries(cost)) {
    if (!(amount >= 0) || !Number.isFinite(amount)) throw new Error(`Ungültiger Kostenwert für ${res}: ${amount}`);
    state.resources[res] = Math.max(0, state.resources[res] - amount);
    count(state, `spent.${res}`, amount);
    if (res === 'gold') bookGold(state, reason, -amount);
  }
  return true;
}

/**
 * Bucht einen Zugang und beachtet die Lagerkapazität. Gibt die eingelagerte Menge zurück.
 * `reason` ordnet Gold im Kassenbuch zu; null, wenn der Aufrufer selbst Buch führt.
 */
export function gain(state: GameState, res: ResourceId, amount: number, reason: GoldReason | null = 'other'): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  // Bereits überfüllte Lager (z. B. nach Abriss) verlieren nichts, nehmen aber auch nichts auf.
  const stored = Math.min(amount, freeSpace(state, res));
  state.resources[res] += stored;
  state.seen[res] = true;
  if (res === 'gold' && reason) bookGold(state, reason, stored);
  return stored;
}

/** Gutschrift einer ganzen Kostenliste; gibt die tatsächlich eingelagerten Mengen zurück. */
export function gainAll(state: GameState, items: Cost, reason: GoldReason = 'other'): Cost {
  const stored: Cost = {};
  for (const [res, amount] of entries(items)) stored[res] = gain(state, res, amount, reason);
  return stored;
}

/** Entnimmt bis zu `amount` und gibt die tatsächlich entnommene Menge zurück; `reason` wie bei `gain`. */
export function drain(state: GameState, res: ResourceId, amount: number, reason: GoldReason | null = 'other'): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const taken = Math.min(amount, state.resources[res]);
  state.resources[res] = Math.max(0, state.resources[res] - taken);
  if (res === 'gold' && reason) bookGold(state, reason, -taken);
  return taken;
}

export function count(state: GameState, name: string, amount = 1): void {
  state.counters[name] = (state.counters[name] ?? 0) + amount;
}

export const counter = (state: GameState, name: string): number => state.counters[name] ?? 0;

export function scaleCost(cost: Cost, factor: number): Cost {
  const out: Cost = {};
  for (const [res, amount] of entries(cost)) out[res] = niceCeil(amount * factor);
  return out;
}

/** Rundet auf gut lesbare Werte (2–3 signifikante Stellen). */
export function niceCeil(value: number): number {
  if (value <= 0) return 0;
  if (value < 20) return Math.ceil(value - EPS);
  const magnitude = 10 ** (Math.floor(Math.log10(value)) - 1);
  const step = Math.max(1, magnitude / 2);
  return Math.ceil(value / step - EPS) * step;
}

/** Goldwert einer Kostenliste nach Basiswerten. */
export const costValue = (cost: Cost): number =>
  entries(cost).reduce((sum, [res, amount]) => sum + RESOURCE_MAP[res].baseValue * amount, 0);
