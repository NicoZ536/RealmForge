import type { BuildingTypeId } from '../../game/types';
import { modelFor } from '../models/index';
import { NATURE_MODELS } from '../models/nature';
import type { Tier } from '../models/types';
import { type Mask, Pix, bayer, blend, noise, ramp, scaleColor, wave } from '../pixel';
import { type Raster, rasterize } from '../raster';

export const W = 176;
export const H = 96;

// ───────────────────────────── Himmel und Wetter ─────────────────────────────

/** Senkrechter Verlauf mit geordneter Rasterung zwischen wenigen Farbstufen. */
export function sky(p: Pix, stops: readonly (readonly [y: number, color: number])[], steps = 16): void {
  const last = stops[stops.length - 1]!;
  const at = (y: number): number => {
    for (let i = 1; i < stops.length; i++) {
      const [y0, c0] = stops[i - 1]!, [y1, c1] = stops[i]!;
      if (y <= y1) return blend(c0, c1, Math.max(0, (y - y0) / (y1 - y0)));
    }
    return last[1];
  };
  const span = last[0] - stops[0]![0], band = span / steps;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    p.set(x, y, y > last[0] ? last[1] : at(stops[0]![0] + Math.floor((y - stops[0]![0]) / band + bayer(x, y)) * band));
  }
}

/** Weicher Lichtschein, gerastert in wenigen Stufen. */
export function glow(p: Pix, cx: number, cy: number, r: number, color: number, strength = 0.6, ry = r): void {
  for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(p.height, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(p.width, cx + r); x++) {
    const d = Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - cy) / ry);
    if (d >= 1 || p.alpha(x, y) === 0) continue;
    const a = Math.floor((1 - d) ** 1.5 * 6 + bayer(x, y)) / 6;
    if (a > 0) {
      // Additiv, damit dunkle Flächen aufleuchten statt zu vergrauen.
      const c = p.color(x, y), k = a * strength;
      const ch = (s: number) => Math.min(255, Math.round(((c >> s) & 255) + ((color >> s) & 255) * k * (1 - (((c >> s) & 255) / 255) * 0.55)));
      p.set(x, y, (ch(16) << 16) | (ch(8) << 8) | ch(0));
    }
  }
}

export function sun(p: Pix, cx: number, cy: number, r: number, color: number, halo: number, reach = r * 4): void {
  glow(p, cx, cy, reach, halo, 0.7);
  p.fill(color, (m) => m.ellipse(cx, cy, r));
  p.fill(blend(color, 0xffffff, 0.5), (m) => m.ellipse(cx - r * 0.12, cy - r * 0.12, r * 0.74));
}
export function moon(p: Pix, cx: number, cy: number, r: number): void {
  glow(p, cx, cy, r * 4.5, 0x8fa8ff, 0.5);
  p.part(0xf2efdc, (m) => m.ellipse(cx, cy, r), { round: r, edge: false, bias: 0.12 });
  p.fill(0xcfcbc0, (m) => m.ellipse(cx + r * 0.3, cy + r * 0.2, r * 0.24).ellipse(cx - r * 0.35, cy + r * 0.4, r * 0.16).ellipse(cx - r * 0.1, cy - r * 0.45, r * 0.18));
}
export function stars(p: Pix, count: number, bottom: number, seed = 1): void {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(noise(i, 1, seed) * W), y = Math.floor(noise(i, 2, seed) ** 1.3 * bottom), b = noise(i, 3, seed);
    p.set(x, y, b > 0.6 ? 0xffffff : 0xb9c6ff, 0.45 + b * 0.55);
    if (b > 0.93) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) p.set(x + dx, y + dy, 0xcfd8ff, 0.5);
  }
}
/** Haufenwolke mit flacher Unterseite. */
export function cloud(p: Pix, cx: number, by: number, w: number, tone: number, seed = 1, shadow = 0.3): void {
  const draw = (m: Mask): void => {
    const n = Math.max(3, Math.round(w / 9));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, r = (0.45 + Math.sin(t * Math.PI) * 0.75 + noise(i, 7, seed) * 0.35) * w * 0.17;
      m.ellipse(cx - w / 2 + t * w, by - r * 0.62, r * 1.15, r);
    }
    m.cut((k) => k.rect(0, by, W, H));
  };
  p.fill(tone, draw);
  // Unterseite im Schatten, Kronen im Licht
  p.fill((x, y) => (by - y < w * 0.1 + bayer(x, y) * 3 ? blend(tone, 0x3a3468, shadow) : tone), draw);
  const m = p.mask(draw);
  p.fill(blend(tone, 0xffffff, shadow > 0.4 ? 0.16 : 0.6), (k) => k.where((x, y) => m.has(Math.floor(x), Math.floor(y)) && !m.has(Math.floor(x) - 1, Math.floor(y) - 1) && by - y > w * 0.1));
}
export function rays(p: Pix, x: number, y: number, color: number, angles: readonly number[], spread = 0.06, length = 170, alpha = 0.16): void {
  for (const a of angles) p.fill(color, (m) => m.poly([x, y], [x + Math.cos(a - spread) * length, y + Math.sin(a - spread) * length], [x + Math.cos(a + spread) * length, y + Math.sin(a + spread) * length]), { alpha });
}

