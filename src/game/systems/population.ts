import { FESTIVAL, HAPPINESS, POPULATION, PRODUCTION } from '../data/balance';
import { BUILDING_MAP } from '../data/buildings';
import { PROFESSION_IDS, PROFESSION_MAP } from '../data/professions';
import type { ActionResult, Building, Cost, GameState, HappinessFactorId, ProfessionId } from '../types';
import { beautyBonus, derived, mod, touch } from '../engine/derived';
import { addEffect } from '../engine/effects';
import { capacity, canAfford, count, drain, missingText, scaleCost, spend } from '../engine/resources';
import { slotsOf } from '../engine/staffing';
import { troopCount } from './military';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const popCap = (state: GameState): number => derived(state).popCap;
export const freeCitizens = (state: GameState): number =>
  Math.max(0, state.population.total - derived(state).assigned - troopCount(state));

// ───────────────────────────── Versorgung ─────────────────────────────

/** Verbrauch der Bevölkerung pro Minute (Brot und Fleisch ersetzen einfache Nahrung). */
export function diet(state: GameState): Cost {
  const need = state.population.total * POPULATION.foodPerMin;
  const out: Cost = {};
  let share = 1;
  for (const res of ['bread', 'meat'] as const) {
    if (state.resources[res] <= capacity(state, res) * POPULATION.luxuryReserve) continue;
    out[res] = (need * POPULATION[res].share) / POPULATION[res].value;
    share -= POPULATION[res].share;
  }
  out.food = need * share;
  out.water = state.population.total * POPULATION.waterPerMin;
  return out;
}

function consume(state: GameState, dt: number): void {
  const pop = state.population;
  const plan = diet(state);
  const ratio = (res: 'food' | 'water') => {
    const need = ((plan[res] ?? 0) * dt) / 60;
    return need <= 0 ? 1 : drain(state, res, need) / need;
  };
  const food = ratio('food'), water = ratio('water');
  for (const res of ['bread', 'meat'] as const) if (plan[res]) drain(state, res, (plan[res] * dt) / 60);
  const k = Math.min(1, dt * POPULATION.smoothing);
  pop.foodSupply += (food - pop.foodSupply) * k;
  pop.waterSupply += (water - pop.waterSupply) * k;
}

// ───────────────────────────── Zufriedenheit ─────────────────────────────

export interface HappinessPart {
  id: HappinessFactorId | 'base' | 'beauty' | 'bonus';
  label: string;
  value: number;
  hint: string;
}

/** Nachvollziehbare Aufschlüsselung der angestrebten Zufriedenheit. */
export function happinessBreakdown(state: GameState): HappinessPart[] {
  const d = derived(state);
  const pop = Math.max(1, state.population.total);
  const { range, factorAge } = HAPPINESS;
  const parts: HappinessPart[] = [{ id: 'base', label: 'Grundstimmung', value: HAPPINESS.base, hint: 'Ausgangswert jeder Siedlung' }];
  const add = (id: HappinessFactorId, label: string, value: number, hint: string) => {
    if (state.age < factorAge[id]) return;
    parts.push({ id, label, value: clamp(value, range[id].min, range[id].max) + mod(state, `happiness.${id}`), hint });
  };
  const lerp = (id: HappinessFactorId, t: number) => range[id].min + (range[id].max - range[id].min) * clamp(t, 0, 1);

  const supply = Math.min(state.population.foodSupply, state.population.waterSupply);
  const plan = diet(state);
  const variety = (plan.bread ? 0.5 : 0) + (plan.meat ? 0.5 : 0);
  // Volle Teller ergeben +4, Brot und Fleisch bringen den Rest bis zum Maximum.
  add('food', 'Nahrung', supply < 0.98 ? range.food.min + (4 - range.food.min) * supply : 4 + variety * (range.food.max - 4),
    supply < 0.98 ? 'Nahrung oder Wasser reichen nicht für alle' : variety < 1 ? 'Brot und Fleisch heben die Stimmung' : 'Abwechslungsreiche Kost');

  const crowd = pop / Math.max(1, d.popCap);
  add('housing', 'Wohnraum', crowd <= 0.9 ? range.housing.max : crowd <= 1 ? range.housing.max * (1 - (crowd - 0.9) * 10) : range.housing.min,
    crowd > 0.9 ? 'Es wird eng, baue weitere Häuser' : 'Genug Platz für alle');
  add('taxes', 'Steuern', HAPPINESS.tax[state.economy.tax], 'Ergibt sich aus dem Steuersatz');
  const securityNeed = pop * HAPPINESS.securityPerPop;
  add('security', 'Sicherheit', lerp('security', d.security / Math.max(1, securityNeed)), 'Wachtürme, Kasernen und Schloss');
  add('religion', 'Glaube', lerp('religion', (d.coverage.religion ?? 0) / pop), 'Kapellen und Kathedrale');
  add('entertainment', 'Unterhaltung', lerp('entertainment', (d.coverage.entertainment ?? 0) / pop), 'Marktplatz und Gasthaus');
  add('health', 'Gesundheit', lerp('health', (d.coverage.health ?? 0) / pop), 'Heilerhäuser');

  const trainingAvg = PROFESSION_IDS.reduce((s, id) => s + state.population.training[id], 0) / PROFESSION_IDS.length;
  const idle = jobless(state) / pop;
  const work = trainingAvg * 1.2 - state.economy.unpaid * 12 - (idle > HAPPINESS.idleShare && pop > 15 ? 3 : 0);
  add('work', 'Arbeit', work, state.economy.unpaid > 0.05 ? 'Löhne werden nicht vollständig gezahlt' : idle > HAPPINESS.idleShare && pop > 15 ? 'Viele freie Bewohner trotz offener Stellen' : 'Ausbildung verbessert die Arbeit');

  const beauty = beautyBonus(state);
  if (beauty > 0) parts.push({ id: 'beauty', label: 'Schönheit', value: beauty, hint: 'Dekorationen im Königreich' });
  const flat = mod(state, 'happiness.flat');
  if (flat !== 0) parts.push({ id: 'bonus', label: 'Besondere Umstände', value: flat, hint: 'Forschung, Feste, Ereignisse und Boni' });
  return parts;
}

