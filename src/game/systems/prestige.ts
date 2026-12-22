import { PRESTIGE } from '../data/balance-prestige';
import { HERITAGE_MAP, HERITAGES, PERK_MAP, PERKS } from '../data/prestige';
import { RESOURCE_MAP } from '../data/resources';
import { TECH_MAP } from '../data/techs';
import type { ActionResult, GameState, HeritageDef, PerkDef, ResourceId } from '../types';
import { derived, mod, touch } from '../engine/derived';
import { addLog } from '../engine/effects';
import { getMetric } from '../engine/metrics';
import { entries, gain } from '../engine/resources';
import { hashString, randomFrom } from '../engine/rng';
import { emit } from '../engine/signals';
import { createGame } from '../engine/state';
import { QUIET_COUNTER } from './diplomacy';
import { refreshRecipes } from './buildings';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

// ───────────────────────────── Vorschau ─────────────────────────────

export interface PrestigePreview {
  available: boolean;
  /** Begründung, falls noch nicht möglich. */
  reason: string | null;
  points: number;
  breakdown: { label: string; points: number }[];
}

/** Goldwert aller in dieser Dynastie hergestellten Waren. */
export function producedValue(state: GameState): number {
  let sum = 0;
  for (const [key, amount] of Object.entries(state.counters)) {
    if (!key.startsWith('produced.')) continue;
    const def = RESOURCE_MAP[key.slice(9) as ResourceId];
    if (def) sum += amount * def.baseValue;
  }
  return sum;
}

const curve = (value: number, { factor, exponent }: { factor: number; exponent: number }): number => factor * Math.max(0, value) ** exponent;

export function prestigePreview(state: GameState): PrestigePreview {
  const available = state.age >= PRESTIGE.minAge;
  const parts = [
    { label: 'Zeitalter', points: PRESTIGE.agePoints[state.age] ?? 0 },
    { label: 'Königreichslevel', points: curve(state.level, PRESTIGE.level) },
    { label: 'Forschung', points: curve(state.research.done.length, PRESTIGE.techs) },
    { label: 'Erschlossene Regionen', points: curve(getMetric(state, 'region.claimed'), PRESTIGE.regions) },
    { label: 'Bewohner', points: curve(state.population.total, PRESTIGE.population) },
    { label: 'Hergestellte Waren', points: PRESTIGE.produced.factor * Math.log10(1 + producedValue(state) / PRESTIGE.produced.base) },
    { label: 'Weltwunder', points: curve(getMetric(state, 'wonder.stages'), PRESTIGE.wonders) },
    { label: 'Ruhmesprojekte', points: curve(state.gloryLevel, PRESTIGE.glory) },
  ];
  const sum = parts.reduce((s, p) => s + p.points, 0);
  const bonus = mod(state, 'legacy.gain');
  if (bonus !== 0) parts.push({ label: `Vermächtnisbonus (${bonus > 0 ? '+' : ''}${Math.round(bonus * 100)} %)`, points: sum * bonus });
  return {
    available,
    reason: available ? null : 'Eine Dynastie gründest du erst als gekröntes Haupt: ab dem Zeitalter „Königreich“',
    points: available ? Math.max(1, Math.floor(sum * (1 + bonus) + 1e-9)) : 0,
    breakdown: parts.filter((p) => Math.abs(p.points) >= 0.05).map((p) => ({ label: p.label, points: Math.round(p.points * 10) / 10 })),
  };
}

// ───────────────────────────── Erbschaften ─────────────────────────────

/** Drei Erbschaften zur Wahl – fest je Spielstand und Dynastie, unabhängig vom Spielzufall. */
export function heritageChoices(state: GameState): HeritageDef[] {
  const holder = { rng: hashString(`${state.createdAt}:${state.prestige.count}:heritage`) | 0 };
  const pool = HERITAGES.filter((h) => h.id !== state.prestige.heritage);
  const out: HeritageDef[] = [];
  while (out.length < PRESTIGE.heritageOffers && pool.length > 0) {
    out.push(...pool.splice(Math.floor(randomFrom(holder) * pool.length), 1));
  }
  return out;
}

// ───────────────────────────── Dynastiegründung ─────────────────────────────

export interface DynastyOptions {
  rulerName: string;
  kingdomName: string;
  /** Eine der angebotenen Erbschaften. */
  heritage: string;
  /** Startwert für Karte und Zufall der neuen Dynastie. */
  seed: number;
}

export function dynastyBlocker(state: GameState, options: DynastyOptions): string | null {
  const preview = prestigePreview(state);
  if (!preview.available) return preview.reason ?? 'Noch nicht möglich';
  const ruler = options.rulerName.trim(), kingdom = options.kingdomName.trim();
  if (!ruler) return 'Wie soll der neue Herrscher heißen?';
  if (!kingdom) return 'Wie soll das neue Reich heißen?';
  if (ruler.length > PRESTIGE.nameLength || kingdom.length > PRESTIGE.nameLength) return `Namen dürfen höchstens ${PRESTIGE.nameLength} Zeichen lang sein`;
  if (!Number.isFinite(options.seed)) return 'Ungültiger Startwert';
  if (!heritageChoices(state).some((h) => h.id === options.heritage)) return 'Bitte eine der angebotenen Erbschaften wählen';
  return null;
}