// ───────────────────────────── Landschaft ─────────────────────────────

/** Berggipfel mit Licht- und Schattenflanke. */
export function peak(p: Pix, x: number, top: number, base: number, half: number, tone: number, options: { snow?: number; seed?: number; haze?: number } = {}): void {
  const { snow = 0, seed = 1, haze = tone } = options, h = base - top;
  for (let y = Math.max(0, top); y < base; y++) {
    const t = (y - top) / h, j = (noise(y >> 1, 1, seed) - 0.5) * 3 * Math.min(1, t * 5);
    const left = x - half * t - 0.5 + j, right = x + half * t * 1.08 + 0.5 + (noise(y >> 1, 2, seed) - 0.5) * 3 * Math.min(1, t * 5);
    const ridge = x + (wave(y / 5, seed) - 0.5) * half * 0.34 * Math.min(1, t * 3) + half * t * 0.12;
    for (let px = Math.floor(left); px <= right; px++) {
      const lit = px < ridge;
      let c = lit ? blend(scaleColor(tone, 1.12), 0xffe8c4, 0.12) : blend(scaleColor(tone, 0.74), 0x2b2350, 0.14);
      // Geröllrinnen
      if (noise(Math.floor((px - x) / 2 + (lit ? y : -y) / 2), y >> 2, seed + 4) > 0.8) c = scaleColor(c, lit ? 0.9 : 1.12);
      const line = snow * h * (0.75 + noise(px >> 1, 5, seed) * 0.6);
      if (y - top < line) c = lit ? 0xffffff : 0xb7c6ea;
      const fog = Math.max(0, t - 0.45) * 0.9;
      if (bayer(px, y) < fog) c = blend(c, haze, 0.55);
      p.set(px, y, c);
    }
  }
}

