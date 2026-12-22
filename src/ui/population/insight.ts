/** Reine Lesefunktionen für den Bereich Bevölkerung: Gründe, Zusammensetzung, Versorgung, Ausbildung. */
import { AGES } from '../../game/data/ages';
import { ECONOMY, FESTIVAL, HAPPINESS, POPULATION, PRODUCTION } from '../../game/data/balance';
import { BUILDINGS, BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSIONS, PROFESSION_MAP } from '../../game/data/professions';
import { RESOURCE_MAP } from '../../game/data/resources';
import { derived, mod } from '../../game/engine/derived';
import { collectSources } from '../../game/engine/modifiers';
import { computeRates } from '../../game/engine/rates';
import { canAfford, capacity, exceedsCapacity, missingText } from '../../game/engine/resources';
import { scaled } from '../../game/engine/staffing';
import { wageBill } from '../../game/systems/economy';
import { troopCount } from '../../game/systems/military';
import {
  diet, festivalCost, freeCitizens, growthPerMinute, happinessBreakdown, popCap, trainingCost, workersByProfession, type HappinessPart,
} from '../../game/systems/population';
import type { AgeIndex, BuildingTypeId, Cost, GameState, HappinessFactorId, ModKey, ProfessionId, ResourceId } from '../../game/types';
import { duration, long, rate, short, signedPercent } from '../../utils/format';
import type { FigureKind } from './figures';

export type Verdict = 'good' | 'warn' | 'bad';

export const ageName = (age: number): string => AGES[age]?.name ?? '';
const plural = (n: number, one: string, many: string) => `${long(n)} ${n === 1 ? one : many}`;
export const people = (n: number): string => plural(n, 'Bürger', 'Bürger');
export const places = (n: number): string => plural(n, 'Platz', 'Plätze');

// ───────────────────────────── Einwohner ─────────────────────────────

export interface Composition { total: number; cap: number; workers: number; troops: number; free: number; vacant: number }

export function composition(state: GameState): Composition {
  const { total } = state.population;
  const cap = popCap(state);
  return { total, cap, workers: derived(state).assigned, troops: troopCount(state), free: freeCitizens(state), vacant: Math.max(0, cap - total) };
}

const IDLE: readonly FigureKind[] = ['citizen', 'citizen2', 'child', 'citizen3'];

/** Wählt bis zu `count` Figuren, die die Zusammensetzung des Volkes im Kleinen abbilden (größte Reste, jede Gruppe mindestens einmal). */
export function crowd(state: GameState, count: number): FigureKind[] {
  const groups: { kind: FigureKind | 'idle'; n: number }[] = [
    ...Object.entries(workersByProfession(state)).map(([id, w]) => ({ kind: id as ProfessionId, n: w.assigned })),
    { kind: 'troop' as const, n: troopCount(state) },
    { kind: 'idle' as const, n: freeCitizens(state) },
  ].filter((g) => g.n > 0);
  const total = groups.reduce((s, g) => s + g.n, 0);
  const seats = Math.min(count, total);
  const taken = groups.map((g) => ({ ...g, got: seats >= groups.length ? 1 : 0 }));
  for (let left = seats - taken.reduce((s, g) => s + g.got, 0); left > 0; left--) {
    // Die am stärksten unterrepräsentierte Gruppe bekommt den nächsten Platz.
    taken.reduce((best, g) => (g.n / (g.got + 1) > best.n / (best.got + 1) ? g : best)).got++;
  }
  const out: FigureKind[] = [];
  // Reihum einsortieren, damit sich gleiche Berufe über den Platz verteilen.
  for (let round = 0; out.length < seats; round++) {
    for (const g of taken) if (g.got > round) out.push(g.kind === 'idle' ? IDLE[round % IDLE.length]! : g.kind);
  }
  return out;
}

// ───────────────────────────── Wachstum ─────────────────────────────

export interface Reason { id: 'housing' | 'food' | 'mood' | 'bonus'; verdict: Verdict; title: string; text: string }
export interface Growth { perMinute: number; headline: string; reasons: Reason[]; /** Sekunden bis zum nächsten Zu- oder Wegzug. */ next: number | null }