/** Freie Bewohner, für die es offene Stellen gibt. Darüber hinaus leben sie von eigenem Handwerk und zahlen nur Steuern. */
export const jobless = (state: GameState): number => Math.min(freeCitizens(state), Math.max(0, derived(state).slots - derived(state).assigned));

export const happinessTarget = (state: GameState): number =>
  clamp(happinessBreakdown(state).reduce((s, p) => s + p.value, 0), 0, 100);

// ───────────────────────────── Wachstum ─────────────────────────────

/** Netto-Bevölkerungsänderung pro Minute. */
export function growthPerMinute(state: GameState): number {
  const pop = state.population;
  const cap = popCap(state);
  const floor = Math.max(POPULATION.minimum, Math.floor(cap * POPULATION.floorShare));
  const starving = Math.min(pop.foodSupply, pop.waterSupply) < POPULATION.declineBelowFood;
  if (pop.total > cap) return -Math.max(1, (pop.total - cap) * 0.2);
  if ((starving || pop.happiness < POPULATION.declineBelowHappiness) && pop.total > floor) {
    return -Math.max(0.5, pop.total * POPULATION.declinePerMin);
  }
  if (pop.total >= cap || starving || pop.happiness < POPULATION.minHappinessForGrowth) return 0;
  const mood = 0.4 + pop.happiness / 80;
  return (POPULATION.growthBase + (cap - pop.total) * POPULATION.growthPerFree + pop.total * POPULATION.growthPerPop) * mood * (1 + mod(state, 'pop.growth'));
}

export function tickPopulation(state: GameState, dt: number): void {
  consume(state, dt);
  const pop = state.population;
  pop.happiness = clamp(pop.happiness + (happinessTarget(state) - pop.happiness) * Math.min(1, dt / 90), 0, 100);

  pop.growthProgress += (growthPerMinute(state) * dt) / 60;
  const whole = Math.trunc(pop.growthProgress);
  if (whole !== 0) {
    pop.growthProgress -= whole;
    changePopulation(state, whole > 0 ? Math.min(whole, Math.max(0, popCap(state) - pop.total)) : whole);
  }
  if (pop.autoAssign && state.time % 10 === 0 && freeCitizens(state) > 0 && derived(state).slots > derived(state).assigned) {
    assignFree(state);
  }
}

/** Ändert die Bevölkerung und entlässt bei Bedarf Arbeiter aus den unwichtigsten Gebäuden. */
export function changePopulation(state: GameState, delta: number): void {
  const pop = state.population;
  const before = pop.total;
  pop.total = Math.max(POPULATION.minimum, pop.total + Math.trunc(delta));
  if (pop.total > before) count(state, 'immigrants', pop.total - before);
  let excess = derived(state).assigned + troopCount(state) - pop.total;
  if (excess > 0) {
    for (const b of [...state.buildings].sort((a, c) => a.priority - c.priority || c.uid - a.uid)) {
      const cut = Math.min(b.workers, excess);
      b.workers -= cut;
      excess -= cut;
      if (excess <= 0) break;
    }
  }
  if (pop.total !== before) touch(state);
}

// ───────────────────────────── Arbeiter ─────────────────────────────