export interface HillOptions { seed?: number; amp?: number; scale?: number; dark?: number; rim?: number; tufts?: number; bottom?: number }
/** Geschwungener Hügelzug; liefert die Höhenfunktion zum Bepflanzen. */
export function hill(p: Pix, base: number, tone: number, options: HillOptions = {}): (x: number) => number {
  const { seed = 1, amp = 8, scale = 40, dark = scaleColor(blend(tone, 0x2a2a5a, 0.14), 0.8), rim = 0.22, tufts = 0.05, bottom = H } = options;
  const top = (x: number): number => Math.round(base - amp * wave(x / scale + seed * 3.7, seed) - amp * 0.25 * wave(x / (scale / 3), seed + 1));
  const bright = blend(tone, 0xfff0a8, rim);
  for (let x = 0; x < p.width; x++) {
    const y0 = top(x);
    for (let y = Math.max(0, y0); y < bottom; y++) {
      const t = (y - y0) / Math.max(8, bottom - base + amp);
      let c = y - y0 < 1 ? bright : y - y0 < 3 && bayer(x, y) > 0.4 ? bright : bayer(x, y) < t * 1.25 ? dark : tone;
      const n = noise(x, y, seed + 9);
      if (n < tufts) c = blend(c, bright, 0.75); else if (n > 1 - tufts) c = scaleColor(c, 0.88);
      p.set(x, y, c);
    }
  }
  return top;
}
/** Reihe ferner Nadelbäume als Silhouette. */
export function pineLine(p: Pix, top: (x: number) => number, tone: number, options: { seed?: number; from?: number; to?: number; size?: number; gap?: number } = {}): void {
  const { seed = 1, from = 0, to = W, size = 9, gap = 5 } = options;
  for (let x = from; x < to; x += gap * (0.6 + noise(Math.floor(x), 3, seed) * 0.8)) {
    const h = size * (0.7 + noise(Math.floor(x), 4, seed) * 0.6), cx = Math.floor(x), by = top(cx) + 2;
    for (let i = 0; i < h; i++) {
      const w = ((i % 3) * 0.5 + (i / h) * 2.6) | 0;
      for (let k = -w; k <= w; k++) p.set(cx + k, by - h + i, k < 0 ? blend(tone, 0xfff0b0, 0.14) : tone);
    }
  }
}
/** Wasserfläche mit Glitzern. */
export function water(p: Pix, y0: number, y1: number, tone: number, glint: number, seed = 1, lightX = W / 2): void {
  for (let y = y0; y < y1; y++) for (let x = 0; x < p.width; x++) {
    const t = (y - y0) / (y1 - y0);
    let c = bayer(x, y) < t ? scaleColor(tone, 0.76) : tone;
    const row = noise(Math.floor((x + noise(y, 0, seed) * 40) / (3 + t * 7)), y, seed), near = Math.max(0, 1 - Math.abs(x - lightX) / (14 + t * 40));
    if (row > 0.86 - near * 0.42) c = blend(c, glint, 0.35 + near * 0.5); else if (row < 0.14) c = scaleColor(c, 0.84);
    p.set(x, y, c);
  }
}
/** Dunkle Gräser und Blätter am unteren Bildrand geben Tiefe. */
export function foreground(p: Pix, tone: number, seed = 1, height = 7): void {
  for (let x = 0; x < W; x++) {
    const side = Math.abs(x - W / 2) / (W / 2), h = height * (0.25 + side * 0.9) * (0.45 + noise(x, 1, seed) * 0.9);
    for (let i = 0; i < h; i++) p.set(x + (i > h * 0.6 ? (noise(x, 2, seed) > 0.5 ? 1 : -1) : 0), H - 1 - i, i > h - 2 ? blend(tone, 0xffffff, 0.12) : tone);
  }
}
/** Zweig mit Laub in einer oberen Ecke. */
export function branch(p: Pix, right: boolean, tone: number, seed = 1, size = 30): void {
  const X = (x: number): number => (right ? W - x : x);
  p.fill(scaleColor(tone, 0.7), (m) => m.line(X(-2), 4, X(size), 9, 2.6, 1).line(X(size * 0.4), 6, X(size * 0.7), 16, 1.4, 0.8));
  for (let i = 0; i < size * 1.5; i++) {
    const x = noise(i, 1, seed) ** 1.2 * (size + 4), y = 3 + x * 0.16 + (noise(i, 2, seed) - 0.35) * 14 * (1 - x / (size + 14));
    p.fill(i % 3 === 0 ? blend(tone, 0xfff0a0, 0.16) : i % 3 === 1 ? tone : scaleColor(tone, 0.8), (m) => m.ellipse(X(x), y, 2.3, 1.6));
  }
}

// ───────────────────────────── Wetter und Stimmung ─────────────────────────────

