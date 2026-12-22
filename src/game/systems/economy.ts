import { ECONOMY, PRODUCTION } from '../data/balance';
import { BUILDING_MAP } from '../data/buildings';
import { PROFESSION_MAP } from '../data/professions';
import type { ActionResult, GameState, TaxLevel } from '../types';
import { derived, mod } from '../engine/derived';
import { bookGold, count, drain, gain } from '../engine/resources';
import { militaryUpkeepPerMinute } from './military';

export interface GoldFlow {
  income: number;
  expenses: number;
  net: number;
  parts: { id: 'taxes' | 'buildings' | 'wages' | 'upkeep' | 'military'; label: string; perMinute: number }[];
}

export function taxIncome(state: GameState, tax: TaxLevel = state.economy.tax): number {
  const mood = PRODUCTION.happinessMin + PRODUCTION.happinessSpan * (state.population.happiness / 100);
  return state.population.total * ECONOMY.taxPerPop * (ECONOMY.taxMultiplier[tax] ?? 1) * mood * (1 + mod(state, 'tax.income'));
}

export function wageBill(state: GameState): number {
  if (state.age < ECONOMY.wagesFromAge) return 0;
  let sum = 0;
  for (const b of state.buildings) {
    const profession = BUILDING_MAP[b.type].workers?.profession;
    if (profession && b.workers > 0) sum += b.workers * PROFESSION_MAP[profession].wage * (1 + 0.05 * state.population.training[profession]);
  }
  return sum * Math.max(0.2, 1 + mod(state, 'wages'));
}

/** Regelmäßige Goldflüsse pro Minute (ohne Handel und Einmalzahlungen). */
export function goldFlow(state: GameState): GoldFlow {
  const d = derived(state);
  const parts: GoldFlow['parts'] = [
    { id: 'taxes', label: 'Steuern', perMinute: taxIncome(state) },
    { id: 'buildings', label: 'Gebäudeerträge', perMinute: d.goldIncome * (1 + mod(state, 'prod.res.gold')) },
    { id: 'wages', label: 'Löhne', perMinute: -wageBill(state) },
    { id: 'upkeep', label: 'Unterhalt', perMinute: state.age < ECONOMY.wagesFromAge ? 0 : -d.upkeep * Math.max(0.2, 1 + mod(state, 'upkeep')) },
    { id: 'military', label: 'Militär', perMinute: -militaryUpkeepPerMinute(state) },
  ];
  const income = parts.reduce((s, p) => s + Math.max(0, p.perMinute), 0);
  const expenses = parts.reduce((s, p) => s - Math.min(0, p.perMinute), 0);
  return { income, expenses, net: income - expenses, parts };
}

export function tickEconomy(state: GameState, dt: number): void {
  const flow = goldFlow(state);
  const income = (flow.income * dt) / 60;
  const due = (flow.expenses * dt) / 60;
  // Einnahmen und Ausgaben werden saldiert, damit volle Schatzkammern die Löhne nicht verfälschen.
  let paid = 1, received = 1;
  if (income >= due) {
    // Was bei voller Schatzkammer verfällt, gilt nicht als eingenommen.
    if (income > 0) received = (due + gain(state, 'gold', income - due, null)) / income;
  } else {
    const gap = due - income;
    paid = due > 0 ? (income + drain(state, 'gold', gap, null)) / due : 1;
  }
  for (const p of flow.parts) bookGold(state, p.id, ((p.perMinute * dt) / 60) * (p.perMinute > 0 ? received : paid));
  count(state, 'taxes', ((flow.parts[0]?.perMinute ?? 0) * dt) / 60);
  state.economy.unpaid += (1 - paid - state.economy.unpaid) * Math.min(1, dt / 45);
  if (state.economy.unpaid < 1e-4) state.economy.unpaid = 0;

  if (state.time % 60 === 0) {
    state.economy.goldHistory.push(Math.round(state.resources.gold));
    if (state.economy.goldHistory.length > ECONOMY.historyMinutes) state.economy.goldHistory.shift();
  }
}

export function setTax(state: GameState, tax: TaxLevel): ActionResult {
  if (![0, 1, 2, 3, 4].includes(tax)) return { ok: false, error: 'Ungültiger Steuersatz' };
  state.economy.tax = tax;
  return { ok: true, value: undefined };
}
