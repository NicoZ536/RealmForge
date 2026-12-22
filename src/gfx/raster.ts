import { GLOW, TILE, type Voxels, shade } from './voxel';

/** Fertig gerasterter Sprite: reine Pixeldaten ohne DOM-Abhängigkeit. */
export interface Raster {
  width: number;
  height: number;
  /** Farbebene inkl. weichem Bodenschatten. */
  rgba: Uint8ClampedArray;
  /** Leuchtende Pixel (für Nachtstimmung), sonst null. */
  glow: Uint8ClampedArray | null;
  /** Pixelposition des Kachelursprungs (obere Rautenspitze der Kachel x=0,y=0) im Sprite. */
  originX: number;
  originY: number;
}

export interface RasterOptions {
  shadow?: boolean;
  outline?: boolean;
}

/** Richtung zum Licht: von links oben im Bild. */
const LIGHT = [-0.62, 0.34, 1.25] as const;
const COOL = 0x2b2350;
const WARM = 0xfff0c8;

function tint(c: number, f: number): number {
  // Schatten kippen ins Kühle, Lichter ins Warme – das gibt der Szene Tiefe.
  const base = shade(c, f);
  const target = f < 1 ? COOL : WARM;
  const t = f < 1 ? (1 - f) * 0.34 : Math.min(0.2, (f - 1) * 0.7);
  const ch = (s: number) => Math.round(((base >> s) & 255) * (1 - t) + ((target >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function shadowed(m: Voxels, x: number, y: number, z: number): boolean {
  for (let s = 1.4; s < 130; s += 0.8) {
    const pz = z + LIGHT[2] * s;
    if (pz >= m.h) return false;
    const px = Math.floor(x + LIGHT[0] * s), py = Math.floor(y + LIGHT[1] * s);
    if (px < -1 || py > m.d) return false;
    if (m.get(px, py, Math.floor(pz))) return true;
  }
  return false;
}

/**
 * Rastert ein Voxelmodell in 2:1-Isometrie. Bildschirm: sx = x − y, sy = (x + y)/2 − z.
 * Pro Pixel wird genau ein Sichtstrahl verfolgt; dadurch entsteht scharfe Pixel-Art ohne Treppenrauschen.
 */
export function rasterize(m: Voxels, options: RasterOptions = {}): Raster {
  const { shadow = true, outline = true } = options;
  const top = m.height();
  const pad = 2;
  const shadowReach = shadow ? Math.ceil(top * 0.8) : 0;
  const originX = m.d + pad;
  const originY = top + pad;
  const width = m.w + m.d + pad * 2 + shadowReach;
  const height = Math.ceil((m.w + m.d) / 2) + top + pad * 2;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const glow = new Uint8ClampedArray(width * height * 4);
  const depth = new Float32Array(width * height).fill(-1e6);
  const kind = new Uint8Array(width * height); // 1 oben, 2 links (+y), 3 rechts (+x)
  let hasGlow = false;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const u = px + 0.5 - originX;
      const v = py + 0.5 - originY;
      const fx = v + top + u / 2, fy = v + top - u / 2;
      let x = Math.floor(fx), y = Math.floor(fy), z = top - 1;
      const o = py * width + px;
      let hit = 0, face = 0;
      const xFirst = fx - x < fy - y;
      // Strahl läuft entlang (−1,−1,−1); je Schritt werden die drei Zellgrenzen in fester Reihenfolge gekreuzt.
      // Einstieg von oben:
      if (top > 0) {
        hit = m.get(x, y, z);
        face = 1;
        while (!hit && z >= 0) {
          if (xFirst) x--; else y--;
          hit = m.get(x, y, z);
          face = xFirst ? 3 : 2;
          if (hit) break;
          if (xFirst) y--; else x--;
          hit = m.get(x, y, z);
          face = xFirst ? 2 : 3;
          if (hit) break;
          z--;
          if (z < 0) break;
          hit = m.get(x, y, z);
          face = 1;
          if (x < 0 && y < 0) break;
        }
      }
      if (hit) {
        const color = hit & 0xffffff;
        depth[o] = x + y + z;
        kind[o] = face;
        let f: number;
        if (hit & GLOW) {
          f = 1.05;
          hasGlow = true;
          glow.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], o * 4);
        } else {
          f = face === 1 ? 1.1 : face === 2 ? 0.93 : 0.7;
          // Zelle vor der getroffenen Fläche für Umgebungsverdeckung.
          const ox = face === 3 ? x + 1 : x, oy = face === 2 ? y + 1 : y, oz = face === 1 ? z + 1 : z;
          let ao = 0;
          if (face === 1) {
            if (m.get(ox - 1, oy, oz)) ao++;
            if (m.get(ox + 1, oy, oz)) ao++;
            if (m.get(ox, oy - 1, oz)) ao++;
            if (m.get(ox, oy + 1, oz)) ao++;
          } else {
            if (m.get(ox, oy, oz + 1)) ao += 1.4;
            if (oz > 0 ? m.get(ox, oy, oz - 1) : 1) ao++;
          }
          f *= 1 - ao * 0.075;
          if (face !== 3 && shadowed(m, ox + 0.5, oy + 0.5, oz + 0.5)) f *= 0.74;
        }
        const c = f === 1.05 ? color : tint(color, f);
        rgba.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], o * 4);
      } else if (shadow) {
        // Bodenebene z = 0
        const gx = v + u / 2, gy = v - u / 2;
        if (shadowed(m, gx, gy, 0)) rgba.set([24, 18, 48, 84], o * 4);
      }
    }
  }

  if (outline) applyOutline(rgba, depth, kind, width, height);
  return { width, height, rgba, glow: hasGlow ? glow : null, originX, originY };
}

function applyOutline(rgba: Uint8ClampedArray, depth: Float32Array, kind: Uint8Array, w: number, h: number): void {
  const src = rgba.slice();
  const solid = (i: number) => (kind[i] ?? 0) > 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const around = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      if (!solid(i)) {
        // Außenkontur in abgedunkelter Nachbarfarbe (Selout).
        const n = around.find((j) => j >= 0 && solid(j));
        if (n === undefined) continue;
        rgba[i * 4] = (src[n * 4]! * 0.26 + 18) | 0;
        rgba[i * 4 + 1] = (src[n * 4 + 1]! * 0.22 + 10) | 0;
        rgba[i * 4 + 2] = (src[n * 4 + 2]! * 0.28 + 24) | 0;
        rgba[i * 4 + 3] = 255;
        continue;
      }
      // Innenkanten an Tiefensprüngen und helle Kanten an Dach-/Mauerkronen.
      let f = 1;
      for (const j of around) if (j >= 0 && solid(j) && depth[j]! - depth[i]! > 5) f = Math.min(f, 0.72);
      const below = y < h - 1 ? i + w : -1;
      if (f === 1 && kind[i] === 1 && below >= 0 && solid(below) && kind[below] !== 1 && Math.abs(depth[below]! - depth[i]!) < 3) f = 1.14;
      if (f !== 1) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.min(255, src[i * 4 + c]! * f);
    }
  }
}

export const HALF_W = TILE; // halbe Rautenbreite einer Kachel in Pixeln
export const HALF_H = TILE / 2;
/** Kachelkoordinate → Weltpixel (obere Rautenspitze). */
export const tileToWorld = (x: number, y: number): { x: number; y: number } => ({ x: (x - y) * HALF_W, y: (x + y) * HALF_H });
export const worldToTile = (wx: number, wy: number): { x: number; y: number } => ({
  x: (wx / HALF_W + wy / HALF_H) / 2,
  y: (wy / HALF_H - wx / HALF_W) / 2,
});
