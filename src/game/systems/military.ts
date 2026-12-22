import { BATTLE, EQUIPMENT, MILITARY, RAID, REGION, SUPPLY } from '../data/balance-world';
import { REGION_MAP } from '../data/regions';
import { RESOURCE_MAP } from '../data/resources';
import { EXPEDITION_MAP, EXPEDITIONS, TROOP_IDS, TROOP_MAP } from '../data/troops';
import type { ActionResult, BattleReport, Cost, ExpeditionDef, GameState, MilitaryState, Reward, TroopId } from '../types';
import { derived, mod } from '../engine/derived';
import { addEffect, addLog, minutesOf, nextId, rewardText } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, capacity, count, drain, entries, gain, gainAll, missingText, niceCeil, spend } from '../engine/resources';
import { randomFrom, randomInt } from '../engine/rng';
import { emit } from '../engine/signals';
import { freeCitizens } from './population';
import { grantXp } from './progression';

export type Squad = Partial<Record<TroopId, number>>;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const done: ActionResult = { ok: true, value: undefined };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const sumOf = (squad: Squad): number => Object.values(squad).reduce((s, n) => s + n, 0);
const de = (n: number): string => Math.round(n).toLocaleString('de-DE');

export const initialMilitary = (): MilitaryState => ({
  troops: { militia: 0, spearman: 0, archer: 0, knight: 0, battlemage: 0 }, training: [], equipment: 0, expedition: null,
  expeditionsDone: {}, reports: [], nextRaidIn: RAID.firstDelay,
});

// ───────────────────────────── Bestand und Stärke ─────────────────────────────

/** Alle Einwohner in Uniform: stehende Truppen, Rekruten in Ausbildung und Truppen auf Expedition. */
export function troopCount(state: GameState): number {
  const m = state.military;
  let sum = 0;
  for (const id of TROOP_IDS) sum += m.troops[id];
  for (const t of m.training) sum += t.count;
  return m.expedition ? sum + sumOf(m.expedition.troops) : sum;
}

/** Ausrüstungsfaktor auf Angriff und Verteidigung. */
export const equipmentFactor = (state: GameState): number => 1 + state.military.equipment * EQUIPMENT.bonus;

/** Angriff und Verteidigung einer Einheit einschließlich Ausrüstung und Boni. */
export function troopStats(state: GameState, id: TroopId): { attack: number; defense: number } {
  const gear = equipmentFactor(state);
  return {
    attack: TROOP_MAP[id].attack * gear * Math.max(0.1, 1 + mod(state, 'military.attack')),
    defense: TROOP_MAP[id].defense * gear * Math.max(0.1, 1 + mod(state, 'military.defense')),
  };
}

/** Kampfkraft einer Truppe (Angriff + Verteidigung, mit Ausrüstung und Boni). */
export function squadPower(state: GameState, squad: Squad): number {
  let power = 0;
  for (const id of TROOP_IDS) {
    const n = squad[id] ?? 0;
    if (n <= 0) continue;
    const { attack, defense } = troopStats(state, id);
    power += n * (attack + defense);
  }
  return power;
}

/** Heeresstärke des Reiches: Truppen daheim und auf Expedition, ohne Rekruten. */
export const armyPower = (state: GameState): number =>
  squadPower(state, state.military.troops) + (state.military.expedition ? squadPower(state, state.military.expedition.troops) : 0);

/** Verpflegung der Truppen daheim; Expeditionen zehren von ihrem mitgenommenen Proviant. */
export function troopSupplyPerMinute(state: GameState): number {
  let sum = 0;
  for (const id of TROOP_IDS) sum += state.military.troops[id] * TROOP_MAP[id].supply;
  return sum;
}

/** Sold in Gold pro Minute (wird über die Wirtschaft verbucht). */
export function militaryUpkeepPerMinute(state: GameState): number {
  const m = state.military;
  let sum = 0;
  for (const id of TROOP_IDS) sum += (m.troops[id] + (m.expedition?.troops[id] ?? 0)) * MILITARY.pay[id];
  return sum > 0 ? sum * Math.max(0.2, 1 + mod(state, 'military.upkeep')) : 0;
}

