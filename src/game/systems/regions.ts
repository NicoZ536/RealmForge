import { REGION } from '../data/balance-world';
import { HOME_REGION, REGION_IDS, REGION_MAP } from '../data/regions';
import type { ActionResult, Cost, GameState, RegionId } from '../types';
import { mod, touch } from '../engine/derived';
import { addLog } from '../engine/effects';
import { requirementText, unmetRequirements } from '../engine/metrics';
import { canAfford, count, missingText, scaleCost, spend } from '../engine/resources';
import { emit } from '../engine/signals';
import { armyPower } from './military';
import { grantXp } from './progression';

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const done: ActionResult = { ok: true, value: undefined };
const known = (id: RegionId): boolean => id in REGION_MAP;
const affordable = (state: GameState, cost: Cost): string | null => (canAfford(state, cost) ? null : missingText(state, cost));
const powerText = (min: number): string => `Benötigt Heeresstärke ${min.toLocaleString('de-DE')}`;
const regionXp = (id: RegionId): number => REGION.exploreXp[REGION_MAP[id].age] ?? 0;
const buildFactor = (state: GameState): number => Math.max(0.3, 1 + mod(state, 'build.cost'));

// ───────────────────────────── Erkunden ─────────────────────────────

export interface Exploration {
  region: RegionId;
  /** 0..1 */
  progress: number;
  /** Verbleibende Sekunden beim aktuellen Tempo. */
  secondsLeft: number;
}

const exploreSpeed = (state: GameState): number => Math.max(0.2, 1 + mod(state, 'expedition.speed'));
/** Dauer der Erkundung in Sekunden beim aktuellen Tempo. */
export const exploreDuration = (state: GameState, id: RegionId): number => REGION_MAP[id].explore.time / exploreSpeed(state);

/** Laufende Erkundung oder null. */
export function currentExploration(state: GameState): Exploration | null {
  const region = REGION_IDS.find((id) => state.regions[id].status === 'exploring');
  if (!region) return null;
  const left = state.regions[region].exploreLeft;
  return { region, progress: 1 - left / Math.max(1, REGION_MAP[region].explore.time), secondsLeft: left / exploreSpeed(state) };
}

/** Null = Erkundung möglich, sonst Begründung. */
export function exploreBlocker(state: GameState, id: RegionId): string | null {
  if (!known(id)) return 'Unbekannte Region';
  const def = REGION_MAP[id];
  const region = state.regions[id];
  if (region.status === 'exploring') return 'Kundschafter sind bereits unterwegs';
  if (region.status !== 'unknown') return 'Bereits entdeckt';
  if (state.age < def.age) return requirementText({ metric: 'age', min: def.age });
  const unmet = unmetRequirements(state, def.requires);
  if (unmet[0]) return requirementText(unmet[0]);
  if (!def.links.some((l) => state.regions[l].status === 'claimed')) {
    return `Erschließe zuerst eine Nachbarregion: ${def.links.map((l) => REGION_MAP[l].name).join(' oder ')}`;
  }
  if (currentExploration(state)) return 'Deine Kundschafter sind noch unterwegs';
  return affordable(state, def.explore.cost);
}

export function exploreRegion(state: GameState, id: RegionId): ActionResult {
  const blocker = exploreBlocker(state, id);
  if (blocker) return fail(blocker);
  spend(state, REGION_MAP[id].explore.cost, 'region');
  const region = state.regions[id];
  region.status = 'exploring';
  region.exploreLeft = REGION_MAP[id].explore.time;
  touch(state);
  return done;
}

export function tickRegions(state: GameState, dt: number): void {
  for (const id of REGION_IDS) {
    const region = state.regions[id];
    if (region.status !== 'exploring') continue;
    region.exploreLeft = Math.max(0, region.exploreLeft - dt * exploreSpeed(state));
    if (region.exploreLeft > 1e-9) return;
    region.exploreLeft = 0;
    region.status = 'discovered';
    touch(state);
    count(state, 'explored');
    grantXp(state, regionXp(id));
    addLog(state, 'nav:map', `Die Kundschafter sind zurück: ${REGION_MAP[id].name} ist entdeckt.`, 'good');
    emit({ type: 'regionDiscovered', region: id });
    return;
  }
}

// ───────────────────────────── Erschließen und Ausbauen ─────────────────────────────

export function claimBlocker(state: GameState, id: RegionId): string | null {
  if (!known(id)) return 'Unbekannte Region';
  const def = REGION_MAP[id];
  const status = state.regions[id].status;
  if (status === 'claimed') return 'Bereits erschlossen';
  if (status !== 'discovered') return 'Diese Region muss erst erkundet werden';
  if (armyPower(state) < def.claim.minPower) return powerText(def.claim.minPower);
  return affordable(state, def.claim.cost);
}

