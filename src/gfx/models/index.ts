import { BUILDING_MAP } from '../../game/data/buildings';
import type { BuildingTypeId } from '../../game/types';
import { COL, MAT, TILE, Voxels } from '../voxel';
import { CIVIC_MODELS } from './civic';
import { DECOR_MODELS } from './decor';
import { HOUSING_MODELS } from './housing';
import { PROCESSING_MODELS } from './processing';
import { PRODUCTION_MODELS } from './production';
import { REGIONAL_MODELS } from './regional';
import { SPECIAL_MODELS } from './special';
import type { BuildingModel, ModelRegistry, Tier } from './types';

export const MODELS: ModelRegistry = {
  ...HOUSING_MODELS, ...CIVIC_MODELS, ...PRODUCTION_MODELS, ...PROCESSING_MODELS, ...SPECIAL_MODELS, ...REGIONAL_MODELS, ...DECOR_MODELS,
};

/** Optische Ausbaustufe zu einer Gebäudestufe. */
export function visualTier(type: BuildingTypeId, level: number): Tier {
  const max = BUILDING_MAP[type].maxLevel;
  if (max <= 1) return 0;
  return Math.max(0, Math.min(3, Math.floor((4 * (Math.max(1, level) - 1)) / max))) as Tier;
}

/** Schlichtes Ersatzhaus, falls ein Modell fehlt (Tests stellen sicher, dass das nie vorkommt). */
function fallback(type: BuildingTypeId): BuildingModel {
  const [w, d] = BUILDING_MAP[type].size;
  return {
    build: () => {
      const m = new Voxels(w * TILE, d * TILE, 40);
      m.box(3, 3, 0, w * TILE - 6, d * TILE - 6, 10, MAT.plaster());
      m.gable(2, 2, 9, w * TILE - 4, d * TILE - 4, 'x', MAT.shingles(COL.redRoof), MAT.plaster(), 0.8);
      return m;
    },
  };
}

export const modelFor = (type: BuildingTypeId): BuildingModel => MODELS[type] ?? fallback(type);

/** Gerüst mit wachsendem Rohbau; `progress` 0..1. */
export function constructionModel(type: BuildingTypeId, tier: Tier, progress: number, variant = 0): Voxels {
  const full = modelFor(type).build({ tier, frame: 0, variant });
  const top = full.height();
  const cut = Math.max(2, Math.floor(top * Math.min(1, 0.12 + progress * 0.88)));
  const m = full.clip(cut);
  const pole = MAT.flat(COL.lightWood);
  const h = Math.min(m.h - 1, Math.max(8, Math.min(top + 1, cut + 7)));
  const [x1, y1] = [m.w - 2, m.d - 2];
  for (const [x, y] of [[1, 1], [x1, 1], [1, y1], [x1, y1], [Math.floor(x1 / 2), y1], [x1, Math.floor(y1 / 2)]] as const) m.box(x, y, 0, 1, 1, h, pole);
  for (let z = 6; z < h; z += 8) {
    for (let x = 1; x <= x1; x++) m.set(x, y1, z, pole);
    for (let y = 1; y <= y1; y++) m.set(x1, y, z, pole);
  }
  m.box(2, y1 - 1, 0, 5, 2, 3, MAT.planks(COL.lightWood));
  m.box(x1 - 6, y1 - 1, 0, 4, 2, 2, MAT.stone());
  return m;
}
