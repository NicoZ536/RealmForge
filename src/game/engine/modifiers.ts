import { ACHIEVEMENT_MAP } from '../data/achievements';
import { AGES } from '../data/ages';
import { BUILDING_MAP } from '../data/buildings';
import { KINGDOM_MAP } from '../data/kingdoms';
import { REGION } from '../data/balance-world';
import { HERITAGE_MAP, PERK_MAP } from '../data/prestige';
import { REGION_MAP } from '../data/regions';
import { TALENT_MAP } from '../data/talents';
import { TECH_MAP } from '../data/techs';
import { GLORY, WONDER_MAP } from '../data/wonders';
import type { Effect, GameState, KingdomId, ModKey, RegionId, WonderId } from '../types';
import { staffing } from './staffing';

export type ModTable = ReadonlyMap<ModKey, number>;

export interface EffectSource {
  name: string;
  effects: readonly Effect[];
  /** Multiplikator auf alle Effekte der Quelle. */
  scale: number;
}

/** Alle aktiven Quellen von Modifikatoren – auch für die Aufschlüsselung in der Oberfläche. */
export function collectSources(state: GameState): EffectSource[] {
  const out: EffectSource[] = [];
  const push = (name: string, effects: readonly Effect[] | undefined, scale = 1) => {
    if (effects && effects.length > 0 && scale !== 0) out.push({ name, effects, scale });
  };
  for (const age of AGES) if (age.index <= state.age) push(age.name, age.effects);
  for (const id of state.research.done) push(TECH_MAP[id]?.name ?? id, TECH_MAP[id]?.effects);
  for (const [id, rank] of Object.entries(state.talents)) push(TALENT_MAP[id]?.name ?? id, TALENT_MAP[id]?.effectsPerRank, rank);
  for (const [id, rank] of Object.entries(state.prestige.perks)) push(PERK_MAP[id]?.name ?? id, PERK_MAP[id]?.effectsPerRank, rank);
  if (state.prestige.heritage) push(HERITAGE_MAP[state.prestige.heritage]?.name ?? 'Erbe', HERITAGE_MAP[state.prestige.heritage]?.effects);
  for (const [id, tier] of Object.entries(state.quests.achievements)) push(ACHIEVEMENT_MAP[id]?.name ?? id, ACHIEVEMENT_MAP[id]?.effectsPerTier, tier);
  for (const id of Object.keys(state.regions) as RegionId[]) {
    const region = state.regions[id];
    const def = REGION_MAP[id];
    if (!def) continue;
    if (region.status === 'claimed') push(def.name, def.effects);
    if (region.challengeDone) push(def.challenge.name, def.challenge.effects);
  }
  push('Außenposten', REGION.outpostEffectsPerLevel, Object.values(state.regions).reduce((sum, r) => sum + r.outpost, 0));
  for (const id of Object.keys(state.kingdoms) as KingdomId[]) {
    const kingdom = state.kingdoms[id];
    if (!KINGDOM_MAP[id]) continue;
    if (kingdom.treaty) push(`Handelsvertrag ${KINGDOM_MAP[id].name}`, KINGDOM_MAP[id].treatyEffects);
    if (kingdom.alliance) push(`Bündnis ${KINGDOM_MAP[id].name}`, KINGDOM_MAP[id].allianceEffects);
  }
  for (const id of Object.keys(state.wonders) as WonderId[]) {
    WONDER_MAP[id]?.stages.forEach((stage, i) => {
      if (i < state.wonders[id].stage) push(`${WONDER_MAP[id].name}: ${stage.name}`, stage.effects);
    });
  }
  if (state.gloryLevel > 0) push('Ruhmesprojekte', GLORY.effectsPerLevel, state.gloryLevel);
  for (const b of state.buildings) {
    if (b.level > 0 && !b.paused) push(BUILDING_MAP[b.type].name, BUILDING_MAP[b.type].effectsPerLevel, b.level * staffing(b));
  }
  for (const effect of state.effects) push(effect.name, effect.effects);
  return out;
}

export function buildModTable(state: GameState): ModTable {
  const table = new Map<ModKey, number>();
  for (const source of collectSources(state)) {
    for (const e of source.effects) table.set(e.mod, (table.get(e.mod) ?? 0) + e.add * source.scale);
  }
  return table;
}
