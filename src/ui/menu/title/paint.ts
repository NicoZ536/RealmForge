/**
 * Titelbild: ein Königreich im Hochformat, aus den Bauten des Spiels zusammengesetzt. Reine Berechnung ohne DOM.
 * `paintTitle` ist ein Generator, damit der Aufbau auf mehrere Bilder verteilt werden kann.
 */
import { building, buildingRaster, cloud, glow, hill, moon, nature, peak, pineLine, releaseSprites, sky, sun } from '../../../gfx/illustrations/kit';
import { modelFor } from '../../../gfx/models/index';
import { type PixelRaster, Pix, bayer, blend, crop, noise, scaleColor, wave } from '../../../gfx/pixel';
import { rasterize } from '../../../gfx/raster';
import type { BuildingTypeId } from '../../../game/types';

/** Kunstpixel; am Bildschirm doppelt so groß. Verankert unten mittig, der sichtbare Ausschnitt ist schmaler. */
export const TITLE_W = 264;
export const TITLE_H = 480;

export type DayPart = 'dawn' | 'day' | 'dusk' | 'night';
export function dayPart(hour = new Date().getHours()): DayPart {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  return hour >= 17 && hour < 21 ? 'dusk' : 'night';
}

interface Mood {
  sky: readonly (readonly [number, number])[];
  /** Farbstimmung der Landschaft: Zielton und Stärke. */
  tone: number;
  amount: number;
  haze: number;
  /** Fensterlicht 0..1. */
  lit: number;
  cloud: number;
  water: number;
  glint: string;
}
const HORIZON = 246;
export const MOODS: Record<DayPart, Mood> = {
  dawn: { sky: [[0, 0x3f5aa8], [90, 0x7a86c8], [170, 0xe8a8b4], [215, 0xffcf9e], [HORIZON, 0xffedc4]], tone: 0xffdcc8, amount: 0.5, haze: 0xf2b8a8, lit: 0.45, cloud: 0xffdcd6, water: 0x6f9fc8, glint: '#ffe9c8' },
  day: { sky: [[0, 0x2f78c4], [110, 0x5aa6e0], [200, 0xa6d8ee], [HORIZON, 0xe6f4e4]], tone: 0xffffff, amount: 0, haze: 0xb4d4e4, lit: 0, cloud: 0xffffff, water: 0x3f8fc8, glint: '#eafcff' },
  dusk: { sky: [[0, 0x2c2a68], [80, 0x5f3f92], [150, 0xc25a86], [205, 0xff9a5e], [HORIZON, 0xffd98a]], tone: 0xffb48e, amount: 0.62, haze: 0xd98a80, lit: 0.85, cloud: 0xf2a08e, water: 0x7a6aa8, glint: '#ffd38a' },
  night: { sky: [[0, 0x0b0d2c], [120, 0x1a2256], [200, 0x34407e], [HORIZON, 0x5b6aa4]], tone: 0x5a68b8, amount: 0.86, haze: 0x3c4a86, lit: 1, cloud: 0x46528c, water: 0x2a3f86, glint: '#bcd0ff' },
};

export interface TitleLayers {
  part: DayPart;
  back: PixelRaster;
  land: PixelRaster;
  clouds: { image: PixelRaster; y: number; speed: number; start: number }[];
  mill: { frames: PixelRaster[]; x: number; y: number };
}

/** Rauch steigt aus diesen Schornsteinen, Fenster flackern an diesen Stellen (Kunstpixel). */
export const CHIMNEYS: readonly (readonly [number, number])[] = [[66, 263], [93, 284], [185, 281], [221, 270]];
export const RIVER = { top: 342, bottom: 372 } as const;
const MILL = { x: 48, y: 271 } as const;

/** Uferlinien des Flusses. */
const bank = (x: number): number => RIVER.top + (wave(x / 34, 5) - 0.5) * 7 + (x - TITLE_W / 2) * 0.03;
const shore = (x: number): number => RIVER.bottom + (wave(x / 28, 9) - 0.5) * 8 - (x - TITLE_W / 2) * 0.03;

function multiply(c: number, tone: number, amount: number): number {
  const ch = (s: number) => Math.round(((c >> s) & 255) * (((tone >> s) & 255) / 255));
  return blend(c, (ch(16) << 16) | (ch(8) << 8) | ch(0), amount);
}

