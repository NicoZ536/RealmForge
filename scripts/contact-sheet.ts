/**
 * Kontaktbogen der Voxelmodelle.
 *   npx tsx scripts/contact-sheet.ts <ausgabe.png> <typ[,typ…]|housing|production|…|all> [scale=3] [rots=1|4]
 * Je Zeile ein Gebäude: Ausbaustufen 0–3 (bzw. alle Drehungen der Stufe 1), dahinter der Bauzustand.
 */
import { BUILDINGS } from '../src/game/data/buildings';
import type { BuildingTypeId } from '../src/game/types';
import { constructionModel, modelFor } from '../src/gfx/models/index';
import type { Tier } from '../src/gfx/models/types';
import { rasterize, type Raster } from '../src/gfx/raster';
import { Surface } from './lib/png';

const [out = '.art/sheet.png', what = 'all', scaleArg = '3', rots = '1'] = process.argv.slice(2);
const scale = Number(scaleArg);
const types: BuildingTypeId[] = BUILDINGS.filter((b) => what === 'all' || b.category === what || what.split(',').includes(b.id)).map((b) => b.id);

const rows: Raster[][] = types.map((type) => {
  const max = BUILDINGS.find((b) => b.id === type)!.maxLevel;
  const tiers: Tier[] = max <= 1 ? [0] : [0, 1, 2, 3];
  if (rots === '4') return [0, 1, 2, 3].map((r) => rasterize(modelFor(type).build({ tier: tiers[Math.min(1, tiers.length - 1)]!, frame: 0 }).rotated(r)));
  return [...tiers.map((tier) => rasterize(modelFor(type).build({ tier, frame: 0 }))), rasterize(constructionModel(type, 0, 0.45))];
});
const colW = Math.max(...rows.flat().map((r) => r.width)) + 4;
const heights = rows.map((r) => Math.max(...r.map((s) => s.height)) + 6);
const cols = Math.max(...rows.map((r) => r.length));
const sheet = new Surface(colW * cols * scale, heights.reduce((a, b) => a + b, 0) * scale);
let y = 0;
rows.forEach((row, i) => {
  row.forEach((s, c) => sheet.blit(s, (c * colW + 2) * scale, (y + heights[i]! - s.height - 2) * scale, scale));
  y += heights[i]!;
});
sheet.save(out);
console.log(`${out}: ${types.join(', ')} (${sheet.width}×${sheet.height})`);