export function growth(state: GameState): Growth {
  const pop = state.population;
  const cap = popCap(state);
  const perMinute = growthPerMinute(state);
  const free = cap - pop.total;
  const supply = Math.min(pop.foodSupply, pop.waterSupply);
  const lack = pop.foodSupply <= pop.waterSupply ? 'Nahrung' : 'Wasser';
  const happy = pop.happiness;
  const reasons: Reason[] = [
    free < 0 ? { id: 'housing', verdict: 'bad', title: 'Wohnraum', text: `${people(-free)} ohne Dach über dem Kopf ziehen fort` }
      : free === 0 ? { id: 'housing', verdict: 'bad', title: 'Wohnraum', text: 'Alle Häuser sind voll' }
        : { id: 'housing', verdict: pop.total / cap > 0.9 ? 'warn' : 'good', title: 'Wohnraum', text: `${places(free)} frei${pop.total / cap > 0.9 ? ', bald wird es eng' : ''}` },
    supply < POPULATION.declineBelowFood ? { id: 'food', verdict: 'bad', title: 'Versorgung', text: `${lack} fehlt, Bürger verlassen das Reich` }
      : supply < 0.98 ? { id: 'food', verdict: 'warn', title: 'Versorgung', text: `${lack} deckt nur ${Math.floor(supply * 100)} % des Bedarfs` }
        : { id: 'food', verdict: 'good', title: 'Versorgung', text: 'Alle werden satt' },
    happy < POPULATION.declineBelowHappiness ? { id: 'mood', verdict: 'bad', title: 'Zufriedenheit', text: `Unter ${POPULATION.declineBelowHappiness} ziehen Bürger fort` }
      : happy < POPULATION.minHappinessForGrowth ? { id: 'mood', verdict: 'bad', title: 'Zufriedenheit', text: `Unter ${POPULATION.minHappinessForGrowth} zieht niemand zu` }
        : { id: 'mood', verdict: happy < 48 ? 'warn' : 'good', title: 'Zufriedenheit', text: `${signedPercent(growthMood(happy) - 1)} Zuzug` },
  ];
  const bonus = mod(state, 'pop.growth');
  if (bonus !== 0) reasons.push({ id: 'bonus', verdict: bonus > 0 ? 'good' : 'warn', title: 'Boni', text: `${signedPercent(bonus)} Zuzug` });
  const left = perMinute > 0 ? 1 - pop.growthProgress : 1 + pop.growthProgress;
  return {
    perMinute, reasons,
    headline: perMinute > 0 ? 'Neue Bürger ziehen zu' : perMinute < 0 ? 'Bürger ziehen fort' : 'Niemand zieht zu',
    next: perMinute === 0 ? null : (Math.max(0, left) / Math.abs(perMinute)) * 60,
  };
}

/** Anteil der Zufriedenheit am Zuzug, wie in growthPerMinute verrechnet. */
export const growthMood = (happiness: number): number => 0.4 + happiness / 80;

// ───────────────────────────── Stimmung ─────────────────────────────

export function mood(value: number): { name: string; icon: string; verdict: Verdict } {
  if (value < POPULATION.declineBelowHappiness) return { name: 'Aufruhr', icon: 'ui:sad', verdict: 'bad' };
  if (value < POPULATION.minHappinessForGrowth) return { name: 'Unmut', icon: 'ui:sad', verdict: 'bad' };
  if (value < 48) return { name: 'Murren', icon: 'ui:neutral', verdict: 'warn' };
  if (value < 62) return { name: 'Gelassen', icon: 'ui:neutral', verdict: 'good' };
  if (value < 80) return { name: 'Frohsinn', icon: 'ui:happy', verdict: 'good' };
  return { name: 'Jubel', icon: 'ui:happy', verdict: 'good' };
}

export interface Factor extends HappinessPart { id: HappinessFactorId; min: number; max: number }