export function rain(p: Pix, count: number, tone: number, seed = 1, slant = 0.45, length = 7, alpha = 0.5): void {
  for (let i = 0; i < count; i++) {
    const x = noise(i, 1, seed) * (W + 40) - 10, y = noise(i, 2, seed) * (H + 10) - 8;
    for (let k = 0; k < length; k++) p.set(x - k * slant, y + k, tone, alpha * (k / length));
  }
}
export function flecks(p: Pix, count: number, colors: readonly number[], box: readonly [x: number, y: number, w: number, h: number], seed = 1, alpha = 1): void {
  for (let i = 0; i < count; i++) p.set(box[0] + noise(i, 1, seed) * box[2], box[1] + noise(i, 2, seed) * box[3], colors[Math.floor(noise(i, 3, seed) * colors.length)]!, alpha);
}
export function vignette(p: Pix, tone = 0x140c28, strength = 0.42): void {
  p.map((c, x, y) => {
    const d = Math.hypot((x - W / 2) / (W * 0.62), (y - H / 2) / (H * 0.72));
    const a = Math.floor(Math.max(0, d - 0.62) * 2.4 * 5 + bayer(x, y)) / 5;
    return a > 0 ? blend(c, tone, Math.min(1, a) * strength) : c;
  });
}
/** Farbstimmung über das ganze Bild. */
export function grade(p: Pix, tone: number, amount: number): void {
  p.map((c) => {
    const ch = (s: number) => Math.round(((c >> s) & 255) * (((tone >> s) & 255) / 255));
    return blend(c, (ch(16) << 16) | (ch(8) << 8) | ch(0), amount);
  });
}
export function fire(p: Pix, cx: number, by: number, s = 1, logs = true): void {
  glow(p, cx, by - 6 * s, 34 * s, 0xff8a2a, 0.75);
  if (logs) p.part(0x6b4226, (m) => m.line(cx - 6 * s, by, cx + 5 * s, by - 2.4 * s, 2.4 * s).line(cx + 6 * s, by, cx - 5 * s, by - 2.4 * s, 2.4 * s), { round: 1.4 });
  p.fill(0xe8432a, (m) => m.poly([cx - 5 * s, by - 2 * s], [cx - 5.4 * s, by - 7 * s], [cx - 2.4 * s, by - 6 * s], [cx - 0.6 * s, by - 14 * s], [cx + 2 * s, by - 8 * s], [cx + 4.6 * s, by - 9.6 * s], [cx + 5 * s, by - 2 * s], [cx, by]));
  p.fill(0xff9a2e, (m) => m.poly([cx - 3.6 * s, by - 1.6 * s], [cx - 3 * s, by - 5.4 * s], [cx - 0.6 * s, by - 10 * s], [cx + 1.6 * s, by - 5.6 * s], [cx + 3.4 * s, by - 6 * s], [cx + 3.4 * s, by - 1.6 * s], [cx, by - 0.4 * s]));
  p.fill(0xffe98a, (m) => m.poly([cx - 1.8 * s, by - 1.4 * s], [cx - 0.6 * s, by - 6 * s], [cx + 1.8 * s, by - 1.4 * s]));
}
export function smoke(p: Pix, x: number, y: number, n: number, tone: number, drift = 0.5, seed = 1, alpha = 0.5): void {
  for (let i = 0; i < n; i++) p.fill(i % 2 ? tone : blend(tone, 0xffffff, 0.15), (m) => m.ellipse(x + i * i * drift * 0.35 + (noise(i, 1, seed) - 0.5) * 3, y - i * 3, 1.4 + i * 0.55), { alpha: alpha * (1 - i / (n + 1)) });
}

// ───────────────────────────── Voxelbauten ─────────────────────────────

const sprites = new Map<string, Raster>();
function sprite(key: string, make: () => Raster): Raster {
  let hit = sprites.get(key);
  if (!hit) sprites.set(key, (hit = make()));
  return hit;
}
/** Leert die Zwischenbilder, sobald alle Szenen gezeichnet sind. */
export const releaseSprites = (): void => sprites.clear();

interface Placing { tint?: number; amount?: number; lit?: number }
function place(p: Pix, r: Raster, w: number, d: number, x: number, y: number, { tint = 0, amount = 0, lit = 0 }: Placing): void {
  const X = Math.round(x - (r.originX + w - d)), Y = Math.round(y - (r.originY + (w + d) / 2));
  p.stamp(r, X, Y, { tint, amount });
  if (lit > 0 && r.glow) p.stamp({ width: r.width, height: r.height, rgba: r.glow }, X, Y, { alpha: lit });
}
/** Bild eines Gebäudes samt Grundfläche in Voxeln, aus dem Zwischenspeicher der laufenden Szene. */
export function buildingRaster(type: BuildingTypeId, tier: Tier, rot = 0): { r: Raster; w: number; d: number } {
  const model = () => { const m = modelFor(type).build({ tier, frame: 0 }); return rot ? m.rotated(rot) : m; };
  const key = `${type}/${tier}/${rot}`;
  let size = sizes.get(key);
  const r = sprite(key, () => { const m = model(); size = [m.w, m.d]; sizes.set(key, size); return rasterize(m); });
  return { r, w: size![0], d: size![1] };
}
/** Gebäude aus dem Spiel; (x,y) = vordere Ecke der Grundfläche. `lit` lässt Fenster leuchten. */
export function building(p: Pix, type: BuildingTypeId, tier: Tier, x: number, y: number, options: Placing & { rot?: number } = {}): void {
  const { r, w, d } = buildingRaster(type, tier, options.rot);
  place(p, r, w, d, x, y, options);
}
const sizes = new Map<string, readonly [number, number]>();
export function nature(p: Pix, name: string, variant: number, x: number, y: number, options: Placing = {}): void {
  const model = NATURE_MODELS[name];
  if (!model) return;
  const r = sprite(`${name}/${variant}`, () => rasterize(model.build(variant % model.variants)));
  place(p, r, 16, 16, x, y + 6, options);
}

