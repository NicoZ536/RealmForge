import { ALLIANCE_COST, CONFLICT, DIPLOMACY, GIFT, KINGDOM_MOOD, MISSIONS, TREATY_COST, type MissionDef, type MissionType } from '../data/balance-diplomacy';
import { KINGDOM_IDS, KINGDOM_MAP } from '../data/kingdoms';
import { RESOURCE_MAP } from '../data/resources';
import type { ActionResult, Cost, GameState, KingdomId, ResourceId } from '../types';
import { mod, touch } from '../engine/derived';
import { addLog, minutesOf, rewardText } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, capacity, count, counter, drain, entries, missingText, niceCeil, spend } from '../engine/resources';
import { pickWeighted, randomFrom } from '../engine/rng';
import { emit } from '../engine/signals';
import { armyPower } from './military';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const done: { ok: true; value: undefined } = { ok: true, value: undefined };
const crossed = (state: GameState, dt: number, interval: number): boolean =>
  Math.floor(state.time / interval) !== Math.floor((state.time - dt) / interval);
/** Interner Merker: Bis zu diesem Zeitpunkt stellt kein Reich neue Forderungen. */
export const QUIET_COUNTER = 'diplomacy.quietUntil';

const embassyLevel = (state: GameState): number => state.buildings.reduce((max, b) => (b.type === 'embassy' ? Math.max(max, b.level) : max), 0);
export const hasEmbassy = (state: GameState): boolean => embassyLevel(state) > 0;
export const diplomacyUnlocked = (state: GameState): boolean => state.age >= DIPLOMACY.minAge && hasEmbassy(state);
const ageFactor = (table: readonly number[], state: GameState): number => table[state.age] ?? table[table.length - 1] ?? 1;
const gainFactor = (state: GameState): number => Math.max(0.2, 1 + mod(state, 'diplomacy.gain'));
const scaleByAge = (state: GameState, cost: Cost): Cost => {
  const out: Cost = {};
  for (const [res, amount] of entries(cost)) out[res] = niceCeil(amount * ageFactor(res === 'gold' ? DIPLOMACY.goldFactor : DIPLOMACY.goodsFactor, state));
  return out;
};
const reward = (state: GameState, xp: number): void => grantXp(state, xp * ageFactor(DIPLOMACY.xpFactor, state));

/** Grundprüfung: Botschaft vorhanden und Reich bekannt. */
function contactBlocker(state: GameState, id: KingdomId): string | null {
  if (!KINGDOM_MAP[id]) return 'Unbekanntes Reich';
  if (!diplomacyUnlocked(state)) return 'Dafür brauchst du eine Botschaft';
  if (!state.kingdoms[id].discovered) return 'Dieses Reich ist noch unbekannt';
  return null;
}

// ───────────────────────────── Beziehungen ─────────────────────────────

export function relationLabel(relation: number): string {
  if (relation >= 85) return 'Innige Freundschaft';
  if (relation >= 60) return 'Vertraut';
  if (relation >= 30) return 'Freundlich';
  if (relation >= 10) return 'Wohlgesonnen';
  if (relation > -10) return 'Abwartend';
  if (relation > -40) return 'Angespannt';
  return 'Feindselig';
}

/** Ruhewert, auf den die Beziehung ohne weiteres Zutun langsam zutreibt. */
export function relationBaseline(state: GameState, id: KingdomId): number {
  const { baseline } = KINGDOM_MOOD[id];
  const kingdom = state.kingdoms[id];
  if (kingdom.alliance) return Math.max(baseline, DIPLOMACY.allianceFloor);
  return kingdom.treaty ? Math.max(baseline, DIPLOMACY.treatyFloor) : baseline;
}

/** Ändert eine Beziehung und löst Abkommen, wenn das Vertrauen aufgebraucht ist. */
export function changeRelation(state: GameState, id: KingdomId, amount: number): void {
  const kingdom = state.kingdoms[id];
  if (!Number.isFinite(amount)) return;
  kingdom.relation = Math.min(100, Math.max(-100, kingdom.relation + amount));
  checkPacts(state, id);
}

function checkPacts(state: GameState, id: KingdomId): void {
  const kingdom = state.kingdoms[id];
  const { name } = KINGDOM_MAP[id];
  if (kingdom.alliance && kingdom.relation < DIPLOMACY.allianceBreak) {
    kingdom.alliance = false;
    touch(state);
    addLog(state, `crest:${id}`, `${name} kündigt das Bündnis auf.`, 'bad');
    emit({ type: 'notice', text: `Bündnis mit ${name} zerbrochen`, tone: 'bad', icon: `crest:${id}` });
  }
  if (kingdom.treaty && kingdom.relation < DIPLOMACY.treatyBreak) {
    kingdom.treaty = false;
    touch(state);
    addLog(state, `crest:${id}`, `${name} zerreißt den Handelsvertrag.`, 'bad');
    emit({ type: 'notice', text: `Handelsvertrag mit ${name} beendet`, tone: 'bad', icon: `crest:${id}` });
  }
}