export function claimRegion(state: GameState, id: RegionId): ActionResult {
  const blocker = claimBlocker(state, id);
  if (blocker) return fail(blocker);
  spend(state, REGION_MAP[id].claim.cost, 'region');
  state.regions[id].status = 'claimed';
  touch(state);
  count(state, 'claimed');
  grantXp(state, regionXp(id) * REGION.claimXpFactor);
  addLog(state, 'ui:outpost', `${REGION_MAP[id].name} gehört nun zu deinem Reich.`, 'good');
  return done;
}

/** Kosten der nächsten Straßenstufe. */
export const roadUpgradeCost = (state: GameState, id: RegionId): Cost =>
  scaleCost(REGION_MAP[id].roadCost, REGION.roadGrowth ** state.regions[id].road * buildFactor(state));

/** Kosten der nächsten Außenpostenstufe. */
export const outpostUpgradeCost = (state: GameState, id: RegionId): Cost =>
  scaleCost(REGION_MAP[id].outpostCost, REGION.outpostGrowth ** state.regions[id].outpost * buildFactor(state));

export function roadBlocker(state: GameState, id: RegionId): string | null {
  if (!known(id)) return 'Unbekannte Region';
  if (id === HOME_REGION) return 'Wege in der Heimat baust du auf der Dorfkarte';
  if (state.regions[id].status !== 'claimed') return 'Region noch nicht erschlossen';
  if (state.regions[id].road >= REGION.maxRoad) return 'Straße ist voll ausgebaut';
  return affordable(state, roadUpgradeCost(state, id));
}

export function upgradeRoad(state: GameState, id: RegionId): ActionResult {
  const blocker = roadBlocker(state, id);
  if (blocker) return fail(blocker);
  spend(state, roadUpgradeCost(state, id), 'region');
  state.regions[id].road++;
  touch(state);
  count(state, 'roads');
  grantXp(state, Math.round(regionXp(id) * REGION.roadXpFactor * state.regions[id].road));
  return done;
}

export function outpostBlocker(state: GameState, id: RegionId): string | null {
  if (!known(id)) return 'Unbekannte Region';
  if (id === HOME_REGION) return 'Die Heimat wird vom Rathaus aus verwaltet';
  if (state.regions[id].status !== 'claimed') return 'Region noch nicht erschlossen';
  if (state.regions[id].outpost >= REGION.maxOutpost) return 'Außenposten ist voll ausgebaut';
  return affordable(state, outpostUpgradeCost(state, id));
}

export function upgradeOutpost(state: GameState, id: RegionId): ActionResult {
  const blocker = outpostBlocker(state, id);
  if (blocker) return fail(blocker);
  spend(state, outpostUpgradeCost(state, id), 'region');
  state.regions[id].outpost++;
  touch(state);
  count(state, 'outposts');
  grantXp(state, Math.round(regionXp(id) * REGION.outpostXpFactor * state.regions[id].outpost));
  return done;
}

/** Produktionsbonus regionaler Gebäude durch Straße und Außenposten (Anteil). */
export const regionProductionBonus = (state: GameState, id: RegionId): number =>
  state.regions[id].road * REGION.roadBonus + state.regions[id].outpost * REGION.outpostBonus;

/** Summe aller Außenpostenstufen. */
export const outpostLevels = (state: GameState): number => REGION_IDS.reduce((sum, id) => sum + state.regions[id].outpost, 0);

// ───────────────────────────── Herausforderungen ─────────────────────────────

export function challengeBlocker(state: GameState, id: RegionId): string | null {
  if (!known(id)) return 'Unbekannte Region';
  const { challenge } = REGION_MAP[id];
  if (state.regions[id].status !== 'claimed') return 'Region noch nicht erschlossen';
  if (state.regions[id].challengeDone) return 'Herausforderung bereits gemeistert';
  const unmet = unmetRequirements(state, challenge.requirements);
  if (unmet[0]) return requirementText(unmet[0]);
  if (challenge.minPower && armyPower(state) < challenge.minPower) return powerText(challenge.minPower);
  return affordable(state, challenge.cost);
}

export function completeChallenge(state: GameState, id: RegionId): ActionResult {
  const blocker = challengeBlocker(state, id);
  if (blocker) return fail(blocker);
  const { challenge } = REGION_MAP[id];
  spend(state, challenge.cost, 'region');
  state.regions[id].challengeDone = true;
  touch(state);
  count(state, 'challenges');
  grantXp(state, regionXp(id) * REGION.challengeXpFactor);
  addLog(state, 'ui:trophy', `Gemeistert: ${challenge.name}. ${challenge.rewardText}`, 'good');
  return done;
}