// ───────────────────────────── Bauten in Seitenansicht ─────────────────────────────

/** Rundturm mit Kegeldach oder Zinnen; (x,y) = Fußmitte. */
export function tower(p: Pix, x: number, y: number, w: number, h: number, wall: number, roof: number | null, options: { flag?: number; windows?: number; lit?: number } = {}): void {
  const { flag, windows = 0, lit = 0xffd76a } = options, top = y - h, half = w / 2;
  if (flag !== undefined) {
    const tip = roof === null ? top - 9 : top - w * 1.25 - 6;
    p.fill(0x3a2838, (m) => m.rect(Math.floor(x), tip, 1, roof === null ? 9 : 7));
    p.part(flag, (m) => m.poly([Math.floor(x) + 1, tip], [x + 8, tip + 1.4], [x + 5.6, tip + 2.8], [x + 8, tip + 4.4], [Math.floor(x) + 1, tip + 5]), { round: 1.2, edge: false });
  }
  const r = ramp(wall);
  p.fill((px, py) => {
    const u = (px + 0.5 - x) / half, seam = (py - Math.floor(top)) % 4 === 3 || (px + ((py >> 2) % 2) * 3) % 6 === 0;
    const k = u < -0.7 ? 3 : u < -0.1 ? 4 : u < 0.35 ? 3 : u < 0.75 ? 2 : 1;
    return seam && noise(px >> 1, py >> 1, 5) > 0.45 ? r[Math.max(0, k - 1)]! : r[k]!;
  }, (m) => m.rect(x - half, top, w, h));
  p.fill(r[1], (m) => m.rect(x - half, top + 3, w, 1));
  if (roof === null) {
    p.fill((px) => (px < x ? r[4] : r[2]), (m) => m.rect(x - half - 1, top - 1, w + 2, 4).cut((k) => { for (let i = 1; i < w + 2; i += 4) k.rect(x - half - 1 + i + 1, top - 1, 2, 2); }));
  } else {
    p.part(roof, (m) => m.poly([x, top - w * 1.25], [x + half + 2, top + 1], [x - half - 2, top + 1]), { round: Math.min(4, half), edge: false });
    p.fill(ramp(roof)[1], (m) => m.rect(x - half - 1, top, w + 2, 1));
  }
  for (let i = 0; i < windows; i++) {
    const wy = Math.round(top + 6 + i * 8);
    p.fill(0x3a2838, (m) => m.rect(Math.floor(x) - 1, wy - 1, 3, 5));
    p.fill(lit, (m) => m.rect(Math.floor(x) - 1, wy, 2, 3));
  }
}
export function wallSpan(p: Pix, x: number, y: number, w: number, h: number, tone: number): void {
  const r = ramp(tone);
  p.fill((px, py) => ((py - Math.floor(y - h)) % 4 === 3 || (px + ((py >> 2) % 2) * 3) % 7 === 0 ? (noise(px >> 1, py >> 1, 8) > 0.4 ? r[2] : r[3]) : noise(px >> 2, py >> 2, 3) > 0.8 ? r[4] : r[3]), (m) => m.rect(x, y - h, w, h));
  p.fill(r[4], (m) => { for (let i = 0; i < w; i += 4) m.rect(x + i, y - h - 2, 2, 2); m.rect(x, y - h, w, 1); });
}

// ───────────────────────────── Innenräume ─────────────────────────────