/** Truppenplätze aller Kasernen. */
export function troopCapacity(state: GameState): number {
  return state.buildings.reduce((sum, b) => (b.type === 'barracks' && b.level > 0
    ? sum + MILITARY.capacityBase + MILITARY.capacityPerLevel * (b.level - 1) : sum), 0);
}

// ───────────────────────────── Rekrutierung ─────────────────────────────

const barracksLevel = (state: GameState): number => state.buildings.reduce((m, b) => (b.type === 'barracks' ? Math.max(m, b.level) : m), 0);
const trainingSpeed = (state: GameState): number =>
  Math.max(0.1, 1 + mod(state, 'military.recruitSpeed')) * (1 + MILITARY.trainSpeedPerLevel * Math.max(0, barracksLevel(state) - 1));

/** Ausbildungsdauer einer Einheit in Sekunden. */
export const trainDuration = (state: GameState, id: TroopId): number => TROOP_MAP[id].trainTime / trainingSpeed(state);
/** Verbleibende Sekunden der gesamten Ausbildungswarteschlange. */
export const trainingSecondsLeft = (state: GameState): number =>
  state.military.training.reduce((sum, t) => sum + t.left + (t.count - 1) * TROOP_MAP[t.troop].trainTime, 0) / trainingSpeed(state);

/** Fehlende Freischaltung einer Truppengattung oder null. */
export function troopLock(state: GameState, id: TroopId): string | null {
  const def = TROOP_MAP[id];
  if (!def) return 'Unbekannte Truppe';
  if (state.age < def.age) return requirementText({ metric: 'age', min: def.age });
  const unmet = unmetRequirements(state, def.requires);
  return unmet[0] ? requirementText(unmet[0]) : null;
}

export const recruitCost = (id: TroopId, amount: number): Cost =>
  Object.fromEntries(entries(TROOP_MAP[id].cost).map(([res, n]) => [res, n * amount])) as Cost;

