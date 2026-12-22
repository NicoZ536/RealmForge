import { EVENT } from '../data/balance-world';
import { EVENT_MAP, EVENTS } from '../data/events';
import { KINGDOM_IDS, KINGDOM_MAP } from '../data/kingdoms';
import { RESOURCE_MAP } from '../data/resources';
import type { ActionResult, Cost, Effect, EventChoice, EventDef, EventOutcome, EventState, GameState, KingdomId } from '../types';
import { mod } from '../engine/derived';
import { addEffect, addLog, minutesOf, nextId } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, capacity, count, drain, entries, gain, missingText, niceCeil, spend } from '../engine/resources';
import { pick, pickWeighted, randomFrom, randomInt } from '../engine/rng';
import { emit } from '../engine/signals';
import { changeRelation } from './diplomacy';
import { changePopulation, popCap } from './population';
import { grantXp } from './progression';
import { shiftMarket } from './trade';

export const initialEvents = (): EventState => ({ pending: [], nextIn: EVENT.firstDelay, recent: [] });

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// ───────────────────────────── Auswahl ─────────────────────────────

const discoveredKingdoms = (state: GameState): KingdomId[] => KINGDOM_IDS.filter((id) => state.kingdoms[id].discovered);

/** Ereignisse mit Beziehungsfolgen brauchen ein bekanntes Gegenüber. */
function hasPartner(state: GameState, def: EventDef): boolean {
  return def.choices.every((c) => [...c.outcomes, ...(c.failOutcomes ?? [])].every((o) =>
    o.kind !== 'relation' || (o.kingdom === 'random' ? discoveredKingdoms(state).length > 0 : state.kingdoms[o.kingdom].discovered)));
}

export function isEligible(state: GameState, def: EventDef): boolean {
  if (state.age < def.age || (def.maxAge !== undefined && state.age > def.maxAge)) return false;
  if (def.region && state.regions[def.region].status !== 'claimed') return false;
  if (state.events.pending.some((p) => p.event === def.id)) return false;
  return hasPartner(state, def) && unmetRequirements(state, def.requires).length === 0;
}

/** Glück verschiebt die Gewichte zugunsten guter Ereignisse. */
export function eventWeight(state: GameState, def: EventDef): number {
  const luck = mod(state, 'event.luck');
  const factor = def.tone === 'good' ? 1 + luck : def.tone === 'bad' ? 1 - luck : 1;
  return def.weight * Math.max(0.2, factor);
}

/** Zieht das nächste Ereignis; zuletzt gesehene werden übersprungen, solange genug Auswahl bleibt. */
export function chooseEvent(state: GameState): EventDef | null {
  const eligible = EVENTS.filter((e) => isEligible(state, e));
  const blocked = state.events.recent.slice(0, Math.min(EVENT.recentLimit, Math.floor(eligible.length * EVENT.recentShare)));
  return pickWeighted(state, eligible.filter((e) => !blocked.includes(e.id)), (e) => eventWeight(state, e));
}

export function tickEvents(state: GameState, dt: number): void {
  const { events } = state;
  // Unbekannte Einträge (etwa aus älteren Spielständen) blockieren die Liste nicht.
  if (events.pending.some((p) => !EVENT_MAP[p.event])) events.pending = events.pending.filter((p) => EVENT_MAP[p.event]);
  if (events.pending.length >= EVENT.maxPending) return;
  events.nextIn -= dt;
  if (events.nextIn > 0) return;
  events.nextIn = randomInt(state, EVENT.interval[0], EVENT.interval[1]);
  const def = chooseEvent(state);
  if (def) spawnEvent(state, def.id);
}

/** Legt ein Ereignis in die Liste offener Entscheidungen und gibt seine uid zurück. */
export function spawnEvent(state: GameState, id: string): number | null {
  if (!EVENT_MAP[id]) return null;
  const uid = nextId(state);
  state.events.pending.push({ uid, event: id, at: state.time });
  state.events.recent = [id, ...state.events.recent.filter((r) => r !== id)].slice(0, EVENT.recentLimit);
  emit({ type: 'event', uid });
  return uid;
}

// ───────────────────────────── Mengen ─────────────────────────────

const ageFactor = (state: GameState, def: EventDef): number => EVENT.ageScale ** Math.max(0, state.age - def.age);

/** Kosten einer Wahl, an Zeitalter und Lagergröße angepasst. */
export function choiceCost(state: GameState, def: EventDef, choice: EventChoice): Cost {
  const out: Cost = {};
  for (const [res, amount] of entries(choice.cost ?? {})) {
    const limit = Math.max(1, Math.floor(capacity(state, res) * EVENT.costCapacityShare));
    out[res] = Math.min(limit, niceCeil(amount * ageFactor(state, def)));
  }
  return out;
}

type ResourceOutcome = Extract<EventOutcome, { kind: 'resource' }>;

/**
 * Menge einer Ressourcenfolge (negativ = Verlust): der größere Wert aus Produktionsminuten,
 * altersgerechter Festmenge und Anteil am Bestand. Verluste sind auf einen Bruchteil des Bestands begrenzt.
 */