// ───────────────────────────── Geschenke ─────────────────────────────

export interface GiftPreview { value: number; gain: number; liked: boolean }

export function previewGift(state: GameState, id: KingdomId, res: ResourceId, amount: number): GiftPreview {
  const value = RESOURCE_MAP[res].baseValue * Math.max(0, Number.isFinite(amount) ? amount : 0);
  const liked = KINGDOM_MAP[id].likes.includes(res);
  const taste = liked ? GIFT.liked : res === 'gold' ? GIFT.gold : GIFT.other;
  const gain = Math.min(GIFT.max, GIFT.base * Math.sqrt(value / ageFactor(GIFT.reference, state)) * taste) * gainFactor(state);
  return { value, liked, gain: Math.min(gain, 100 - state.kingdoms[id].relation) };
}

/** Drei passende Geschenkgrößen (klein, angemessen, großzügig) für eine Ware. */
export const giftSizes = (state: GameState, res: ResourceId): number[] =>
  [...new Set(GIFT.sizes.map((s) => Math.max(1, niceCeil((s * ageFactor(GIFT.reference, state)) / RESOURCE_MAP[res].baseValue))))];

export function giftBlocker(state: GameState, id: KingdomId): string | null {
  const blocked = contactBlocker(state, id);
  if (blocked) return blocked;
  const kingdom = state.kingdoms[id];
  if (kingdom.relation >= 100) return 'Die Freundschaft könnte nicht inniger sein';
  if (kingdom.giftReadyAt > state.time) return 'Das letzte Geschenk wird noch bestaunt';
  return null;
}

export function sendGift(state: GameState, id: KingdomId, res: ResourceId, amount: number): ActionResult<GiftPreview> {
  const blocked = giftBlocker(state, id);
  if (blocked) return fail(blocked);
  if (!RESOURCE_MAP[res]) return fail('Unbekannte Ware');
  if (!Number.isFinite(amount) || amount <= 0) return fail('Bitte eine Menge wählen');
  const cost: Cost = { [res]: amount };
  if (!canAfford(state, cost)) return fail(missingText(state, cost));
  const preview = previewGift(state, id, res, amount);
  if (preview.gain < Math.min(GIFT.minGain, 100 - state.kingdoms[id].relation)) return fail('So ein kümmerliches Geschenk wäre eine Beleidigung');
  spend(state, cost, 'diplomacy');
  changeRelation(state, id, preview.gain);
  state.kingdoms[id].giftReadyAt = state.time + GIFT.cooldown;
  count(state, 'gifts');
  addLog(state, `crest:${id}`, `${KINGDOM_MAP[id].ruler} ${preview.liked ? 'ist entzückt über' : 'dankt höflich für'} dein Geschenk.`, 'good');
  reward(state, DIPLOMACY.xp.gift);
  return { ok: true, value: preview };
}

// ───────────────────────────── Abkommen ─────────────────────────────

export const treatyCost = (state: GameState, id: KingdomId): Cost => scaleByAge(state, { gold: TREATY_COST[id] });
export const allianceCost = (state: GameState, id: KingdomId): Cost => scaleByAge(state, ALLIANCE_COST[id]);