/** Beginnt eine neue Dynastie. Ersetzt den Inhalt desselben Zustandsobjekts und gibt die verdienten Punkte zurück. */
export function foundDynasty(state: GameState, options: DynastyOptions): ActionResult<number> {
  const blocker = dynastyBlocker(state, options);
  if (blocker) return fail(blocker);
  const { points } = prestigePreview(state);
  const old = state.prestige;
  const lifetime = { ...state.lifetime };
  for (const [key, amount] of Object.entries(state.counters)) if (key !== QUIET_COUNTER) lifetime[key] = (lifetime[key] ?? 0) + amount;
  lifetime.playtime = (lifetime.playtime ?? 0) + state.time;

  const fresh = createGame({ kingdomName: options.kingdomName.trim(), rulerName: options.rulerName.trim(), seed: Math.trunc(options.seed) | 0, now: state.createdAt });
  fresh.lastSeen = state.lastSeen;
  fresh.lifetime = lifetime;
  fresh.tutorialSeen = [...state.tutorialSeen];
  fresh.quests.achievements = { ...state.quests.achievements };
  fresh.prestige = {
    count: old.count + 1,
    points: old.points + points,
    totalPoints: old.totalPoints + points,
    perks: { ...old.perks },
    heritage: options.heritage,
    chronicle: [...old.chronicle, { ruler: state.rulerName, kingdom: state.kingdomName, age: state.age, level: state.level, points, playtime: Math.round(state.time) }],
  };

  // Dasselbe Objekt bleibt erhalten, damit Laufzeit und Oberfläche ihre Verweise behalten.
  for (const key of Object.keys(state)) if (!(key in fresh)) delete (state as unknown as Record<string, unknown>)[key];
  Object.assign(state, fresh);
  touch(state);
  for (const [id, rank] of Object.entries(state.prestige.perks)) {
    const def = PERK_MAP[id];
    if (def) for (let r = 1; r <= rank; r++) applyStart(state, def, r);
  }
  touch(state);
  addLog(state, 'ui:legacy', `${state.rulerName} gründet ${state.kingdomName}. Erbe: ${HERITAGE_MAP[options.heritage]?.name ?? ''}.`, 'good');
  emit({ type: 'notice', text: `Eine neue Dynastie beginnt: +${points} Vermächtnispunkte`, tone: 'good', icon: 'ui:legacy' });
  return { ok: true, value: points };
}

/** Startvorteil genau eines Rangs. */
function applyStart(state: GameState, def: PerkDef, rank: number): void {
  if (!def.start) return;
  for (const [res, amount] of entries(def.start.resources ?? {})) gain(state, res, amount, 'reward');
  const tech = def.start.techs?.[rank - 1];
  if (tech && TECH_MAP[tech] && !state.research.done.includes(tech)) {
    state.research.done.push(tech);
    state.research.queue = state.research.queue.filter((q) => q.tech !== tech);
    touch(state);
    refreshRecipes(state);
  }
  if (def.start.population) {
    const room = Math.max(0, derived(state).popCap - state.population.total);
    state.population.total += Math.min(def.start.population, room);
  }
}

// ───────────────────────────── Vermächtnisse ─────────────────────────────

export const perkRank = (state: GameState, id: string): number => state.prestige.perks[id] ?? 0;
/** Kosten des nächsten Rangs in Vermächtnispunkten. */
export const perkCost = (def: PerkDef, rank: number): number => Math.ceil(def.cost * def.costGrowth ** rank - 1e-9);

/** So viele Vermächtnisse lassen sich mit den vorhandenen Punkten sofort erwerben. */
export const buyablePerks = (state: GameState): number => PERKS.filter((p) => perkBlocker(state, p.id) === null).length;

/** Alle Vermächtnisse auf höchstem Rang: Weitere Punkte lassen sich nicht mehr ausgeben. */
export const perksComplete = (state: GameState): boolean => PERKS.every((p) => perkRank(state, p.id) >= p.maxRank);

export function perkBlocker(state: GameState, id: string): string | null {
  const def = PERK_MAP[id];
  if (!def) return 'Unbekanntes Vermächtnis';
  const rank = perkRank(state, id);
  if (rank >= def.maxRank) return 'Höchster Rang erreicht';
  if (def.requires && perkRank(state, def.requires) < 1) return `Benötigt „${PERK_MAP[def.requires]?.name ?? def.requires}“`;
  if (state.prestige.points < perkCost(def, rank)) return 'Nicht genug Vermächtnispunkte';
  return null;
}

/** Kauft einen Rang. Startvorteile wirken sofort und erneut bei jeder künftigen Gründung. */
export function buyPerk(state: GameState, id: string): ActionResult<number> {
  const blocker = perkBlocker(state, id);
  const def = PERK_MAP[id];
  if (blocker || !def) return fail(blocker ?? 'Unbekanntes Vermächtnis');
  const rank = perkRank(state, id);
  state.prestige.points -= perkCost(def, rank);
  state.prestige.perks[id] = rank + 1;
  touch(state);
  applyStart(state, def, rank + 1);
  touch(state);
  return { ok: true, value: rank + 1 };
}