export function outcomeAmount(state: GameState, def: EventDef, o: ResourceOutcome): number {
  const stock = state.resources[o.res];
  const parts = [o.minutes ?? 0, o.amount ?? 0, o.percent ?? 0];
  const size = Math.max(
    o.minutes ? minutesOf(state, o.res, Math.abs(o.minutes)) : 0,
    Math.abs(o.amount ?? 0) * ageFactor(state, def),
    Math.abs(o.percent ?? 0) * stock,
  );
  if (parts.some((p) => p < 0)) return -Math.floor(Math.min(size, stock * EVENT.maxLossShare));
  return Math.round(Math.min(size, capacity(state, o.res) * 0.5));
}

// ───────────────────────────── Folgen ─────────────────────────────

export interface EventGain {
  icon: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
  /** Bei zeitlich begrenzten Wirkungen: Modifikatoren und Dauer in Sekunden für die Detailanzeige. */
  effects?: readonly Effect[];
  duration?: number;
}

const signed = (n: number): string => `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n)).toLocaleString('de-DE')}`;
const toneOf = (n: number): EventGain['tone'] => (n > 0 ? 'good' : n < 0 ? 'bad' : 'neutral');
const minutesText = (seconds: number): string => `${Math.round(seconds / 60)} Min.`;
const relationAmount = (state: GameState, amount: number): number =>
  amount > 0 ? Math.round(amount * Math.max(0.2, 1 + mod(state, 'diplomacy.gain'))) : amount;

function peopleAmount(state: GameState, def: EventDef, amount: number): number {
  const scaled = Math.round(amount * EVENT.popScale ** Math.max(0, state.age - def.age));
  return amount > 0 ? Math.min(scaled, Math.max(0, popCap(state) - state.population.total)) : Math.max(scaled, -Math.floor(state.population.total * 0.05));
}

const noRoom = (amount: number): EventGain | null =>
  (amount > 0 ? { icon: 'ui:population', text: 'Kein freier Wohnraum für Neuankömmlinge', tone: 'neutral' } : null);

/** Beschreibt eine Folge, ohne den Zustand zu ändern (für die Vorschau). */
function describe(state: GameState, def: EventDef, o: EventOutcome): EventGain | null {
  switch (o.kind) {
    case 'resource': {
      const n = outcomeAmount(state, def, o);
      return n === 0 ? null : { icon: `res:${o.res}`, text: `${signed(n)} ${RESOURCE_MAP[o.res].name}`, tone: toneOf(n) };
    }
    case 'effect': {
      const sum = o.effects.reduce((s, e) => s + (['wages', 'upkeep', 'build.cost', 'research.cost', 'military.upkeep', 'input.all'].includes(e.mod) ? -e.add : e.add), 0);
      return { icon: 'ui:time', text: `${o.name} (${minutesText(o.duration)})`, tone: toneOf(sum), effects: o.effects, duration: o.duration };
    }
    case 'population': {
      const n = peopleAmount(state, def, o.amount);
      return n === 0 ? noRoom(o.amount) : { icon: 'ui:population', text: `${signed(n)} Bewohner`, tone: toneOf(n) };
    }
    case 'happiness':
      return { icon: 'ui:happiness', text: `${signed(o.amount)} Zufriedenheit (${minutesText(EVENT.moodDuration)})`, tone: toneOf(o.amount) };
    case 'xp':
      return { icon: 'ui:level', text: `${signed(o.amount * ageFactor(state, def))} Erfahrung`, tone: 'good' };
    case 'relation': {
      const n = relationAmount(state, o.amount);
      return { icon: 'ui:treaty', text: `${signed(n)} Beziehung zu ${o.kingdom === 'random' ? 'einem Nachbarreich' : KINGDOM_MAP[o.kingdom].name}`, tone: toneOf(n) };
    }
    case 'marketShift':
      return { icon: `res:${o.res}`, text: `${RESOURCE_MAP[o.res].name}: Preis ${o.demand >= 1 ? 'steigt' : 'fällt'}`, tone: 'neutral' };
    case 'counter':
      return null;
  }
}