/** Die aktiven Ansprüche des Volkes samt erreichbarem Bereich (inklusive Boni auf den Faktor). */
export function factors(state: GameState, parts: HappinessPart[] = happinessBreakdown(state)): Factor[] {
  return parts.flatMap((p) => {
    if (!(p.id in HAPPINESS.range)) return [];
    const id = p.id as HappinessFactorId;
    const bonus = mod(state, `happiness.${id}`);
    return [{ ...p, id, min: HAPPINESS.range[id].min + bonus, max: HAPPINESS.range[id].max + bonus }];
  });
}

/** Ansprüche, die erst spätere Zeitalter mitbringen. */
export const futureFactors = (state: GameState): { id: HappinessFactorId; age: AgeIndex }[] =>
  (Object.entries(HAPPINESS.factorAge) as [HappinessFactorId, AgeIndex][]).filter(([, age]) => age > state.age).map(([id, age]) => ({ id, age }));

/** Einzelne Quellen eines flachen Bonus, größte zuerst; gleichnamige sind zusammengefasst. */
export function bonusSources(state: GameState, key: ModKey): { name: string; value: number }[] {
  const sums = new Map<string, number>();
  for (const source of collectSources(state)) for (const e of source.effects) if (e.mod === key) sums.set(source.name, (sums.get(source.name) ?? 0) + e.add * source.scale);
  return [...sums].map(([name, value]) => ({ name, value })).filter((s) => Math.abs(s.value) >= 0.005).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

/** Worin sich die Zufriedenheit bezahlt macht. */
export function moodEffects(happiness: number): { icon: string; label: string; value: string; tone: 'good' | 'bad' | undefined }[] {
  const work = PRODUCTION.happinessMin + PRODUCTION.happinessSpan * (happiness / 100) - 1;
  const arrivals = happiness < POPULATION.minHappinessForGrowth ? null : growthMood(happiness) - 1;
  const tone = (v: number) => (v > 0.004 ? 'good' as const : v < -0.004 ? 'bad' as const : undefined);
  return [
    { icon: 'ui:hammer', label: 'Arbeitstempo aller Betriebe', value: signedPercent(work), tone: tone(work) },
    { icon: 'res:gold', label: 'Steuereinnahmen', value: signedPercent(work), tone: tone(work) },
    { icon: 'ui:population', label: 'Zuzug', value: arrivals === null ? 'gestoppt' : signedPercent(arrivals), tone: arrivals === null ? 'bad' : tone(arrivals) },
  ];
}

/** Zufriedenheit in `seconds` Sekunden, falls sich an den Umständen nichts ändert (Angleichung wie in tickPopulation). */
export const moodAfter = (now: number, target: number, seconds: number): number => target + (now - target) * (1 - 1 / 90) ** Math.max(0, seconds);

// ───────────────────────────── Versorgung ─────────────────────────────

export interface Meal { res: ResourceId; perMinute: number; /** Anteil an der Mahlzeit; Wasser zählt gesondert. */ share: number | null; note: string; verdict: Verdict | 'off' }

export function meals(state: GameState): Meal[] {
  const plan = diet(state);
  const rates = computeRates(state);
  const stock = (res: ResourceId): Pick<Meal, 'note' | 'verdict'> => {
    const { net } = rates[res];
    if (state.resources[res] < 1 && net < 0.05) return { note: 'Vorrat leer', verdict: 'bad' };
    if (state.resources[res] >= capacity(state, res) - 0.5) return { note: 'Lager voll', verdict: 'good' };
    if (net < -0.05) {
      const left = (state.resources[res] / -net) * 60;
      return { note: `Vorrat reicht ${duration(left)}`, verdict: left < 600 ? 'bad' : 'warn' };
    }
    return { note: net > 0.05 ? `Vorrat wächst ${rate(net)}/min` : 'Vorrat bleibt gleich', verdict: 'good' };
  };
  const luxury = (res: 'bread' | 'meat'): Meal => {
    const { share } = POPULATION[res];
    if (plan[res]) return { res, perMinute: plan[res], share, ...stock(res) };
    const { age } = RESOURCE_MAP[res];
    const need = Math.floor(capacity(state, res) * POPULATION.luxuryReserve) + 1;
    return { res, perMinute: 0, share: 0, verdict: 'off', note: state.age < age ? `Ab: ${ageName(age)}` : `Kommt auf den Tisch ab ${short(need)} im Lager` };
  };
  const extra = (plan.bread ? POPULATION.bread.share : 0) + (plan.meat ? POPULATION.meat.share : 0);
  return [
    { res: 'food', perMinute: plan.food ?? 0, share: 1 - extra, ...stock('food') },
    { res: 'water', perMinute: plan.water ?? 0, share: null, ...stock('water') },
    luxury('bread'), luxury('meat'),
  ];
}

// ───────────────────────────── Wohnraum ─────────────────────────────

export interface Homes { type: BuildingTypeId; name: string; count: number; capacity: number; pending: number }

export function homes(state: GameState): { list: Homes[]; base: number; bonus: number; pending: number } {
  const map = new Map<BuildingTypeId, Homes>();
  let base = 0, pending = 0;
  for (const b of state.buildings) {
    const def = BUILDING_MAP[b.type];
    if (!def.housing) continue;
    const entry = map.get(b.type) ?? { type: b.type, name: def.name, count: 0, capacity: 0, pending: 0 };
    const now = scaled(def.housing, b.level);
    if (b.level > 0) entry.count++;
    entry.capacity += now;
    base += now;
    if (b.buildLeft > 0) {
      const gain = scaled(def.housing, b.level + 1) - now;
      entry.pending += gain;
      pending += gain;
    }
    map.set(b.type, entry);
  }
  return { list: [...map.values()].sort((a, b) => b.capacity - a.capacity), base, bonus: popCap(state) - Math.floor(base), pending };
}

// ───────────────────────────── Feste ─────────────────────────────

export interface Festival { cost: Cost; blocker: string | null; /** Restzeit des laufenden Fests. */ active: number; cooldown: number }

export function festival(state: GameState): Festival {
  const cost = festivalCost(state);
  const cooldown = Math.max(0, state.festivalReadyAt - state.time);
  const active = Math.max(0, cooldown - (FESTIVAL.cooldown - FESTIVAL.duration));
  const blocker = state.age < 1 ? `Feste gibt es ab: ${ageName(1)}`
    : active > 0 ? `Das Fest läuft noch ${duration(active)}`
      : cooldown > 0 ? `Nächstes Fest in ${duration(cooldown)}`
        : canAfford(state, cost) ? null
          : exceedsCapacity(state, cost).length > 0 ? `Lager zu klein: ${exceedsCapacity(state, cost).map((r) => RESOURCE_MAP[r].name).join(', ')}` : missingText(state, cost);
  return { cost, blocker, active, cooldown };
}

// ───────────────────────────── Berufe ─────────────────────────────

/** Gebäudearten je Beruf in der Reihenfolge der Baudaten. */
export const EMPLOYERS: Record<ProfessionId, BuildingTypeId[]> = Object.fromEntries(
  PROFESSIONS.map((p) => [p.id, BUILDINGS.filter((b) => b.workers?.profession === p.id).map((b) => b.id)]),
) as Record<ProfessionId, BuildingTypeId[]>;

const trainingAge = (id: ProfessionId): number => Math.max(2, PROFESSION_MAP[id].age);

/** Gleiche Prüfung wie trainProfession, aber ohne etwas zu verändern. */
export function trainingBlocker(state: GameState, id: ProfessionId): string | null {
  if (state.age < trainingAge(id)) return `Ausbildung gibt es ab: ${ageName(trainingAge(id))}`;
  if (state.population.training[id] >= PRODUCTION.maxTraining) return 'Meisterstufe erreicht';
  const cost = trainingCost(state, id);
  if (canAfford(state, cost)) return null;
  const small = exceedsCapacity(state, cost);
  return small.length > 0 ? `Lager zu klein: ${small.map((r) => RESOURCE_MAP[r].name).join(', ')}` : missingText(state, cost);
}

/** Stellt der Beruf in mindestens einem seiner Betriebe Waren her? Nur dann wirkt Ausbildung aufs Arbeitstempo. */
const makesGoods = (id: ProfessionId): boolean => EMPLOYERS[id].some((type) => BUILDING_MAP[type].recipes);

/** Vergleicht den Zustand vor und nach der nächsten Stufe, ohne ihn zu verändern. */
export function trainingPreview(state: GameState, id: ProfessionId): { speed: number; mood: number; wages: number } {
  const next: GameState = {
    ...state, population: { ...state.population, training: { ...state.population.training, [id]: state.population.training[id] + 1 } },
  };
  // Ungekappt vergleichen: Auch bei vollen 100 Punkten ist die Stufe eine Reserve wert.
  const sum = (st: GameState) => happinessBreakdown(st).reduce((total, p) => total + p.value, 0);
  return { speed: makesGoods(id) ? PRODUCTION.trainingBonus : 0, mood: sum(next) - sum(state), wages: wageBill(next) - wageBill(state) };
}

/** Bonus auf das Arbeitstempo aus Ausbildung und Forschung; null, wenn der Beruf nichts herstellt. */
export const professionBonus = (state: GameState, id: ProfessionId): number | null =>
  (makesGoods(id) ? state.population.training[id] * PRODUCTION.trainingBonus + mod(state, `profession.${id}`) + mod(state, 'worker.efficiency') : null);

/** Lohn je Arbeiter und Minute; 0, solange noch niemand Lohn verlangt. */
export function wagePerWorker(state: GameState, id: ProfessionId): number {
  if (state.age < ECONOMY.wagesFromAge) return 0;
  // Die Lohnsumme ist linear in den Köpfen: ein einzelner gedachter Arbeiter liefert den Satz.
  const type = EMPLOYERS[id][0]!;
  const sample = state.buildings.find((b) => b.type === type) ?? state.buildings[0]!;
  return wageBill({ ...state, buildings: [{ ...sample, type, workers: 1 }] });
}

// ───────────────────────────── Stimmen des Volkes ─────────────────────────────

const VOICES: Record<HappinessFactorId, readonly [string, string]> = {
  food: ['Mein Magen knurrt lauter als der Hofhund.', 'Immer nur Brei … ein Stück Fleisch wäre fein.'],
  housing: ['Wir schlafen zu fünft in einem Bett!', 'Mein Vetter käme gern, aber es ist kein Bett frei.'],
  taxes: ['Der Steuereintreiber kennt meinen Vornamen.', 'Am Ende des Monats bleibt mir nur ein Knopf.'],
  security: ['Nachts höre ich Schritte im Wald.', 'Ein Wachturm mehr, und ich schliefe ruhiger.'],
  religion: ['Wo soll man hier in Ruhe beten?', 'Ein Gebet täte uns allen gut.'],
  entertainment: ['Nach Feierabend ist hier nichts los.', 'Warum wird hier so selten gesungen?'],
  health: ['Mein Husten hört gar nicht mehr auf.', 'Wer pflegt uns, wenn wir krank werden?'],
  work: ['Ich würde ja arbeiten, wenn man mich ließe.', 'Ein Meister, der uns etwas beibringt, das wäre was!'],
};
const CONTENT = ['Hier lässt es sich gut leben.', 'So könnte es immer bleiben!', 'Ich habe meiner Schwester geschrieben, sie soll herziehen.', 'Heute hat sogar mein Nachbar gelächelt!'] as const;
const FEAST = ['Noch ein Tanz!', 'Ein Hoch auf unser Reich!', 'Wer hat meinen Krug gesehen?'] as const;

/** Was eine angetippte Figur sagt: meist der drückendste Wunsch, bei guter Stimmung ein Lob. */
export function voice(state: GameState, seed: number): string {
  if (festival(state).active > 0) return FEAST[seed % FEAST.length]!;
  const wishes = factors(state).map((f) => ({ id: f.id, gap: (f.max - f.value) / (f.max - f.min) })).filter((f) => f.gap > 0.3).sort((a, b) => b.gap - a.gap);
  if (wishes.length === 0 || (state.population.happiness >= 62 && seed % 3 === 0)) return CONTENT[seed % CONTENT.length]!;
  return VOICES[wishes[seed % Math.min(3, wishes.length)]!.id][seed % 2]!;
}