/** Steinhalle mit Boden; `floor` = Oberkante des Bodens. */
export function hall(p: Pix, wall: number, floorY: number, floor: number, seed = 1): void {
  for (let y = 0; y < floorY; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor(y / 6), u = x + (row % 2) * 6, n = noise(Math.floor(u / 12), row, seed);
    let c = scaleColor(wall, 0.88 + n * 0.22);
    if (y % 6 === 5 || u % 12 === 11) c = scaleColor(wall, 0.72); else if (y % 6 === 0) c = scaleColor(c, 1.08);
    p.set(x, y, c);
  }
  for (let y = floorY; y < H; y++) for (let x = 0; x < W; x++) {
    const t = (y - floorY + 2) / (H - floorY), cell = Math.floor((x - W / 2) / (9 + t * 16) + 40) + Math.floor(Math.sqrt(t) * 5.4);
    p.set(x, y, y === floorY ? scaleColor(floor, 0.55) : cell % 2 === 0 ? floor : scaleColor(floor, 0.84));
  }
}
export function torch(p: Pix, x: number, y: number): void {
  glow(p, x, y - 3, 30, 0xff9a3a, 0.62);
  p.fill(0x3a2838, (m) => m.rect(x - 1, y, 3, 2).rect(x, y + 2, 1, 6));
  p.fill(0xff8a2a, (m) => m.poly([x + 0.5, y - 8], [x + 3, y - 3], [x + 2.4, y], [x - 1.4, y], [x - 2, y - 3]));
  p.fill(0xffe98a, (m) => m.rect(x, y - 4, 1, 4).rect(x - 1, y - 2, 3, 2));
}
export function banner(p: Pix, x: number, y: number, w: number, h: number, tone: number, trim = 0xf2c14a, emblem?: (cx: number, cy: number) => void): void {
  p.part(tone, (m) => m.poly([x, y], [x + w, y], [x + w, y + h], [x + w / 2, y + h - w * 0.36], [x, y + h]), { round: 2 });
  p.fill(trim, (m) => m.rect(x, y + 1, w, 1).line(x + 0.5, y + h - 1.6, x + w / 2, y + h - w * 0.36 - 1.6, 1).line(x + w - 0.5, y + h - 1.6, x + w / 2, y + h - w * 0.36 - 1.6, 1), { clip: true });
  p.part(0x8a5a30, (m) => m.rect(x - 2, y - 1, w + 4, 2), { round: 1 });
  emblem?.(x + w / 2, y + h * 0.42);
}
/** Hohes Bogenfenster mit Lichteinfall. */
export function archWindow(p: Pix, x: number, y: number, w: number, h: number, light: readonly [number, number]): void {
  p.fill(0x4a4158, (m) => m.ellipse(x + w / 2, y + w / 2, w / 2 + 2).rect(x - 2, y + w / 2, w + 4, h - w / 2 + 2));
  p.fill((px, py) => (bayer(px, py) < (py - y) / h ? light[1] : light[0]), (m) => m.ellipse(x + w / 2, y + w / 2, w / 2).rect(x, y + w / 2, w, h - w / 2));
  p.fill(0x4a4158, (m) => { m.rect(x + Math.floor(w / 2), y, 1, h); for (let i = Math.floor(w / 2); i < h; i += 7) m.rect(x, y + i, w, 1); });
}

// ───────────────────────────── Figuren ─────────────────────────────

export type Hat = 'straw' | 'hood' | 'crown' | 'helm' | 'cap' | 'feather' | 'turban' | 'wizard' | 'kerchief' | 'plague';
export interface Figure {
  /** Maßstab: 1 = etwa 17 Pixel hoch. */
  s?: number;
  cloth: number;
  /** Bodenlanges Gewand. */
  robe?: boolean;
  legs?: number;
  skin?: number;
  hair?: number;
  beard?: number;
  hat?: Hat;
  hatTone?: number;
  cape?: number;
  belt?: number;
  /** Blickrichtung. */
  face?: 1 | -1 | 0;
  /** Handpositionen relativ zur Schulter in Einheiten; Standard hängend. */
  left?: readonly [number, number];
  right?: readonly [number, number];
  /** Gegenstand in der vorderen (rechten) bzw. hinteren Hand. */
  item?: (q: Pix, x: number, y: number, s: number) => void;
  itemBack?: (q: Pix, x: number, y: number, s: number) => void;
  walk?: boolean;
  sit?: boolean;
  mood?: 'smile' | 'grim';
  /** Färbung durch Umgebungslicht. */
  tint?: number;
  amount?: number;
  flip?: boolean;
}

