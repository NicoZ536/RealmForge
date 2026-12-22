import { BUILDINGS } from '../game/data/buildings';
import type { BuildingTypeId, KingdomId } from '../game/types';
import { paintCrest } from './icons/crests';
import { PROFESSION_ICONS, TROOP_ICONS } from './icons/people';
import { RESOURCE_ICONS } from './icons/resources';
import { FALLBACK_ICON, GATHER_ICONS, HAPPY_ICONS, NAV_ICONS, TALENT_ICONS, TECH_ICONS, UI_ICONS } from './icons/symbols';
import { modelFor } from './models/index';
import { type PixelRaster, Pix, crop } from './pixel';
import { rasterize } from './raster';

/** Schlüssel nach docs/ARCHITECTURE.md, z. B. „res:wood“, „ui:check“, „building:farm“. */
export type IconName = string;
type Painter = (p: Pix) => void;

export const ICON_SIZE = 24;
export const CREST_SIZE = 32;

const CRESTS: readonly KingdomId[] = ['aldermark', 'veyra', 'thornwall', 'sunhold', 'frostgard'];
const painters = new Map<IconName, { size: number; paint: Painter }>();
const register = (prefix: string, set: Record<string, Painter>): void => {
  for (const [key, paint] of Object.entries(set)) painters.set(`${prefix}:${key}`, { size: ICON_SIZE, paint });
};
register('res', RESOURCE_ICONS);
register('gather', GATHER_ICONS);
register('prof', PROFESSION_ICONS);
register('tech', TECH_ICONS);
register('talent', TALENT_ICONS);
register('troop', TROOP_ICONS);
register('happy', HAPPY_ICONS);
register('nav', NAV_ICONS);
register('ui', UI_ICONS);
for (const id of CRESTS) painters.set(`crest:${id}`, { size: CREST_SIZE, paint: (p) => paintCrest(p, id) });

const BUILDING_TYPES = new Map<string, number>(BUILDINGS.map((b) => [b.id, b.maxLevel]));

/** Alle unterstützten Namen einschließlich der Gebäudesprites. */
export const ICON_NAMES: readonly IconName[] = [...painters.keys(), ...BUILDINGS.map((b) => `building:${b.id}`)];
const known = new Set(ICON_NAMES);
export const hasIcon = (name: IconName): boolean => known.has(name);

function buildingIcon(type: BuildingTypeId, maxLevel: number): PixelRaster {
  const model = modelFor(type).build({ tier: maxLevel > 1 ? 1 : 0, frame: 0 });
  return crop(rasterize(model, { shadow: false }));
}

const cache = new Map<IconName, PixelRaster>();
/** Liegen die Pixel schon vor? Gebäude kosten beim ersten Mal bis zu 50 ms. */
export const iconReady = (name: IconName): boolean => cache.has(name);
/** Reine Pixeldaten eines Icons. Unbekannte Namen liefern ein gut sichtbares Fragezeichen. */
export function iconRaster(name: IconName): PixelRaster {
  const hit = cache.get(name);
  if (hit) return hit;
  const entry = painters.get(name);
  const maxLevel = name.startsWith('building:') ? BUILDING_TYPES.get(name.slice(9)) : undefined;
  let made: PixelRaster;
  if (maxLevel !== undefined) made = buildingIcon(name.slice(9) as BuildingTypeId, maxLevel);
  else {
    const size = entry?.size ?? ICON_SIZE;
    const p = new Pix(size, size);
    (entry?.paint ?? FALLBACK_ICON)(p);
    made = p.outline();
  }
  cache.set(name, made);
  return made;
}