function paintSky(part: DayPart): Pix {
  const p = new Pix(TITLE_W, TITLE_H), mood = MOODS[part];
  sky(p, mood.sky, 22);
  if (part === 'night') {
    for (let i = 0; i < 190; i++) {
      const x = Math.floor(noise(i, 1, 3) * TITLE_W), y = Math.floor(noise(i, 2, 3) ** 1.2 * 215), b = noise(i, 3, 3);
      p.set(x, y, b > 0.6 ? 0xffffff : 0xb9c6ff, 0.35 + b * 0.6);
      if (b > 0.94) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) p.set(x + dx, y + dy, 0xcfd8ff, 0.5);
    }
    moon(p, 202, 168, 11);
  } else if (part === 'day') sun(p, 60, 176, 11, 0xfff6cc, 0xffe9a0, 74);
  else if (part === 'dawn') sun(p, 62, 214, 13, 0xfff2c8, 0xffc890, 96);
  else sun(p, 206, 212, 15, 0xffe2a0, 0xffa050, 110);
  return p;
}

/** Aus der Ferne kommen erst Berge und Hügel, dann Burg und Stadt, zuletzt der Fluss. */
function* paintLand(part: DayPart): Generator<void, Pix> {
  const p = new Pix(TITLE_W, TITLE_H), { haze, tone, amount, lit } = MOODS[part];
  peak(p, 30, 184, 262, 48, 0x7d86ae, { haze, snow: 0.3, seed: 2 });
  peak(p, 238, 176, 262, 54, 0x7d86ae, { haze, snow: 0.32, seed: 7 });
  peak(p, 82, 206, 262, 38, 0x8a92b4, { haze, snow: 0.18, seed: 5 });
  peak(p, 190, 202, 262, 40, 0x8a92b4, { haze, snow: 0.2, seed: 9 });
  yield;
  const far = hill(p, 258, blend(0x7fa874, haze, 0.35), { amp: 14, scale: 46, seed: 5, bottom: 300 });
  pineLine(p, far, blend(0x4a7058, haze, 0.25), { seed: 3, from: 0, to: TITLE_W, size: 8, gap: 5 });
  yield;
  const mid = hill(p, 276, 0x7cac52, { amp: 12, scale: 60, seed: 12, bottom: 420 });
  pineLine(p, (x) => mid(x) + 3, 0x47703f, { seed: 8, from: 0, to: 34, size: 11, gap: 6 });
  pineLine(p, (x) => mid(x) + 3, 0x47703f, { seed: 9, from: 226, to: TITLE_W, size: 11, gap: 6 });
  yield;
  // Burghügel mit Felsfuß
  p.part(0x8f8996, (m) => m.poly([70, 306], [76, 280], [96, 266], [178, 266], [200, 282], [208, 306]), { round: 7, dither: true });
  p.part(0x79b050, (m) => m.poly([72, 288], [94, 262], [180, 262], [204, 288], [186, 279], [164, 291], [138, 300], [110, 291], [90, 280]), { round: 2 });
  yield;
  building(p, 'cathedral', 2, 226, 288);
  yield;
  building(p, 'castle', 3, 138, 302);
  yield;
  // Der Weg vom Tor durch die Stadt zur Brücke
  const road = (x: number, y: number): number => (noise(x, y, 3) > 0.8 ? 0xa98a62 : bayer(x, y) > 0.62 ? 0xcfae7c : 0xdcbe90);
  p.fill(road, (m) => m.poly([112, 291], [122, 296], [140, 312], [146, 328], [140, 346], [124, 346], [128, 328], [122, 314], [104, 298]));
  p.fill(road, (m) => m.poly([20, 330], [70, 322], [128, 324], [200, 322], [250, 330], [250, 336], [200, 330], [128, 333], [70, 330], [20, 336]));
  yield;
  nature(p, 'pine', 0, 20, 296); nature(p, 'pine', 2, 8, 304); nature(p, 'oak', 1, 252, 306); nature(p, 'pine', 1, 246, 296);
  yield;
  yield* town(p, [['stonehouse', 1, 84, 309], ['townhouse', 2, 196, 312], ['woodhouse', 3, 38, 316], ['burgherhouse', 2, 66, 328], ['tavern', 2, 232, 324]]);
  nature(p, 'birch', 0, 14, 326);
  yield* town(p, [['burgherhouse', 1, 98, 336], ['market', 2, 178, 342], ['woodhouse', 2, 222, 344], ['d_lantern', 0, 118, 340], ['d_lantern', 0, 146, 342]]);
  nature(p, 'bush', 1, 44, 334); nature(p, 'flowers', 0, 74, 340); nature(p, 'oak', 0, 24, 344); nature(p, 'oak', 2, 252, 344);
  yield;
  // Fluss
  const { water } = MOODS.day;
  for (let y = 320; y < 392; y++) for (let x = 0; x < TITLE_W; x++) {
    const a = bank(x), b = shore(x);
    if (y < a - 1.5 || y > b + 1) continue;
    if (y < a) { p.set(x, y, 0xd8c08a); continue; }
    const t = (y - a) / (b - a), n = noise(Math.floor((x + noise(y, 0, 4) * 30) / (3 + t * 4)), y, 4);
    let c = bayer(x, y) < t * 0.8 ? scaleColor(water, 0.8) : water;
    if (n > 0.84) c = blend(c, 0xe0f8ff, 0.45); else if (n < 0.16) c = scaleColor(c, 0.88);
    if (y - a < 3) c = blend(c, 0x2a4a70, 0.35);
    p.set(x, y, c);
  }
  // Steinbrücke
  p.part(0xb9b2ac, (m) => m.poly([121, 341], [143, 341], [148, 384], [114, 384]), { round: 0 });
  p.fill((x, y) => (y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 4) % 8 === 0 ? 0xa39b96 : noise(x >> 1, y >> 1, 6) > 0.7 ? 0xd8d0c4 : 0xcac2b8), (m) => m.poly([124, 341], [140, 341], [144, 384], [118, 384]));
  for (const [x0, x1] of [[121, 114], [143, 148]] as const) {
    p.fill(0x5a5268, (m) => m.line(x0, 344, x1, 388, 5));
    p.fill(0xa8a0a0, (m) => m.line(x0, 341, x1, 385, 4));
    p.fill(0xe6ded0, (m) => m.line(x0, 338, x1, 382, 3));
    for (const y of [342, 362, 384]) p.isoBox(x0 + ((x1 - x0) * (y - 342)) / 42, y + 3, 5, 5, 7, 0xd2cabf);
  }
  yield;
  // Diesseitiges Ufer: dient den Knöpfen als ruhiger, dunkler Grund
  for (let x = 0; x < TITLE_W; x++) {
    const y0 = Math.round(shore(x));
    for (let y = y0; y < TITLE_H; y++) {
      const t = Math.min(1, (y - y0) / 46), n = noise(x, y, 21);
      let c = bayer(x, y) < t * 1.1 ? 0x3f6e3c : 0x6fa24a;
      if (y - y0 < 2) c = 0x9cc862;
      if (n < 0.06) c = blend(c, 0xc8e07a, 0.4); else if (n > 0.93) c = scaleColor(c, 0.8);
      p.set(x, y, c);
    }
  }
  p.fill(road, (m) => m.poly([116, 380], [146, 380], [164, 420], [178, 480], [70, 480], [96, 420]));
  nature(p, 'reeds', 0, 78, 378); nature(p, 'reeds', 1, 182, 380); nature(p, 'flowers', 1, 96, 396); nature(p, 'rock', 0, 168, 392);
  yield;
  nature(p, 'oak', 1, 40, 398); nature(p, 'pine', 3, 20, 404); nature(p, 'pine', 1, 232, 400); nature(p, 'oak', 3, 214, 394); nature(p, 'pine', 2, 250, 412); nature(p, 'bush', 0, 60, 402);
  yield;
  // Tageszeit
  const daylight = (c: number, x: number, y: number): number => {
    const out = multiply(c, tone, amount);
    return y > 384 ? blend(out, 0x140f22, Math.min(0.78, Math.floor(((y - 384) / 70) * 6 + bayer(x, y)) / 6 * 0.78)) : out;
  };
  for (let y = 0; y < TITLE_H; y += BAND) {
    p.map(daylight, y, Math.min(TITLE_H, y + BAND));
    yield;
  }
  if (lit > 0) yield* lights(p, lit);
  return p;
}
/** Zeilen je Schritt beim Umfärben des ganzen Bildes. */
const BAND = 80;