export function setWorkers(state: GameState, uid: number, workers: number): ActionResult {
  const b = derived(state).byUid.get(uid);
  if (!b) return fail('Gebäude nicht gefunden');
  const target = clamp(Math.floor(workers), 0, slotsOf(b));
  if (target - b.workers > freeCitizens(state)) return fail('Keine freien Bewohner');
  b.workers = target;
  touch(state);
  return { ok: true, value: undefined };
}

/** Lebenswichtige Betriebe werden bei gleicher Priorität zuerst besetzt. */
const ESSENTIAL: Partial<Record<Building['type'], number>> = { well: 3, farm: 3, fisher: 3, hunter: 2, lumberjack: 1, market: 1 };

/** Verteilt freie Bewohner reihum; angefangene Gebäude werden gleichmäßig gefüllt. */
export function assignFree(state: GameState): number {
  let free = freeCitizens(state);
  const start = free;
  const open = state.buildings
    .filter((b) => b.level > 0 && !b.paused && slotsOf(b) > b.workers)
    .sort((a, b) => b.priority - a.priority || (ESSENTIAL[b.type] ?? 0) - (ESSENTIAL[a.type] ?? 0) || a.uid - b.uid);
  while (free > 0) {
    let placed = false;
    // Alle Gebäude der jeweils höchsten offenen Rangstufe erhalten abwechselnd Arbeiter.
    const next = open.filter((b) => b.workers < slotsOf(b));
    const top = next[0];
    if (!top) break;
    const rank = (b: Building) => b.priority * 10 + (ESSENTIAL[b.type] ?? 0);
    for (const b of next) {
      if (free <= 0 || rank(b) !== rank(top)) break;
      b.workers++;
      free--;
      placed = true;
    }
    if (!placed) break;
  }
  if (free !== start) touch(state);
  return start - free;
}

/** „Optimieren“: Alle Arbeiter abziehen und nach Priorität und Bedarf neu verteilen. */
export function optimizeWorkers(state: GameState): ActionResult<number> {
  for (const b of state.buildings) b.workers = 0;
  touch(state);
  return { ok: true, value: assignFree(state) };
}

export function setAutoAssign(state: GameState, on: boolean): ActionResult {
  if (on && mod(state, 'feature.autoAssign') <= 0) return fail('Erforsche zuerst „Vogtei“');
  state.population.autoAssign = on;
  return { ok: true, value: undefined };
}

export function workersByProfession(state: GameState): Record<ProfessionId, { assigned: number; slots: number }> {
  const out = Object.fromEntries(PROFESSION_IDS.map((id) => [id, { assigned: 0, slots: 0 }])) as Record<ProfessionId, { assigned: number; slots: number }>;
  for (const b of state.buildings) {
    const workers = BUILDING_MAP[b.type].workers;
    if (!workers || b.level === 0) continue;
    out[workers.profession].assigned += b.workers;
    out[workers.profession].slots += slotsOf(b);
  }
  return out;
}

export const trainingCost = (state: GameState, id: ProfessionId): Cost =>
  scaleCost(PRODUCTION.trainingCost, PRODUCTION.trainingGrowth ** state.population.training[id]);

export function trainProfession(state: GameState, id: ProfessionId): ActionResult {
  if (state.age < Math.max(2, PROFESSION_MAP[id].age)) return fail('Ausbildung gibt es ab dem Mittelalter');
  if (state.population.training[id] >= PRODUCTION.maxTraining) return fail('Meisterstufe erreicht');
  const cost = trainingCost(state, id);
  if (!canAfford(state, cost)) return fail(missingText(state, cost));
  spend(state, cost, 'people');
  state.population.training[id]++;
  count(state, 'trained');
  touch(state);
  return { ok: true, value: undefined };
}

// ───────────────────────────── Feste ─────────────────────────────

export function festivalCost(state: GameState): Cost {
  const pop = Math.max(10, state.population.total);
  const cost: Cost = { gold: Math.ceil(pop * FESTIVAL.goldPerPop), food: Math.ceil(pop * FESTIVAL.foodPerPop) };
  if (state.age >= 2) cost.ale = Math.ceil(pop * FESTIVAL.alePerPop);
  return cost;
}

export function holdFestival(state: GameState): ActionResult {
  if (state.age < 1) return fail('Feste gibt es ab dem Dorfzeitalter');
  if (state.festivalReadyAt > state.time) return fail('Das Volk erholt sich noch vom letzten Fest');
  const cost = festivalCost(state);
  if (!canAfford(state, cost)) return fail(missingText(state, cost));
  spend(state, cost, 'people');
  state.festivalReadyAt = state.time + FESTIVAL.cooldown;
  addEffect(state, 'Volksfest', [{ mod: 'happiness.flat', add: FESTIVAL.happiness }], FESTIVAL.duration);
  count(state, 'festivals');
  return { ok: true, value: undefined };
}