export function recruitBlocker(state: GameState, id: TroopId, amount: number): string | null {
  if (barracksLevel(state) === 0) return 'Benötigt eine Kaserne';
  const lock = troopLock(state, id);
  if (lock) return lock;
  if (!Number.isInteger(amount) || amount < 1) return 'Ungültige Anzahl';
  if (troopCount(state) + amount > troopCapacity(state)) return 'Die Kasernen sind voll belegt';
  if (freeCitizens(state) < amount) return 'Nicht genug freie Bewohner';
  const { training } = state.military;
  if (training.length >= MILITARY.maxQueue && training[training.length - 1]?.troop !== id) return 'Der Übungsplatz ist ausgelastet';
  const cost = recruitCost(id, amount);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

/** Größte Anzahl, die jetzt rekrutiert werden könnte. */
export function maxRecruits(state: GameState, id: TroopId): number {
  if (recruitBlocker(state, id, 1)) return 0;
  let max = Math.min(freeCitizens(state), troopCapacity(state) - troopCount(state));
  for (const [res, n] of entries(TROOP_MAP[id].cost)) max = Math.min(max, Math.floor((state.resources[res] + 1e-6) / n));
  return Math.max(0, max);
}

export function recruit(state: GameState, id: TroopId, amount: number): ActionResult {
  const blocker = recruitBlocker(state, id, amount);
  if (blocker) return fail(blocker);
  spend(state, recruitCost(id, amount), 'military');
  const { training } = state.military;
  const last = training[training.length - 1];
  if (last && last.troop === id) last.count += amount;
  else training.push({ troop: id, count: amount, left: TROOP_MAP[id].trainTime });
  return done;
}

/** Bricht einen Ausbildungsauftrag ab und erstattet die Kosten der verbliebenen Rekruten. */
export function cancelTraining(state: GameState, index: number): ActionResult {
  const order = state.military.training[index];
  if (!order) return fail('Auftrag nicht gefunden');
  state.military.training.splice(index, 1);
  gainAll(state, recruitCost(order.troop, order.count), 'military');
  return done;
}

/** Entlässt Truppen ins Zivilleben; ein Teil der Ausrüstung kommt zurück. */
export function dismiss(state: GameState, id: TroopId, amount: number): ActionResult {
  if (!(id in TROOP_MAP)) return fail('Unbekannte Truppe');
  if (!Number.isInteger(amount) || amount < 1) return fail('Ungültige Anzahl');
  if (state.military.troops[id] < amount) return fail('So viele stehen nicht in der Kaserne');
  state.military.troops[id] -= amount;
  for (const [res, n] of entries(recruitCost(id, amount))) {
    if (res !== 'food' && res !== 'gold') gain(state, res, Math.floor(n * MILITARY.dismissRefund));
  }
  return done;
}

// ───────────────────────────── Ausrüstung ─────────────────────────────

const step = (base: number, growth: number, level: number): number => Math.ceil(niceCeil(base * growth ** level));

/** Kosten der nächsten Ausrüstungsstufe. */
export function equipmentCost(state: GameState): Cost {
  const n = state.military.equipment;
  const cost: Cost = {
    gold: step(EQUIPMENT.cost.gold ?? 0, EQUIPMENT.goldGrowth, n),
    iron: step(EQUIPMENT.cost.iron ?? 0, EQUIPMENT.growth, n),
    leather: step(EQUIPMENT.cost.leather ?? 0, EQUIPMENT.growth, n),
  };
  if (n >= EQUIPMENT.weaponsFrom) cost.weapons = step(EQUIPMENT.weapons, EQUIPMENT.growth, n - EQUIPMENT.weaponsFrom);
  return cost;
}

export function equipmentBlocker(state: GameState): string | null {
  if (barracksLevel(state) === 0) return 'Benötigt eine Kaserne';
  if (state.military.equipment >= EQUIPMENT.max) return 'Meisterhafte Ausrüstung erreicht';
  if (state.military.equipment >= (EQUIPMENT.capByAge[state.age] ?? 0)) return 'Bessere Ausrüstung gibt es im nächsten Zeitalter';
  const cost = equipmentCost(state);
  return canAfford(state, cost) ? null : missingText(state, cost);
}

export function upgradeEquipment(state: GameState): ActionResult {
  const blocker = equipmentBlocker(state);
  if (blocker) return fail(blocker);
  spend(state, equipmentCost(state), 'military');
  state.military.equipment++;
  count(state, 'equipment');
  addLog(state, 'ui:sword', `Die Waffenkammer meldet Ausrüstung Stufe ${state.military.equipment}.`, 'good');
  return done;
}

// ───────────────────────────── Schlachtrechnung ─────────────────────────────

export interface BattleFactor {
  label: string;
  value: number;
  /** flat: Punkte Kampfkraft, percent: Anteil (0.1 = +10 %). */
  kind: 'flat' | 'percent';
  side: 'us' | 'enemy';
}
export interface BattlePreview {
  ourPower: number;
  enemyPower: number;
  ratio: number;
  /** Siegwahrscheinlichkeit 0..1. */
  chance: number;
  chanceText: string;
  factors: BattleFactor[];
  expectedLosses: Squad;
  /** Proviant ist vorrätig. */
  supplyOk: boolean;
}

/** Rohstärke je Gattung ohne Ausrüstung und Boni; Grundlage für die Zusammensetzung. */
function composition(squad: Squad): { total: number; share: (id: TroopId) => number } {
  const raw = (id: TroopId) => Math.max(0, squad[id] ?? 0) * (TROOP_MAP[id].attack + TROOP_MAP[id].defense);
  const total = TROOP_IDS.reduce((s, id) => s + raw(id), 0);
  return { total, share: (id) => (total > 0 ? raw(id) / total : 0) };
}

/** Konterbonus von `a` gegen `b`: Summe über alle Gattungen aus eigenem Anteil × gekontertem Anteil × Bonus. */
export function counterBonus(a: Squad, b: Squad): number {
  const ours = composition(a), theirs = composition(b);
  let bonus = 0;
  for (const id of TROOP_IDS) {
    const target = TROOP_MAP[id].strongVs;
    if (target) bonus += ours.share(id) * theirs.share(target) * MILITARY.counterBonus;
  }
  return bonus;
}

/** Siegchance bei gleichverteiltem Schlachtenglück. */
const winChance = (ratio: number): number =>
  ratio <= 0 ? 0 : clamp((1 + BATTLE.luck - 1 / ratio) / (2 * BATTLE.luck), 0, 1);

function chanceLabel(chance: number, ratio: number): string {
  if (chance >= 1) return ratio >= 1.6 ? 'Überlegener Sieg' : 'Sicherer Sieg';
  if (chance >= 0.7) return 'Gute Aussichten';
  if (chance >= 0.35) return 'Offener Ausgang';
  if (chance > 0) return 'Riskant';
  return 'Aussichtslos';
}

function lossRate(ratio: number, victory: boolean): number {
  if (victory) return clamp(BATTLE.victoryLoss / Math.max(0.1, ratio) ** BATTLE.lossExponent, BATTLE.minLoss, BATTLE.maxVictoryLoss);
  return clamp(BATTLE.defeatLoss / Math.max(0.1, ratio), BATTLE.victoryLoss, BATTLE.maxDefeatLoss);
}

/** Verteilt Verluste anteilig (Reste wandern zur nächsten Gattung). Mindestens eine Einheit überlebt. */
function lossesFor(squad: Squad, rate: number): Squad {
  const losses: Squad = {};
  let carry = 0;
  let budget = sumOf(squad) - 1;
  for (const id of TROOP_IDS) {
    const n = squad[id] ?? 0;
    if (n <= 0) continue;
    carry += n * rate;
    const lost = Math.min(n, budget, Math.floor(carry + 1e-9));
    if (lost > 0) losses[id] = lost;
    carry -= lost;
    budget -= lost;
  }
  return losses;
}

function battle(state: GameState, def: ExpeditionDef, squad: Squad): Omit<BattlePreview, 'supplyOk'> {
  const ourBase = composition(squad).total;
  const gear = ourBase * (equipmentFactor(state) - 1);
  const strength = squadPower(state, squad);
  const ourCounter = counterBonus(squad, def.enemy), enemyCounter = counterBonus(def.enemy, squad);
  const enemyBase = composition(def.enemy).total * def.enemyQuality;
  const ourPower = strength * (1 + ourCounter);
  const enemyPower = enemyBase * (1 + enemyCounter);
  const ratio = enemyPower > 0 ? ourPower / enemyPower : 99;
  const chance = winChance(ratio);
  const factors: BattleFactor[] = [{ label: 'Grundstärke', value: Math.round(ourBase), kind: 'flat', side: 'us' }];
  const add = (label: string, value: number, kind: BattleFactor['kind'], side: BattleFactor['side']) => {
    if (Math.abs(value) >= (kind === 'flat' ? 0.5 : 0.005)) factors.push({ label, value: kind === 'flat' ? Math.round(value) : value, kind, side });
  };
  add(`Ausrüstung Stufe ${state.military.equipment}`, ourBase > 0 ? gear / ourBase : 0, 'percent', 'us');
  add('Forschung, Bündnisse und Moral', ourBase > 0 ? strength / (ourBase + gear) - 1 : 0, 'percent', 'us');
  add('Passende Truppen gegen diesen Feind', ourCounter, 'percent', 'us');
  add('Stärke des Feindes', enemyBase, 'flat', 'enemy');
  add('Feind ist gegen deine Truppen im Vorteil', enemyCounter, 'percent', 'enemy');
  return { ourPower, enemyPower, ratio, chance, chanceText: chanceLabel(chance, ratio), factors, expectedLosses: lossesFor(squad, lossRate(ratio, ratio >= 1)) };
}

/** Vorschau einer Expedition. Der Ausgang hängt nur vom Verhältnis und ±10 % Schlachtenglück ab. */
export function battlePreview(state: GameState, expeditionId: string, troops: Squad): BattlePreview {
  const def = EXPEDITION_MAP[expeditionId];
  if (!def) return { ourPower: 0, enemyPower: 0, ratio: 0, chance: 0, chanceText: 'Unbekannt', factors: [], expectedLosses: {}, supplyOk: false };
  return { ...battle(state, def, troops), supplyOk: canAfford(state, def.supplies) };
}

// ───────────────────────────── Expeditionen ─────────────────────────────

export const expeditionDuration = (state: GameState, def: ExpeditionDef): number =>
  Math.max(1, Math.round(def.duration / Math.max(0.2, 1 + mod(state, 'expedition.speed'))));

/** Beute bei einem Sieg nach aktuellem Stand. */
export function expeditionReward(state: GameState, reward: Reward): { resources: Cost; xp: number } {
  const bonus = Math.max(0.1, 1 + mod(state, 'expedition.loot'));
  const resources: Cost = {};
  for (const [res, n] of entries(reward.resources ?? {})) resources[res] = Math.round(n * bonus);
  for (const m of reward.minutes ?? []) resources[m.res] = (resources[m.res] ?? 0) + Math.round(minutesOf(state, m.res, m.minutes, m.floor) * bonus);
  return { resources, xp: reward.xp ?? 0 };
}

/** Fehlende Freischaltung einer Expedition (unabhängig von Truppen und Proviant) oder null. */
export function expeditionLock(state: GameState, id: string): string | null {
  const def = EXPEDITION_MAP[id];
  if (!def) return 'Unbekannter Feldzug';
  if (state.age < def.age) return requirementText({ metric: 'age', min: def.age });
  if (!def.repeatable && (state.military.expeditionsDone[id] ?? 0) > 0) return 'Bereits siegreich abgeschlossen';
  const status = state.regions[def.region].status;
  if (status !== 'discovered' && status !== 'claimed') return `Entdecke zuerst: ${REGION_MAP[def.region].name}`;
  const unmet = unmetRequirements(state, def.requires);
  return unmet[0] ? requirementText(unmet[0]) : null;
}

export const availableExpeditions = (state: GameState): ExpeditionDef[] => EXPEDITIONS.filter((e) => expeditionLock(state, e.id) === null);

export function expeditionBlocker(state: GameState, id: string, troops: Squad): string | null {
  const lock = expeditionLock(state, id);
  if (lock) return lock;
  if (state.military.expedition) return 'Es ist bereits ein Heer unterwegs';
  for (const [troop, n] of Object.entries(troops) as [TroopId, number][]) {
    if (!(troop in TROOP_MAP) || !Number.isInteger(n) || n < 0) return 'Ungültige Truppenauswahl';
    if (n > state.military.troops[troop]) return `Nicht genug ${TROOP_MAP[troop].name} in der Kaserne`;
  }
  if (sumOf(troops) < 1) return 'Wähle mindestens eine Einheit';
  const supplies = EXPEDITION_MAP[id]?.supplies ?? {};
  return canAfford(state, supplies) ? null : missingText(state, supplies);
}

export function startExpedition(state: GameState, id: string, troops: Squad): ActionResult {
  const blocker = expeditionBlocker(state, id, troops);
  if (blocker) return fail(blocker);
  const def = EXPEDITION_MAP[id];
  if (!def) return fail('Unbekannter Feldzug');
  spend(state, def.supplies, 'military');
  const squad: Squad = {};
  for (const troop of TROOP_IDS) {
    const n = troops[troop] ?? 0;
    if (n <= 0) continue;
    squad[troop] = n;
    state.military.troops[troop] -= n;
  }
  const total = expeditionDuration(state, def);
  state.military.expedition = { id, troops: squad, left: total, total };
  return done;
}

/** Ruft das Heer kampflos zurück; der Proviant ist verbraucht. */
export function recallExpedition(state: GameState): ActionResult {
  const { expedition } = state.military;
  if (!expedition) return fail('Es ist kein Heer unterwegs');
  returnTroops(state, expedition.troops);
  return done;
}

function returnTroops(state: GameState, squad: Squad): void {
  for (const id of TROOP_IDS) state.military.troops[id] += squad[id] ?? 0;
  state.military.expedition = null;
}

function addReport(state: GameState, report: Omit<BattleReport, 'id' | 'at' | 'read'>): void {
  const { reports } = state.military;
  const id = nextId(state);
  reports.unshift({ id, at: state.time, read: false, ...report, ourPower: Math.round(report.ourPower), enemyPower: Math.round(report.enemyPower) });
  if (reports.length > MILITARY.reportLimit) reports.length = MILITARY.reportLimit;
  emit({ type: 'battle', report: id });
}

export function markReportsRead(state: GameState): void {
  for (const r of state.military.reports) r.read = true;
}

const VICTORY_CLOSE = 'Es war knapp. Als sich der Staub legte, standen deine Banner noch, und das ist alles, was in den Liedern vorkommen wird.';
const VICTORY_CLEAR = 'Der Feind hielt stand, bis er es nicht mehr tat. Deine Truppen kehren mit Beute und heiseren Stimmen heim.';
const VICTORY_CRUSHING = 'Manche Gegner sahen deine Reihen und erinnerten sich an dringende Verpflichtungen anderswo. Der Rest war schnell erledigt.';
const DEFEAT_CLOSE = 'Eine Stunde länger, eine Reihe mehr, und es wäre dein Tag gewesen. Der Rückzug gelang geordnet.';
const DEFEAT_CLEAR = 'Der Feind war stärker als gedacht. Die Hauptleute bliesen rechtzeitig zum Rückzug und haben gründlich Notizen gemacht.';

function finishExpedition(state: GameState): void {
  const run = state.military.expedition;
  if (!run) return;
  const def = EXPEDITION_MAP[run.id];
  if (!def) return returnTroops(state, run.troops);
  const result = battle(state, def, run.troops);
  const luck = 1 - BATTLE.luck + randomFrom(state) * 2 * BATTLE.luck;
  const ratio = result.ratio * luck;
  const victory = ratio >= 1;
  const losses = lossesFor(run.troops, lossRate(ratio, victory));
  // Verwundete legen die Waffen nieder und werden wieder freie Bewohner; die Einwohnerzahl sinkt nie durch Kämpfe.
  const back: Squad = {};
  for (const id of TROOP_IDS) back[id] = (run.troops[id] ?? 0) - (losses[id] ?? 0);

  let gains: Cost = {};
  if (victory) {
    const reward = expeditionReward(state, def.reward);
    gains = gainAll(state, reward.resources, 'military');
    grantXp(state, reward.xp);
    if (def.reward.effects) addEffect(state, def.reward.effects.name, def.reward.effects.effects, def.reward.effects.duration);
    state.military.expeditionsDone[def.id] = (state.military.expeditionsDone[def.id] ?? 0) + 1;
    count(state, 'victories');
  } else {
    grantXp(state, Math.round((def.reward.xp ?? 0) * BATTLE.defeatXp));
  }
  count(state, 'expeditions');
  returnTroops(state, back);

  const wounded = sumOf(losses);
  const story = victory ? (ratio >= 1.6 ? VICTORY_CRUSHING : ratio >= 1.15 ? VICTORY_CLEAR : VICTORY_CLOSE) : ratio >= 0.85 ? DEFEAT_CLOSE : DEFEAT_CLEAR;
  const aftermath = wounded === 0 ? 'Alle sind wohlbehalten zurück.'
    : wounded === 1 ? 'Eine verwundete Kämpferin legt die Waffen nieder und kehrt ins Dorfleben zurück.'
      : `${de(wounded)} Verwundete legen die Waffen nieder und kehren ins Dorfleben zurück.`;
  const loot = rewardText(gains);
  addReport(state, {
    title: def.name, victory, ourPower: result.ourPower * luck, enemyPower: result.enemyPower, losses, gains,
    text: `${story} ${aftermath}${loot ? ` Beute: ${loot}.` : ''}`,
  });
  addLog(state, 'ui:expedition', victory ? `Sieg: ${def.name}${loot ? ` (${loot})` : ''}` : `Rückzug: ${def.name}`, victory ? 'good' : 'bad');
}

// ───────────────────────────── Überfälle ─────────────────────────────

export interface HomeDefense { security: number; troops: number; outposts: number; total: number }

/** Verteidigung des Reiches gegen Überfälle; Truppen auf Expedition fehlen hier. */
export function homeDefense(state: GameState): HomeDefense {
  let troops = 0;
  for (const id of TROOP_IDS) {
    const n = state.military.troops[id];
    if (n <= 0) continue;
    const { attack, defense } = troopStats(state, id);
    troops += n * (defense * RAID.defenseFactor + attack * RAID.attackFactor);
  }
  const security = Math.max(0, derived(state).security) * RAID.securityFactor;
  let levels = 0;
  for (const region of Object.values(state.regions)) levels += Math.min(REGION.maxOutpost, region.outpost);
  const outposts = levels * RAID.outpostDefense * (1 + state.age * 0.5);
  return { security, troops, outposts, total: security + troops + outposts };
}

/** Mittlere Stärke des nächsten Überfalls: Zeitalter × Füllstand der Vorräte. */
export function raidStrength(state: GameState): number {
  const fill = RAID.targets.reduce((sum, res) => sum + Math.min(1, state.resources[res] / Math.max(1, capacity(state, res))), 0) / RAID.targets.length;
  return (RAID.strength[state.age] ?? 0) * (RAID.wealthMin + RAID.wealthSpan * fill);
}

export interface RaidForecast { active: boolean; strength: number; defense: HomeDefense; secondsLeft: number; warned: boolean; outlook: string }

/** Lageeinschätzung der Späher für die Oberfläche. */
export function raidForecast(state: GameState): RaidForecast {
  const strength = raidStrength(state), defense = homeDefense(state);
  const active = state.age >= RAID.fromAge;
  const secure = defense.total / Math.max(1, strength);
  const outlook = !active ? 'Die Grenzen sind ruhig' : secure >= 1 + RAID.variance ? 'Die Mauern halten jedem Überfall stand'
    : secure >= 1 - RAID.variance ? 'Ein Überfall könnte knapp ausgehen' : 'Das Reich ist verwundbar';
  return { active, strength, defense, secondsLeft: state.military.nextRaidIn, warned: active && state.military.nextRaidIn <= RAID.warning, outlook };
}

const RAIDERS = ['Wegelagerer aus den Hügeln', 'Söldner ohne Dienstherrn', 'Plünderer mit geschwärzten Gesichtern', 'Reiter ohne Banner', 'Hungrige Grenzräuber'] as const;

function resolveRaid(state: GameState): void {
  const strength = raidStrength(state) * (1 - RAID.variance + randomFrom(state) * 2 * RAID.variance);
  const defense = homeDefense(state).total;
  const who = RAIDERS[randomInt(state, 0, RAIDERS.length - 1)] ?? RAIDERS[0];
  const victory = defense >= strength;
  let gains: Cost = {};
  let text: string;
  let note: string;
  if (victory) {
    gains = { gold: gain(state, 'gold', minutesOf(state, 'gold', RAID.rewardGoldMinutes, RAID.rewardGold[state.age] ?? 0), 'raid') };
    grantXp(state, RAID.xp[state.age] ?? 0);
    addEffect(state, 'Stolz der Verteidiger', [{ mod: 'happiness.flat', add: 3 }], 600);
    count(state, 'raidsRepelled');
    note = `Überfall abgewehrt: ${who} zogen mit leeren Händen ab.`;
    text = `${who} kamen im Morgengrauen. Die Hörner der Wache waren schneller. Auf der Flucht ließen die Angreifer zurück, was sie schon anderswo gestohlen hatten.`;
  } else {
    const share = clamp(RAID.maxLoss * (1 - defense / Math.max(1, strength)) * 1.5, RAID.minLoss, RAID.maxLoss);
    const targets = [...RAID.targets].sort((a, b) => state.resources[b] * RESOURCE_MAP[b].baseValue - state.resources[a] * RESOURCE_MAP[a].baseValue).slice(0, RAID.stolenKinds);
    const stolen: Cost = {};
    for (const res of targets) {
      const taken = drain(state, res, Math.floor(state.resources[res] * share), 'raid');
      if (taken >= 1) stolen[res] = taken;
    }
    count(state, 'raidsLost');
    const list = rewardText(stolen);
    note = list ? `${who} haben Vorräte geraubt: ${list}.` : `${who} fanden leere Speicher vor und zogen weiter.`;
    text = `${who} überwanden die Wachen, griffen in die nächstbesten Speicher und verschwanden in der Nacht. Niemand wurde verletzt.${list ? ` Es fehlen: ${list}.` : ' Viel zu holen gab es nicht.'} Mehr Sicherheit oder Truppen in der Heimat schrecken sie künftig ab.`;
  }
  addReport(state, { title: victory ? 'Überfall abgewehrt' : 'Überfall auf die Speicher', victory, ourPower: defense, enemyPower: strength, losses: {}, gains, text });
  addLog(state, 'ui:shield', note, victory ? 'good' : 'bad');
}

// ───────────────────────────── Zeitschritt ─────────────────────────────

export function tickMilitary(state: GameState, dt: number): void {
  const m = state.military;
  feedTroops(state, dt);
  tickTraining(state, dt);
  if (m.expedition) {
    m.expedition.left = Math.max(0, m.expedition.left - dt);
    if (m.expedition.left <= 1e-9) finishExpedition(state);
  }
  if (state.age < RAID.fromAge) return;
  const before = m.nextRaidIn;
  m.nextRaidIn -= dt;
  if (before > RAID.warning && m.nextRaidIn <= RAID.warning) {
    addLog(state, 'ui:warning', 'Späher melden Lagerfeuer jenseits der Grenze. In wenigen Minuten könnte ein Überfall folgen.', 'neutral');
    emit({ type: 'notice', text: 'Späher melden einen nahenden Überfall', tone: 'neutral', icon: 'ui:shield' });
  }
  if (m.nextRaidIn <= 0) {
    resolveRaid(state);
    m.nextRaidIn = randomInt(state, RAID.interval[0], RAID.interval[1]);
  }
}

/** Truppen essen täglich mit; ohne Proviant kämpfen sie vorübergehend schwächer. */
function feedTroops(state: GameState, dt: number): void {
  const need = (troopSupplyPerMinute(state) * dt) / 60;
  if (need <= 0) return;
  if (drain(state, 'food', need) >= need * SUPPLY.threshold) return;
  const active = state.effects.find((e) => e.name === SUPPLY.effectName);
  if (active && active.until - state.time > SUPPLY.duration / 2) return;
  if (!active) addLog(state, 'res:food', 'Die Proviantkammer der Garnison ist leer. Hungrige Truppen kämpfen schlechter.', 'bad');
  addEffect(state, SUPPLY.effectName, SUPPLY.effects, SUPPLY.duration);
}

function tickTraining(state: GameState, dt: number): void {
  const { training, troops } = state.military;
  if (training.length === 0) return;
  let budget = dt * trainingSpeed(state);
  while (budget > 0 && training[0]) {
    const order = training[0];
    if (order.left > budget) {
      order.left -= budget;
      return;
    }
    budget -= order.left;
    troops[order.troop]++;
    count(state, 'recruited');
    order.count--;
    order.left = TROOP_MAP[order.troop].trainTime;
    if (order.count > 0) continue;
    training.shift();
    const plural = `${TROOP_MAP[order.troop].name} einsatzbereit`;
    addLog(state, `troop:${order.troop}`, `Ausbildung abgeschlossen: ${plural}.`, 'good');
    emit({ type: 'notice', text: plural, tone: 'good', icon: `troop:${order.troop}` });
  }
}