/** Figur mit Fußpunkt (x, y). Kopf und Rumpf sind leicht überzeichnet, damit sie klein lesbar bleiben. */
export function figure(p: Pix, x: number, y: number, f: Figure): void {
  const s = f.s ?? 1, size = Math.ceil(44 * s), q = new Pix(size, size), cx = size / 2, by = size - 6 * s - 2;
  const { cloth, skin = 0xf0bb8a, legs = 0x5a4036, face = 1, left = [-1.2, 4.6], right = [1.2, 4.6] } = f;
  const u = (dx: number): number => cx + dx * s, v = (dy: number): number => by - dy * s;
  const limb = (tone: number, x0: number, y0: number, x1: number, y1: number, w: number): void => {
    q.part(tone, (m) => m.line(u(x0), v(y0), u(x1), v(y1), Math.max(1.5, w * s)), { round: Math.max(1, s) });
  };
  if (f.cape !== undefined) q.part(f.cape, (m) => m.poly([u(-2.6), v(11)], [u(2.6), v(11)], [u(4.4), v(1.4)], [u(-4.4), v(1.4)]), { round: 1.6 * s });
  // hintere Hand
  const L = [-2.4 + left[0], 10 - left[1]] as const, R = [2.4 + right[0], 10 - right[1]] as const;
  limb(scaleColor(cloth, 0.8), -2.4, 10, L[0], L[1], 2);
  q.part(skin, (m) => m.ellipse(u(L[0]), v(L[1]), Math.max(1, 1.1 * s)), { round: 1, edge: false, bias: -0.1 });
  f.itemBack?.(q, u(L[0]), v(L[1]), s);
  if (!f.robe && !f.sit) {
    const step = f.walk ? 1.7 : 0;
    limb(legs, 1, 5, 1.1 + step, 0.9, 2);
    limb(scaleColor(legs, 1.14), -1, 5, -1.1 - step * 0.7, 0.9, 2);
    q.fill(0x33222c, (m) => m.rect(u(0.4 + step), v(1), 2.2 * s, Math.max(1, s)).rect(u(-2.2 - step * 0.7), v(1), 2.2 * s, Math.max(1, s)));
  }
  if (f.robe) q.part(cloth, (m) => m.poly([u(-2.4), v(11)], [u(2.4), v(11)], [u(3), v(6)], [u(3.8), v(0)], [u(-3.8), v(0)], [u(-3), v(6)]), { round: 2 * s });
  else q.part(cloth, (m) => m.poly([u(-2.7), v(11)], [u(2.7), v(11)], [u(3), v(4)], [u(-3), v(4)]), { round: 1.8 * s });
  if (f.belt !== undefined) q.fill(f.belt, (m) => m.rect(u(-3), v(6.4), 6 * s, Math.max(1, s)), { clip: true });
  // Kopf
  const hy = 13.6;
  if (f.hair !== undefined) q.part(f.hair, (m) => m.ellipse(u(-0.2 * face), v(hy + 0.3), 3.1 * s, 3.1 * s).rect(u(-2.9), v(hy), 5.8 * s, 2.2 * s), { round: 1.6 * s });
  q.part(skin, (m) => m.ellipse(u(0.25 * face), v(hy - 0.3), 2.5 * s, 2.7 * s), { round: 2 * s, edge: f.hair === undefined });
  if (f.hair !== undefined) q.part(f.hair, (m) => m.ellipse(u(-0.2 * face), v(hy + 1.5), 3 * s, 1.9 * s), { round: 1.4 * s, edge: false });
  const eye = Math.max(1, Math.round(0.72 * s));
  q.fill(0x2a1a30, (m) => m.rect(Math.round(u(-1.15 + 0.7 * face)), Math.round(v(hy - 0.1)), eye, Math.max(eye, Math.round(s * 0.95))).rect(Math.round(u(0.75 + 0.7 * face)), Math.round(v(hy - 0.1)), eye, Math.max(eye, Math.round(s * 0.95))));
  if (f.beard !== undefined) q.part(f.beard, (m) => m.poly([u(-2.1 + 0.3 * face), v(hy - 1)], [u(2.1 + 0.3 * face), v(hy - 1)], [u(1.5 + 0.3 * face), v(hy - 4)], [u(-1.4 + 0.3 * face), v(hy - 4)]), { round: 1.2 * s, edge: false });
  if (s >= 1.5 && f.beard === undefined) q.fill(f.mood === 'grim' ? 0x7a3a3a : 0xb5544a, (m) => m.rect(Math.round(u(-0.6 + 0.6 * face)), Math.round(v(hy - 1.6)), Math.round(1.4 * s), 1));
  drawHat(q, f, u, v, s, hy);
  limb(cloth, 2.4, 10, R[0], R[1], 2);
  f.item?.(q, u(R[0]), v(R[1]), s);
  q.part(skin, (m) => m.ellipse(u(R[0]), v(R[1]), Math.max(1, 1.1 * s)), { round: 1, edge: s >= 1.5 });
  q.outline();
  p.fill(0x1a1030, (m) => m.ellipse(x, y - 0.4, 4.6 * s, 1.4 * s), { alpha: 0.34 });
  p.stamp(q, Math.round(x - cx), Math.round(y - by), { flip: f.flip ?? false, tint: f.tint ?? 0, amount: f.amount ?? 0 });
}