export function treatyBlocker(state: GameState, id: KingdomId): string | null {
  const blocked = contactBlocker(state, id);
  if (blocked) return blocked;
  const kingdom = state.kingdoms[id];
  if (kingdom.treaty) return 'Der Handelsvertrag besteht bereits';
  if (kingdom.conflict) return 'Erst muss der offene Streit beigelegt werden';
  if (kingdom.relation < DIPLOMACY.treatyRelation) return `Benötigt Beziehung ${DIPLOMACY.treatyRelation}`;
  const cost = treatyCost(state, id);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function signTreaty(state: GameState, id: KingdomId): ActionResult {
  const blocked = treatyBlocker(state, id);
  if (blocked) return fail(blocked);
  spend(state, treatyCost(state, id), 'diplomacy');
  state.kingdoms[id].treaty = true;
  touch(state);
  count(state, 'treaties');
  const { name } = KINGDOM_MAP[id];
  addLog(state, 'ui:treaty', `Handelsvertrag mit ${name} besiegelt.`, 'good');
  emit({ type: 'notice', text: `Handelsvertrag mit ${name} besiegelt`, tone: 'good', icon: `crest:${id}` });
  reward(state, DIPLOMACY.xp.treaty);
  return done;
}

export function allianceBlocker(state: GameState, id: KingdomId): string | null {
  const blocked = contactBlocker(state, id);
  if (blocked) return blocked;
  const kingdom = state.kingdoms[id];
  if (kingdom.alliance) return 'Das Bündnis besteht bereits';
  if (!kingdom.treaty) return 'Benötigt einen Handelsvertrag';
  if (kingdom.conflict) return 'Erst muss der offene Streit beigelegt werden';
  if (kingdom.relation < DIPLOMACY.allianceRelation) return `Benötigt Beziehung ${DIPLOMACY.allianceRelation}`;
  const cost = allianceCost(state, id);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function formAlliance(state: GameState, id: KingdomId): ActionResult {
  const blocked = allianceBlocker(state, id);
  if (blocked) return fail(blocked);
  spend(state, allianceCost(state, id), 'diplomacy');
  state.kingdoms[id].alliance = true;
  touch(state);
  count(state, 'alliances');
  const { name, ruler } = KINGDOM_MAP[id];
  addLog(state, 'ui:alliance', `${ruler} schwört dir Beistand: Bündnis mit ${name}.`, 'good');
  emit({ type: 'notice', text: `Bündnis mit ${name} geschlossen`, tone: 'good', icon: `crest:${id}` });
  reward(state, DIPLOMACY.xp.alliance);
  return done;
}

// ───────────────────────────── Missionen ─────────────────────────────

const MISSION_MAP = Object.fromEntries(MISSIONS.map((m) => [m.id, m])) as Record<MissionType, MissionDef>;
export const missionSlots = (state: GameState): number => (hasEmbassy(state) ? 1 + Math.floor(embassyLevel(state) / DIPLOMACY.missionSlotLevels) : 0);
export const activeMissions = (state: GameState): number => KINGDOM_IDS.filter((id) => state.kingdoms[id].mission).length;
export const missionCost = (state: GameState, type: MissionType): Cost => scaleByAge(state, MISSION_MAP[type].cost);
export const missionGain = (state: GameState, type: MissionType): number => MISSION_MAP[type].gain * gainFactor(state);

export function missionBlocker(state: GameState, id: KingdomId, type: MissionType): string | null {
  const blocked = contactBlocker(state, id);
  if (blocked) return blocked;
  if (!MISSION_MAP[type]) return 'Unbekannte Mission';
  const kingdom = state.kingdoms[id];
  if (kingdom.mission) return 'Deine Gesandten sind bereits dort';
  if (type === 'mediation' && !kingdom.conflict) return 'Es gibt keinen Streit zu schlichten';
  if (type === 'festival' && kingdom.conflict) return 'Im Streit feiert niemand';
  if (type !== 'mediation' && kingdom.relation >= 100) return 'Die Freundschaft könnte nicht inniger sein';
  // Ein Ultimatum darf nie daran scheitern, dass alle Gesandten unterwegs sind.
  if (type !== 'mediation' && activeMissions(state) >= missionSlots(state)) return 'Alle Gesandten sind unterwegs';
  const cost = missionCost(state, type);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function startMission(state: GameState, id: KingdomId, type: MissionType): ActionResult {
  const blocked = missionBlocker(state, id, type);
  if (blocked) return fail(blocked);
  spend(state, missionCost(state, type), 'diplomacy');
  state.kingdoms[id].mission = { type, left: MISSION_MAP[type].duration };
  return done;
}

function finishMission(state: GameState, id: KingdomId, type: MissionType): void {
  const kingdom = state.kingdoms[id];
  kingdom.mission = null;
  const { name } = KINGDOM_MAP[id];
  if (type === 'mediation' && kingdom.conflict) {
    kingdom.conflict = null;
    calm(state);
  }
  changeRelation(state, id, missionGain(state, type));
  count(state, 'missions');
  const text = {
    envoy: `Deine Gesandtschaft kehrt mit guten Nachrichten aus ${name} zurück.`,
    festival: `In ${name} singt man noch tagelang Lieder über euer Freundschaftsfest.`,
    mediation: `Der Streit mit ${name} ist beigelegt.`,
  }[type];
  addLog(state, `crest:${id}`, text, 'good');
  emit({ type: 'notice', text, tone: 'good', icon: `crest:${id}` });
  reward(state, DIPLOMACY.xp.mission);
}

// ───────────────────────────── Konflikte ─────────────────────────────

const calm = (state: GameState): void => {
  state.counters[QUIET_COUNTER] = state.time + CONFLICT.quiet;
};
export const activeConflict = (state: GameState): KingdomId | null => KINGDOM_IDS.find((id) => state.kingdoms[id].conflict) ?? null;

export interface ConflictForecast {
  ourPower: number;
  theirPower: number;
  /** Bei Weigerung zählt nur dieser Vergleich; kein Zufall. */
  wins: boolean;
  /** Drohende Verluste bei einer Niederlage. */
  losses: Cost;
  text: string;
}

function plunder(state: GameState, demand: Cost): Cost {
  const goods = entries(demand).map(([res]) => res).filter((res) => res !== 'gold').slice(0, 2);
  const losses: Cost = {};
  for (const res of ['gold' as ResourceId, ...goods]) losses[res] = state.resources[res] * CONFLICT.lossShare;
  return losses;
}

export function conflictForecast(state: GameState, id: KingdomId): ConflictForecast | null {
  const conflict = state.kingdoms[id].conflict;
  if (!conflict) return null;
  const ourPower = Math.round(armyPower(state));
  const theirPower = conflict.power;
  const wins = ourPower >= theirPower;
  const losses = plunder(state, conflict.demand);
  const { name } = KINGDOM_MAP[id];
  const text = wins
    ? `Dein Heer (${ourPower.toLocaleString('de-DE')}) ist dem Aufgebot aus ${name} (${theirPower.toLocaleString('de-DE')}) gewachsen. Weigerst du dich, ziehen sie ab.`
    : `Dein Heer (${ourPower.toLocaleString('de-DE')}) ist dem Aufgebot aus ${name} (${theirPower.toLocaleString('de-DE')}) unterlegen. Weigerst du dich, plündern sie bis zu ${CONFLICT.lossShare * 100} % deiner Vorräte an Gold und geforderten Waren.`;
  return { ourPower, theirPower, wins, losses, text };
}

export function payDemand(state: GameState, id: KingdomId): ActionResult {
  const kingdom = state.kingdoms[id];
  if (!kingdom.conflict) return fail('Es liegt keine Forderung vor');
  if (kingdom.mission?.type === 'mediation') return fail('Deine Unterhändler sind bereits am Werk');
  if (!canAfford(state, kingdom.conflict.demand)) return fail(missingText(state, kingdom.conflict.demand));
  spend(state, kingdom.conflict.demand, 'diplomacy');
  kingdom.conflict = null;
  calm(state);
  changeRelation(state, id, CONFLICT.payGain * gainFactor(state));
  count(state, 'conflicts.paid');
  addLog(state, `crest:${id}`, `${KINGDOM_MAP[id].name} nimmt den Tribut an und zieht seine Truppen zurück.`, 'neutral');
  return done;
}

function faceOff(state: GameState, id: KingdomId): ConflictForecast {
  const forecast = conflictForecast(state, id) as ConflictForecast;
  const { name, ruler } = KINGDOM_MAP[id];
  state.kingdoms[id].conflict = null;
  calm(state);
  if (forecast.wins) {
    changeRelation(state, id, CONFLICT.winGain);
    count(state, 'conflicts.won');
    const text = `${ruler} sieht deine Banner auf den Hügeln und lenkt ein. ${name} zollt dir Respekt.`;
    addLog(state, `crest:${id}`, text, 'good');
    emit({ type: 'notice', text, tone: 'good', icon: `crest:${id}` });
    reward(state, DIPLOMACY.xp.conflict);
  } else {
    const taken: Cost = {};
    for (const [res, amount] of entries(forecast.losses)) taken[res] = drain(state, res, amount, 'raid');
    changeRelation(state, id, CONFLICT.loseGain);
    count(state, 'conflicts.lost');
    const list = rewardText(taken);
    const text = `Reiter aus ${name} plündern Vorratswagen vor den Toren${list ? ` (${list})` : ''}.`;
    addLog(state, `crest:${id}`, text, 'bad');
    emit({ type: 'notice', text, tone: 'bad', icon: `crest:${id}` });
  }
  return forecast;
}

export function refuseDemand(state: GameState, id: KingdomId): ActionResult<ConflictForecast> {
  const kingdom = state.kingdoms[id];
  if (!kingdom.conflict) return fail('Es liegt keine Forderung vor');
  if (kingdom.mission?.type === 'mediation') return fail('Deine Unterhändler sind bereits am Werk');
  return { ok: true, value: faceOff(state, id) };
}

/** Streitlust 0..1: wächst mit schlechter Beziehung; Vertragspartner stellen keine Forderungen. */
function tension(state: GameState, id: KingdomId): number {
  const kingdom = state.kingdoms[id];
  if (!kingdom.discovered || kingdom.treaty || kingdom.mission || kingdom.relation > CONFLICT.relation) return 0;
  return KINGDOM_MOOD[id].aggression * Math.min(1, 0.5 + (CONFLICT.relation - kingdom.relation) / 60);
}

function tryConflict(state: GameState): void {
  if (activeConflict(state) || counter(state, QUIET_COUNTER) > state.time) return;
  const id = pickWeighted(state, KINGDOM_IDS, (k) => tension(state, k));
  if (!id || randomFrom(state) >= CONFLICT.chance * tension(state, id)) return;
  const def = KINGDOM_MAP[id];
  const income = minutesOf(state, 'gold', CONFLICT.minutes, ageFactor(CONFLICT.floor, state));
  const demand: Cost = { gold: niceCeil(Math.min(income, capacity(state, 'gold') * CONFLICT.goldCapacityShare)) };
  // Zusätzlich eine Ware, die das Reich schätzt und von der du genug hast.
  const goods = pickWeighted(state, def.likes, (r) => (state.resources[r] * CONFLICT.goodsShare >= 1 ? state.resources[r] / capacity(state, r) : 0));
  if (goods) demand[goods] = Math.floor(state.resources[goods] * CONFLICT.goodsShare);
  const [min, max] = CONFLICT.powerSpread;
  const power = Math.round(def.power * ageFactor(CONFLICT.powerFactor, state) * (min + randomFrom(state) * (max - min)));
  state.kingdoms[id].conflict = { demand, deadline: state.time + CONFLICT.deadline, power };
  count(state, 'conflicts');
  const text = `${def.ruler} fordert Tribut: ${rewardText(demand)}.`;
  addLog(state, `crest:${id}`, text, 'bad');
  emit({ type: 'notice', text, tone: 'bad', icon: `crest:${id}` });
}

// ───────────────────────────── Simulationsschritt ─────────────────────────────

/** Offene Bedingungen, bis ein Reich Kontakt aufnimmt (Anzeigetexte). */
export function discoveryHints(state: GameState, id: KingdomId): string[] {
  const def = KINGDOM_MAP[id];
  return unmetRequirements(state, [{ metric: 'age', min: def.age }, ...def.requires]).map(requirementText);
}

function discover(state: GameState): void {
  for (const id of KINGDOM_IDS) {
    const kingdom = state.kingdoms[id];
    const def = KINGDOM_MAP[id];
    if (kingdom.discovered || state.age < def.age || unmetRequirements(state, def.requires).length > 0) continue;
    kingdom.discovered = true;
    // Vorherige Ereignisse können die Beziehung bereits beeinflusst haben.
    kingdom.relation = Math.min(100, Math.max(-100, kingdom.relation + KINGDOM_MOOD[id].baseline));
    count(state, 'kingdomsMet');
    addLog(state, `crest:${id}`, `Gesandte aus ${def.name} überbringen Grüße von ${def.ruler}.`, 'good');
    emit({ type: 'notice', text: `Erster Kontakt: ${def.name}`, tone: 'good', icon: `crest:${id}` });
  }
}

export function tickDiplomacy(state: GameState, dt: number): void {
  if (state.age < DIPLOMACY.minAge) return;
  if (crossed(state, dt, DIPLOMACY.discoverInterval) && hasEmbassy(state)) discover(state);
  const drift = (DIPLOMACY.driftPerHour * dt) / 3600;
  for (const id of KINGDOM_IDS) {
    const kingdom = state.kingdoms[id];
    if (!kingdom.discovered) continue;
    const gap = relationBaseline(state, id) - kingdom.relation;
    if (gap !== 0) kingdom.relation += Math.sign(gap) * Math.min(Math.abs(gap), drift);
    // Ereignisse ändern Beziehungen auch außerhalb dieses Systems.
    if (kingdom.treaty || kingdom.alliance) checkPacts(state, id);
    if (kingdom.mission) {
      // Während einer Vermittlung ruht das Ultimatum.
      if (kingdom.mission.type === 'mediation' && kingdom.conflict) kingdom.conflict.deadline += dt;
      kingdom.mission.left -= dt;
      if (kingdom.mission.left <= 0) finishMission(state, id, kingdom.mission.type);
    }
    if (kingdom.conflict && kingdom.conflict.deadline <= state.time) faceOff(state, id);
  }
  if (crossed(state, dt, CONFLICT.checkInterval) && hasEmbassy(state)) tryConflict(state);
}
