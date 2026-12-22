import type { WonderId } from '../../game/types';
import { bayer, blend, noise, Pix, wave, type PixelRaster } from '../../gfx/pixel';
import { WONDER_MODELS } from '../../gfx/models/wonders';
import { rasterize, type Raster } from '../../gfx/raster';

export const SCENE_W = 200;
export const SCENE_H = 136;
/** Höhe des Horizonts; darunter liegt der Bauplatz. */
const HORIZON = 90;

interface Mood { sky: readonly number[]; far: number; near: number; ground: number; ground2: number; light: number; sun: readonly [x: number, y: number, r: number]; stars?: boolean; sea?: boolean }
const MOODS: Record<WonderId, Mood> = {
  lighthouse: { sky: [0x2b2c5e, 0x5a4680, 0xb8607c, 0xf09a68, 0xffd48a], far: 0x3f6fa0, near: 0x2f5784, ground: 0x6d8a4e, ground2: 0x5a7643, light: 0xfff0b8, sun: [156, 70, 11], sea: true },
  sky_cathedral: { sky: [0x4f8fd0, 0x74aee0, 0xa3cdec, 0xcfe4ee, 0xf5ecd2], far: 0x9db4cf, near: 0x7d9a86, ground: 0x86ab57, ground2: 0x72964a, light: 0xffffff, sun: [38, 26, 9] },
  world_tree: { sky: [0x14173a, 0x232456, 0x393a78, 0x5b5596, 0x8a78b0], far: 0x363a68, near: 0x2a4a55, ground: 0x3f6b4a, ground2: 0x345a42, light: 0xe8f0ff, sun: [160, 24, 8], stars: true },
};

/** Landschaft hinter dem Weltwunder, gerastert wie die übrigen Illustrationen. */
export function backdrop(id: WonderId): PixelRaster {
  const m = MOODS[id], p = new Pix(SCENE_W, SCENE_H);
  for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) {
    const t = Math.min(0.999, (y / HORIZON)) * (m.sky.length - 1), i = Math.floor(t);
    p.set(x, y, t - i > bayer(x, y) ? m.sky[Math.min(m.sky.length - 1, i + 1)]! : m.sky[i]!);
  }
  if (m.stars) for (let i = 0; i < 70; i++) p.set(noise(i, 1) * SCENE_W, noise(i, 2) * 62, m.light, 0.35 + noise(i, 3) * 0.65);
  const [sx, sy, sr] = m.sun;
  p.fill(m.light, (q) => q.ellipse(sx, sy, sr + 5), { alpha: 0.22 }).fill(m.light, (q) => q.ellipse(sx, sy, sr));
  if (m.stars) p.fill(blend(m.sky[1]!, m.light, 0.72), (q) => q.ellipse(sx - 2, sy - 2, 2).ellipse(sx + 3, sy + 2, 1.6));
  // Wolkenbänke: flache Unterseite, gewellte Oberkante.
  const cloud = (cx: number, cy: number, w: number, seed: number) => {
    const tone = blend(m.sky[m.sky.length - 1]!, m.light, 0.5);
    for (let x = -w; x <= w; x++) {
      const h = Math.round((1 - (x / w) ** 2) * (4 + wave(x / 6 + 40, seed) * 7));
      for (let y = 0; y < h; y++) p.set(cx + x, cy - y, y < 2 ? blend(tone, m.sky[2]!, 0.45) : tone, m.stars ? 0.25 : 0.92);
    }
  };
  cloud(48, 40, 26, 3);
  cloud(176, 52, 22, 8);
  cloud(112, 22, 18, 12);
  for (let x = 0; x < SCENE_W; x++) {
    const far = HORIZON - 5 - Math.round(wave(x / 17, 5) * 17 + wave(x / 5, 6) * 3), near = HORIZON - Math.round(wave(x / 23 + 9, 7) * 11 + wave(x / 4, 8) * 2);
    if (m.sea) {
      for (let y = HORIZON - 8; y < SCENE_H; y++) {
        const glint = Math.abs(x - sx) < 5 + (y - HORIZON + 8) * 0.35 && noise(x >> 2, y, 4) > 0.62;
        p.set(x, y, glint ? m.light : noise(x >> 3, y, 2) > 0.86 ? blend(m.far, 0xffffff, 0.3) : y - HORIZON + 8 > 20 * bayer(x, y) ? m.near : m.far);
      }
    } else {
      for (let y = far; y < SCENE_H; y++) p.set(x, y, y === far ? blend(m.far, m.light, 0.35) : m.far);
      for (let y = near; y < SCENE_H; y++) p.set(x, y, y === near ? blend(m.near, m.light, 0.2) : m.near);
    }
  }
  // Vordergrund: Hügelkuppe (am Meer eine Landzunge).
  for (let x = 0; x < SCENE_W; x++) {
    const d = Math.abs(x - SCENE_W / 2) / (SCENE_W / 2);
    const top = Math.round((m.sea ? HORIZON + 2 + Math.max(0, d - 0.55) * 62 : HORIZON + 1 + d * d * 9) + wave(x / 9, 11) * 2);
    for (let y = top; y < SCENE_H; y++) {
      const n = noise(x >> 1, y, 21);
      p.set(x, y, y === top ? blend(m.ground, m.light, 0.35) : n > 0.93 ? blend(m.ground, m.light, 0.22) : (y - top) / (SCENE_H - top) > bayer(x, y) ? m.ground2 : m.ground);
    }
  }
  return p;
}

/** Modell des Wunders nach `stage` vollendeten Etappen (0 = nur der Bauplatz). */
export const wonderRaster = (id: WonderId, stage: number): Raster => rasterize(WONDER_MODELS[id]!(stage));
/** Abstand vom Kachelursprung bis zur vorderen Spitze der 4×4-Grundfläche in Pixeln. */
export const BASE_DEPTH = 64;
/** Höchstes Modell; daran richtet sich der gemeinsame Maßstab aus, damit das Wachsen sichtbar bleibt. */
export const TALLEST = 165;
