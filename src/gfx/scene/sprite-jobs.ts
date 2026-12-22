/** Sprite-Aufträge als reine Daten – laufen im Web Worker oder ersatzweise im Hauptthread (ohne DOM). */
import type { BuildingTypeId, WonderId } from '../../game/types';
import { constructionModel, modelFor } from '../models/index';
import type { Tier } from '../models/types';
import { WONDER_MODELS } from '../models/wonders';
import { rasterize, type Raster } from '../raster';
import { SHADOW_ALPHA } from './grid';

export type SpriteJob =
  | { kind: 'building'; type: BuildingTypeId; tier: Tier; rot: number; frame: number; variant: number }
  | { kind: 'construction'; type: BuildingTypeId; tier: Tier; rot: number; progress: number; variant: number }
  | { kind: 'wonder'; id: WonderId; stage: number; rot: number };

export interface Halo { x: number; y: number; color: number; size: number }

type Pixels = Uint8ClampedArray<ArrayBuffer>;

export interface SpriteData {
  width: number;
  height: number;
  originX: number;
  originY: number;
  color: Pixels;
  shadow: Pixels | null;
  glow: Pixels | null;
  /** 1 = deckendes Pixel (Treffertest). */
  mask: Uint8Array<ArrayBuffer>;
  /** Lichthöfe relativ zum Ursprung. */
  halos: Halo[];
}

/** Bündelt leuchtende Pixel zu wenigen Lichthöfen. */
function findHalos(glow: Uint8ClampedArray, r: Raster): Halo[] {
  const cell = 14;
  const groups = new Map<number, { n: number; x: number; y: number; r: number; g: number; b: number }>();
  for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
    const i = (y * r.width + x) * 4;
    if (!glow[i + 3]) continue;
    const key = Math.floor(y / cell) * 64 + Math.floor(x / cell);
    let e = groups.get(key);
    if (!e) groups.set(key, (e = { n: 0, x: 0, y: 0, r: 0, g: 0, b: 0 }));
    e.n++; e.x += x; e.y += y; e.r += glow[i]!; e.g += glow[i + 1]!; e.b += glow[i + 2]!;
  }
  return [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 7).map((e) => ({
    x: Math.round(e.x / e.n) - r.originX, y: Math.round(e.y / e.n) - r.originY,
    color: ((e.r / e.n) << 16) | ((e.g / e.n) << 8) | (e.b / e.n | 0),
    size: e.n > 24 ? 2 : e.n > 6 ? 1 : 0,
  }));
}

/** Trennt Farbe, Bodenschatten, Leuchtebene und Treffermaske eines Rasters. */
export function splitRaster(r: Raster, shadow = true): SpriteData {
  const n = r.width * r.height;
  const color = new Uint8ClampedArray(r.rgba), dark = new Uint8ClampedArray(n * 4);
  const mask = new Uint8Array(n);
  let hasShadow = false;
  for (let i = 0; i < n; i++) {
    const a = color[i * 4 + 3]!;
    if (a === SHADOW_ALPHA) {
      const o = i * 4;
      dark[o] = 20;
      dark[o + 1] = 22;
      dark[o + 2] = 52;
      dark[o + 3] = 82;
      color[o + 3] = 0;
      hasShadow = true;
    } else if (a > 0) mask[i] = 1;
  }
  return {
    width: r.width, height: r.height, originX: r.originX, originY: r.originY, color, mask,
    shadow: shadow && hasShadow ? dark : null,
    glow: r.glow ? new Uint8ClampedArray(r.glow) : null,
    halos: r.glow ? findHalos(r.glow, r) : [],
  };
}

export function runJob(job: SpriteJob): SpriteData {
  switch (job.kind) {
    case 'building': return splitRaster(rasterize(modelFor(job.type).build({ tier: job.tier, frame: job.frame, variant: job.variant }).rotated(job.rot)));
    case 'construction': return splitRaster(rasterize(constructionModel(job.type, job.tier, job.progress, job.variant).rotated(job.rot)));
    case 'wonder': {
      const model = WONDER_MODELS[job.id] ?? (() => modelFor('wonder').build({ tier: 0, frame: 0 }));
      return splitRaster(rasterize(model(job.stage).rotated(job.rot)));
    }
  }
}
