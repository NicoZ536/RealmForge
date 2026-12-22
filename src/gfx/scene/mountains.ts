/**
 * Gebirge als durchgehendes Höhenfeld: Jede Felskachel wird aus derselben Höhenfunktion gezeichnet,
 * dadurch schließen Nachbarkacheln nahtlos an und können trotzdem einzeln tiefensortiert werden.
 */
import { HALF_H, HALF_W } from '../raster';
import { TILE } from '../voxel';
import { clampGrid, gridIndex, hash2 } from './grid';
import { BIG, MID, SMALL, WHITE, tex } from './noise';

/** Höchste vorkommende Erhebung in Pixeln. */
export const MOUNTAIN_MAX = 84;
/** Raster der Gipfel in Bodenpixeln. */
const PEAK = 58;

export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export class Mountains {
  private readonly tiles = new Map<number, Uint8Array>();

  /** Gipfel je Rasterzelle: x, y, Höhe. */
  private readonly peaks = new Map<number, readonly [number, number, number]>();

  constructor(private readonly distance: Float32Array, private readonly seed: number) {}

  private peak(cx: number, cy: number): readonly [number, number, number] {
    const key = (cy + 100) * 1000 + cx + 100;
    let p = this.peaks.get(key);
    if (!p) {
      p = [
        (cx + 0.5 + (hash2(cx, cy, this.seed + 21) - 0.5) * 0.7) * PEAK,
        (cy + 0.5 + (hash2(cx, cy, this.seed + 22) - 0.5) * 0.7) * PEAK,
        44 + hash2(cx, cy, this.seed + 23) * 40,
      ];
      this.peaks.set(key, p);
    }
    return p;
  }

  private dist(x: number, y: number): number {
    return this.distance[gridIndex(clampGrid(x), clampGrid(y))]!;
  }

  private rawHeight(X: number, Y: number): number {
    const gx = X / TILE - 0.5 + (tex(MID, X, Y) - 0.5) * 0.8;
    const gy = Y / TILE - 0.5 + (tex(MID, X + 70, Y + 130) - 0.5) * 0.8;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const tx = gx - ix, ty = gy - iy;
    const d = (this.dist(ix, iy) * (1 - tx) + this.dist(ix + 1, iy) * tx) * (1 - ty) + (this.dist(ix, iy + 1) * (1 - tx) + this.dist(ix + 1, iy + 1) * tx) * ty;
    if (d < 0.3) return 1 + (tex(WHITE, X >> 1, Y >> 1) > 0.6 ? 1 : 0);
    const foot = Math.min(1, (d - 0.3) / 0.45) * 8 + tex(MID, X + 40, Y + 9) * 5;
    // Kegelgipfel auf verwürfeltem Raster; Grate entstehen dort, wo sich Kegel schneiden.
    const cx = Math.floor(X / PEAK), cy = Math.floor(Y / PEAK);
    let peak = 0;
    const warp = (tex(BIG, X, Y) - 0.5) * 16 + (tex(MID, X, Y + 50) - 0.5) * 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = this.peak(cx + i, cy + j);
      const dx = X - p[0], dy = Y - p[1];
      // Mischung aus Kreis und Raute: ergibt kantige Flanken.
      const r = Math.sqrt(dx * dx + dy * dy) * 0.55 + (Math.abs(dx) + Math.abs(dy)) * 0.36 + warp;
      const h = p[2] - Math.max(0, r) * 1.55;
      if (h > peak) peak = h;
    }
    const roof = foot + Math.max(0, d - 0.75) * 17;
    let h = Math.min(roof, Math.max(foot, peak));
    h = Math.floor(h / 4 + (tex(SMALL, X, Y) - 0.5) * 0.9) * 4 + (tex(WHITE, X >> 1, Y >> 1) > 0.7 ? 1 : 0);
    return Math.max(1, Math.min(MOUNTAIN_MAX, h));
  }

  private tile(tx: number, ty: number): Uint8Array {
    const key = (ty + 512) * 4096 + tx + 512;
    let h = this.tiles.get(key);
    if (!h) {
      h = new Uint8Array(TILE * TILE);
      if (this.isRock(tx, ty)) {
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) h[y * TILE + x] = this.rawHeight(tx * TILE + x, ty * TILE + y);
      }
      this.tiles.set(key, h);
    }
    return h;
  }

  isRock(tx: number, ty: number): boolean {
    return this.dist(tx, ty) > 0;
  }

  /** Höhe an einer Kachelposition (Fließkomma), z. B. um Bäume auf Felsstufen zu setzen. */
  heightAt(fx: number, fy: number): number {
    return this.column(Math.floor(fx * TILE), Math.floor(fy * TILE));
  }

  private column(X: number, Y: number): number {
    return this.tile(X >> 4, Y >> 4)[(Y & 15) * TILE + (X & 15)]!;
  }

  /** Zeichnet eine Felskachel; (ox, oy) = Pixelposition der oberen Rautenspitze im Puffer. */
  paint(tx: number, ty: number, out: PixelBuffer, ox: number, oy: number): void {
    if (ox + HALF_W < 0 || ox - HALF_W > out.width || oy + 2 * HALF_H < 0 || oy - MOUNTAIN_MAX > out.height) return;
    const own = this.tile(tx, ty), right = this.tile(tx + 1, ty), left = this.tile(tx, ty + 1);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const px = ox + x - y, py = oy + ((x + y) >> 1);
        if (px < 0 || px > out.width) continue;
        const h = own[y * TILE + x]!;
        if (py < 0 || py - h >= out.height) continue;
        const X = tx * TILE + x, Y = ty * TILE + y;
        const hr = x < TILE - 1 ? own[y * TILE + x + 1]! : right[y * TILE]!;
        const hl = y < TILE - 1 ? own[(y + 1) * TILE + x]! : left[x]!;
        const n = tex(WHITE, X >> 1, Y >> 1);
        const snowLine = 47 + (tex(MID, X + 20, Y + 80) - 0.5) * 18;
        const snow = h > snowLine;
        const mossy = !snow && h < 24 && tex(MID, X, Y + 200) > 0.34 + h * 0.012;
        const dark = this.inShadow(X, Y, h) ? 0.8 : 1;
        const top = snow ? (n > 0.7 ? 0xffffff : 0xeef4f8) : mossy ? (n > 0.7 ? 0x8bb257 : n < 0.25 ? 0x64914a : 0x78a54f) : n > 0.75 ? 0xb9b0a2 : n < 0.2 ? 0x9b9388 : 0xaaa295;
        // Hangrichtung über mehrere Pixel gemittelt: linke Flanken hell, rechte dunkel, ohne Streifenmuster.
        const fallLeft = Math.max(0, h - this.column(X, Y + 5)) + 1, fallRight = Math.max(0, h - this.column(X + 5, Y)) + 1;
        const facing = Math.max(0, Math.min(1, 0.5 + ((fallLeft - fallRight) / (fallLeft + fallRight)) * 1.1));
        const lit = (0.7 + 0.32 * facing) * dark;
        this.put(out, px - 1, py - h, top, 0.35 + lit * 0.68);
        this.put(out, px, py - h, top, 0.32 + lit * 0.68);
        // Gesteinsfarbe in breiten Schichten, die leicht wellig verlaufen.
        const wave = tex(MID, X + Y, 40) * 6;
        for (let z = h - 1; z >= hl; z--) this.side(out, px - 1, py - z, z, h, snow, mossy, wave, lit * 1.03, X + (z >> 2) * 3);
        for (let z = h - 1; z >= hr; z--) this.side(out, px, py - z, z, h, snow, mossy, wave, lit * 0.93, Y + (z >> 2) * 3);
      }
    }
  }

  private side(out: PixelBuffer, x: number, y: number, z: number, h: number, snow: boolean, mossy: boolean, wave: number, light: number, along: number): void {
    const depth = h - z;
    let c = 0x9c948a, f = light;
    if (snow && depth < 5) c = 0xe2ebf3;
    else if (mossy && depth < 2) c = 0x668f48;
    else {
      const band = Math.floor((z + wave) / 5) % 3;
      f *= band === 0 ? 0.9 : band === 1 ? 1.04 : 0.98;
      if (tex(SMALL, along >> 1, z) > 0.72) f *= 0.84;
    }
    this.put(out, x, y, c, f);
  }

  private inShadow(X: number, Y: number, h: number): boolean {
    for (let s = 4; s <= 28; s += 6) {
      if (this.column(X - Math.round(s * 0.62), Y + Math.round(s * 0.34)) > h + 2 + s * 1.05) return true;
    }
    return false;
  }

  /** Schreibt ein Pixel; Schatten kippen ins Kühle. */
  private put(out: PixelBuffer, x: number, y: number, c: number, f: number): void {
    if (x < 0 || y < 0 || x >= out.width || y >= out.height) return;
    const o = (y * out.width + x) * 4, d = out.data;
    const t = f < 1 ? (1 - f) * 0.45 : 0;
    const k = f * (1 - t);
    d[o] = ((c >> 16) & 255) * k + 0x3a * t;
    d[o + 1] = ((c >> 8) & 255) * k + 0x36 * t;
    d[o + 2] = (c & 255) * k + 0x6c * t;
    d[o + 3] = 255;
  }
}