/** Jedes Haus ist ein eigener Schritt: Sein Voxelmodell zu rastern kostet auf dem Telefon Dutzende Millisekunden. */
function* town(p: Pix, houses: readonly (readonly [BuildingTypeId, 0 | 1 | 2 | 3, number, number])[]): Generator<void, void> {
  for (const [type, tier, x, y] of houses) {
    building(p, type, tier, x, y);
    yield;
  }
}

/** Fenster und Laternen erhellen die abgedunkelte Stadt. */
function* lights(p: Pix, lit: number): Generator<void, void> {
  const night = new Pix(TITLE_W, TITLE_H);
  // Dieselben Bauten noch einmal, nur als Leuchtebene; ihre Bilder liegen noch im Zwischenspeicher.
  for (const [type, tier, x, y] of LIT) {
    glowOf(night, type, tier, x, y);
    yield;
  }
  for (let y = 0; y < TITLE_H; y++) for (let x = 0; x < TITLE_W; x++) if (night.alpha(x, y) > 0) p.set(x, y, night.color(x, y), lit);
  yield;
  for (const [x, y, r] of [[118, 322, 26], [146, 324, 26], [178, 332, 34], [66, 318, 26], [98, 326, 24], [232, 312, 26], [138, 286, 44]] as const) glow(p, x, y, r, 0xffa040, 0.42 * lit, r * 0.62);
}
const LIT = [
  ['cathedral', 2, 226, 288], ['castle', 3, 138, 302], ['stonehouse', 1, 84, 309], ['townhouse', 2, 196, 312], ['woodhouse', 3, 38, 316], ['burgherhouse', 2, 66, 328],
  ['tavern', 2, 232, 324], ['burgherhouse', 1, 98, 336], ['market', 2, 178, 342], ['woodhouse', 2, 222, 344], ['d_lantern', 0, 118, 340], ['d_lantern', 0, 146, 342],
] as const;
function glowOf(p: Pix, type: (typeof LIT)[number][0], tier: 0 | 1 | 2 | 3, x: number, y: number): void {
  const { r, w, d } = buildingRaster(type, tier);
  // Verdeckende Bauten löschen das Licht dahinter.
  const X = x - (r.originX + w - d), Y = y - (r.originY + (w + d) / 2);
  for (let j = 0; j < r.height; j++) for (let i = 0; i < r.width; i++) {
    const o = (j * r.width + i) * 4, tx = X + i, ty = Y + j;
    if (r.rgba[o + 3]! < 200 || tx < 0 || ty < 0 || tx >= p.width || ty >= p.height) continue;
    const q = (ty * p.width + tx) * 4, on = r.glow !== null && r.glow[o + 3]! > 0;
    for (let k = 0; k < 4; k++) p.rgba[q + k] = on ? r.glow![o + k]! : 0;
  }
}