function drawHat(q: Pix, f: Figure, u: (n: number) => number, v: (n: number) => number, s: number, hy: number): void {
  const t = f.hatTone ?? 0x8a5530, r = 1.3 * s;
  switch (f.hat) {
    case 'straw':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 2.6), 2.3 * s, 1.9 * s), { round: r });
      q.part(t, (m) => m.ellipse(u(0), v(hy + 1.6), 4.8 * s, 1.2 * s), { round: r });
      break;
    case 'hood':
      q.part(t, (m) => m.poly([u(-0.6), v(hy + 4.4)], [u(2.6), v(hy + 2.4)], [u(3.4), v(hy - 2)], [u(2.6), v(hy - 4)], [u(-2.6), v(hy - 4)], [u(-3.4), v(hy - 2)], [u(-2.9), v(hy + 2.6)]).cut((k) => k.ellipse(u(0.3 * (f.face ?? 1)), v(hy - 0.5), 1.9 * s, 2.2 * s)), { round: 1.5 * s });
      break;
    case 'crown':
      q.part(0xf5b82e, (m) => m.poly([u(-2.8), v(hy + 1.4)], [u(-3.1), v(hy + 4.6)], [u(-1.5), v(hy + 3)], [u(0), v(hy + 5.4)], [u(1.5), v(hy + 3)], [u(3.1), v(hy + 4.6)], [u(2.8), v(hy + 1.4)]), { round: s });
      q.fill(0xe0344a, (m) => m.rect(Math.round(u(-0.4)), Math.round(v(hy + 2.6)), Math.max(1, s), Math.max(1, s)));
      break;
    case 'helm':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 0.9), 3.1 * s, 2.8 * s).cut((k) => k.rect(u(-4), v(hy + 0.5), 8 * s, 5 * s)).rect(u(-3.2), v(hy + 1.2), 6.4 * s, Math.max(1, s)), { round: 1.5 * s });
      break;
    case 'cap':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 1.7), 3 * s, 1.8 * s), { round: r });
      break;
    case 'kerchief':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 0.9), 3.1 * s, 2.7 * s).cut((k) => k.rect(u(-1.9), v(hy + 1), 8 * s, 6 * s)), { round: r });
      break;
    case 'feather':
      q.part(t, (m) => m.poly([u(-3.8), v(hy + 1)], [u(-2.4), v(hy + 3.8)], [u(2), v(hy + 3.8)], [u(3.8), v(hy + 1)]), { round: r });
      q.part(0xf7efdc, (m) => m.line(u(1.6), v(hy + 2.4), u(5), v(hy + 5.6), 1.6 * s, 0.8 * s), { round: 1 });
      break;
    case 'turban':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 2), 3.5 * s, 2.3 * s), { round: 1.6 * s });
      q.fill(scaleColor(t, 0.72), (m) => m.line(u(-2.6), v(hy + 1.2), u(1.6), v(hy + 3.8), Math.max(0.9, s * 0.6)), { clip: true });
      q.fill(0x3ad0c0, (m) => m.rect(Math.round(u(0)), Math.round(v(hy + 2.6)), Math.max(1, s), Math.max(1, s)));
      break;
    case 'wizard':
      q.part(t, (m) => m.poly([u(-2.6), v(hy + 1.4)], [u(-1), v(hy + 5)], [u(1.6), v(hy + 8)], [u(1.8), v(hy + 5)], [u(2.6), v(hy + 1.4)]), { round: r });
      q.part(t, (m) => m.ellipse(u(0), v(hy + 1.6), 4.6 * s, 1.1 * s), { round: r });
      break;
    case 'plague':
      q.part(t, (m) => m.ellipse(u(0), v(hy + 2.8), 2.4 * s, 1.8 * s), { round: r });
      q.part(t, (m) => m.ellipse(u(0), v(hy + 1.9), 4.6 * s, s), { round: r });
      break;
    case undefined:
      break;
  }
}