/** Führt eine Folge aus und meldet, was tatsächlich geschah. */
function apply(state: GameState, def: EventDef, o: EventOutcome): EventGain | null {
  switch (o.kind) {
    case 'resource': {
      const planned = outcomeAmount(state, def, o);
      const n = planned >= 0 ? gain(state, o.res, planned, 'event') : -drain(state, o.res, -planned, 'event');
      if (planned > 0 && n < 1) return { icon: `res:${o.res}`, text: `${RESOURCE_MAP[o.res].name}: Lager voll`, tone: 'neutral' };
      return Math.abs(n) < 0.5 ? null : { icon: `res:${o.res}`, text: `${signed(n)} ${RESOURCE_MAP[o.res].name}`, tone: toneOf(n) };
    }
    case 'effect': {
      const info = describe(state, def, o);
      addEffect(state, o.name, o.effects.map((e) => ({ ...e })), o.duration);
      return info;
    }
    case 'population': {
      const before = state.population.total;
      changePopulation(state, peopleAmount(state, def, o.amount));
      const n = state.population.total - before;
      return n === 0 ? noRoom(o.amount) : { icon: 'ui:population', text: `${signed(n)} Bewohner`, tone: toneOf(n) };
    }
    case 'happiness': {
      const info = describe(state, def, o);
      state.population.happiness = clamp(state.population.happiness + o.amount, 0, 100);
      addEffect(state, 'Stimmung im Volk', [{ mod: 'happiness.flat', add: o.amount }], EVENT.moodDuration);
      return info;
    }
    case 'xp': {
      const info = describe(state, def, o);
      grantXp(state, o.amount * ageFactor(state, def));
      return info;
    }
    case 'relation': {
      const partners = discoveredKingdoms(state);
      const id = o.kingdom === 'random' ? (partners.length > 0 ? pick(state, partners) : null) : o.kingdom;
      if (!id || !state.kingdoms[id].discovered) return null;
      const before = state.kingdoms[id].relation;
      changeRelation(state, id, relationAmount(state, o.amount));
      const n = Math.round(state.kingdoms[id].relation - before);
      return n === 0 ? null : { icon: `crest:${id}`, text: `${signed(n)} Beziehung zu ${KINGDOM_MAP[id].name}`, tone: toneOf(n) };
    }
    case 'marketShift': {
      // Je Ware ein eigener Name, denn gleichnamige Effekte ersetzen einander.
      shiftMarket(state, o.res, o.demand, `${def.name}: ${RESOURCE_MAP[o.res].name}`);
      return describe(state, def, o);
    }
    case 'counter':
      count(state, o.name, o.amount);
      return null;
  }
}

// ───────────────────────────── Ansicht und Entscheidung ─────────────────────────────

export interface EventChoiceView {
  label: string;
  cost: Cost;
  /** 0..1; 1 = sicher. */
  chance: number;
  /** Null = wählbar, sonst Begründung. */
  blocker: string | null;
  affordable: boolean;
  /** Folgen bei Erfolg nach aktuellem Stand. */
  preview: EventGain[];
  /** Folgen bei Misserfolg (nur bei chance < 1). */
  risk: EventGain[];
}
export interface EventView {
  uid: number;
  def: EventDef;
  at: number;
  choices: EventChoiceView[];
}

/** Glück hilft auch bei riskanten Entscheidungen ein wenig. */
const choiceChance = (state: GameState, choice: EventChoice): number =>
  choice.chance === undefined ? 1 : clamp(choice.chance + mod(state, 'event.luck') * 0.25, 0.05, 0.95);

function choiceBlocker(state: GameState, def: EventDef, choice: EventChoice): string | null {
  const unmet = unmetRequirements(state, choice.requires);
  if (unmet[0]) return requirementText(unmet[0]);
  const cost = choiceCost(state, def, choice);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function eventView(state: GameState, uid: number): EventView | null {
  const entry = state.events.pending.find((p) => p.uid === uid);
  const def = entry && EVENT_MAP[entry.event];
  if (!entry || !def) return null;
  const list = (outcomes: EventOutcome[] | undefined) => (outcomes ?? []).map((o) => describe(state, def, o)).filter((g): g is EventGain => g !== null);
  return {
    uid, def, at: entry.at,
    choices: def.choices.map((choice) => {
      const cost = choiceCost(state, def, choice);
      return {
        label: choice.label, cost, chance: choiceChance(state, choice), blocker: choiceBlocker(state, def, choice),
        affordable: canAfford(state, cost), preview: list(choice.outcomes), risk: list(choice.failOutcomes),
      };
    }),
  };
}

export interface EventResolution { text: string; success: boolean; gains: EventGain[] }

export function resolveEvent(state: GameState, uid: number, choiceIndex: number): ActionResult<EventResolution> {
  const entry = state.events.pending.find((p) => p.uid === uid);
  const def = entry && EVENT_MAP[entry.event];
  if (!entry || !def) return fail('Dieses Ereignis ist bereits vorüber');
  const choice = def.choices[choiceIndex];
  if (!choice) return fail('Diese Entscheidung gibt es nicht');
  const blocker = choiceBlocker(state, def, choice);
  if (blocker) return fail(blocker);

  spend(state, choiceCost(state, def, choice), 'event');
  const success = choice.chance === undefined || randomFrom(state) < choiceChance(state, choice);
  state.events.pending = state.events.pending.filter((p) => p.uid !== uid);
  const outcomes = success ? choice.outcomes : (choice.failOutcomes ?? []);
  const gains = outcomes.map((o) => apply(state, def, o)).filter((g): g is EventGain => g !== null);
  grantXp(state, EVENT.xp[state.age] ?? 0);
  count(state, 'events');
  const tone = !success || (gains.length > 0 && gains.every((g) => g.tone === 'bad')) ? 'bad' : gains.some((g) => g.tone === 'good') ? 'good' : 'neutral';
  addLog(state, 'ui:event', `${def.name}: ${choice.label}`, tone);
  return { ok: true, value: { text: success ? choice.result : (choice.failResult ?? choice.result), success, gains } };
}