function paintClouds(part: DayPart): TitleLayers['clouds'] {
  const tone = MOODS[part].cloud, shadow = part === 'night' ? 0.5 : 0.24;
  return ([[58, 20, 5, 62, 2.1, 0.08], [72, 24, 2, 128, 1.3, 0.6], [40, 14, 8, 150, 2.7, 0.86], [66, 22, 11, 178, 0.9, 0.36], [44, 14, 14, 200, 1.1, 0.95], [62, 20, 17, 26, 1.7, 0.7]] as const).map(([w, h, seed, y, speed, start]) => {
    const p = new Pix(w + 24, h + 12);
    cloud(p, w / 2 + 12, h + 8, w, tone, seed, shadow);
    return { image: crop(p), y, speed, start: start * (TITLE_W + 130) };
  });
}

function* paintMill(part: DayPart): Generator<void, TitleLayers['mill']> {
  const { tone, amount, lit } = MOODS[part], model = modelFor('mill'), count = model.frames ?? 1;
  const frames: PixelRaster[] = [];
  let x = 0, y = 0;
  for (let f = 0; f < count; f++) {
    const m = model.build({ tier: 2, frame: f }), r = rasterize(m), p = new Pix(r.width, r.height);
    p.stamp(r, 0, 0).map((c) => multiply(c, tone, amount));
    if (lit > 0 && r.glow) p.stamp({ width: r.width, height: r.height, rgba: r.glow }, 0, 0, { alpha: lit });
    x = MILL.x - (r.originX + m.w - m.d);
    y = MILL.y - (r.originY + (m.w + m.d) / 2);
    frames.push(p);
    yield;
  }
  return { frames, x, y };
}

export function* paintTitle(part: DayPart): Generator<void, TitleLayers> {
  const back = paintSky(part);
  yield;
  const clouds = paintClouds(part);
  yield;
  const land = yield* paintLand(part);
  yield;
  const mill = yield* paintMill(part);
  releaseSprites();
  return { part, back, land, clouds, mill };
}
