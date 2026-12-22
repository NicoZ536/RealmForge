/**
 * 2D-Pixelmaler für Icons und Illustrationen – reine Berechnung ohne DOM.
 *
 * Grundidee: Formen werden als Maske gezeichnet und anschließend „aufgeblasen“: Aus dem Abstand zum Rand
 * entsteht eine Oberfläche, die mit Licht von links oben auf eine Farbrampe abgebildet wird. So bekommen
 * alle Motive dieselbe Plastizität; Konturen setzt `outline()` in abgedunkelter Nachbarfarbe.
 */
export interface PixelRaster {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

/** Farbrampe von dunkel (0) nach hell (5); Index 3 ist der Grundton. */
export type Ramp = readonly [number, number, number, number, number, number];
export type Ink = number | ((x: number, y: number) => number);
export type Point = readonly [x: number, y: number];

export function blend(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
export function scaleColor(c: number, f: number): number {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const SHADOW = 0x2a1a4e;
const SUN = 0xfff3c4;
const ramps = new Map<number, Ramp>();
/** Rampe mit Farbverschiebung: Schatten kippen ins Violette, Lichter ins Warme. */
export function ramp(base: number): Ramp {
  const cached = ramps.get(base);
  if (cached) return cached;
  const made: Ramp = [
    blend(scaleColor(base, 0.46), SHADOW, 0.3),
    blend(scaleColor(base, 0.64), SHADOW, 0.2),
    blend(scaleColor(base, 0.83), SHADOW, 0.09),
    base,
    blend(scaleColor(base, 1.14), SUN, 0.2),
    blend(scaleColor(base, 1.25), SUN, 0.55),
  ];
  ramps.set(base, made);
  return made;
}

/** Deterministisches Rauschen 0..1. */
export function noise(x: number, y: number, seed = 0): number {
  let h = Math.imul(x + 131, 374761393) ^ Math.imul(y + 77, 668265263) ^ Math.imul(seed + 19, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Weiches 1D-Rauschen 0..1 für Hügel- und Wolkenlinien. */
export function wave(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
  return noise(i, 0, seed) * (1 - t) + noise(i + 1, 0, seed) * t;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Schwellwert 0..1 der geordneten 4×4-Rasterung. */
export const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** Formensprache aller Zeichnungen. Koordinaten beziehen sich auf Pixelkanten (Pixelmitte = +0.5). */
export class Mask {
  readonly bits: Uint8Array;
  private value = 1;
  constructor(readonly width: number, readonly height: number) {
    this.bits = new Uint8Array(width * height);
  }

  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height && this.bits[y * this.width + x] === 1;
  }
  px(x: number, y: number): this {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.bits[Math.floor(y) * this.width + Math.floor(x)] = this.value;
    return this;
  }
  /** Zeichnet die Formen in `draw` als Ausschnitt. */
  cut(draw: (m: Mask) => void): this {
    this.value = 0;
    draw(this);
    this.value = 1;
    return this;
  }
  where(test: (x: number, y: number) => boolean, x0 = 0, y0 = 0, x1 = this.width, y1 = this.height): this {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.height, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.width, Math.ceil(x1)); x++) if (test(x + 0.5, y + 0.5)) this.px(x, y);
    }
    return this;
  }
  rect(x: number, y: number, w: number, h: number): this {
    return this.where(() => true, x, y, x + w, y + h);
  }
  ellipse(cx: number, cy: number, rx: number, ry = rx): this {
    return this.where((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, cx - rx, cy - ry, cx + rx + 1, cy + ry + 1);
  }
  poly(...pts: Point[]): this {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return this.where((x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    }, Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1);
  }
  /** Strich mit runden Enden; `width1` erlaubt Verjüngung. */
  line(x0: number, y0: number, x1: number, y1: number, width = 1.5, width1 = width): this {
    const dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1, r = Math.max(width, width1) / 2 + 1;
    return this.where((x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len));
      const w = (width + (width1 - width) * t) / 2;
      return (x - x0 - dx * t) ** 2 + (y - y0 - dy * t) ** 2 <= w * w;
    }, Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r);
  }
  path(width: number, ...pts: Point[]): this {
    for (let i = 1; i < pts.length; i++) this.line(pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1], width);
    return this;
  }
  /** Kreisbogen (Winkel in Grad, 0 = rechts, im Uhrzeigersinn). */
  arc(cx: number, cy: number, r: number, width: number, from = 0, to = 360): this {
    const R = r + width;
    return this.where((x, y) => {
      if (Math.abs(Math.hypot(x - cx, y - cy) - r) > width / 2) return false;
      const a = ((Math.atan2(y - cy, x - cx) * 180) / Math.PI - from + 720) % 360;
      return a <= to - from;
    }, cx - R, cy - R, cx + R + 1, cy + R + 1);
  }
  /** Zeichenraster: jedes Zeichen außer Leerzeichen und Punkt setzt einen Pixel. */
  grid(x: number, y: number, rows: readonly string[]): this {
    rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== ' ' && c !== '.') this.px(x + i, y + j); }));
    return this;
  }
}

export interface PartOptions {
  /** Breite der gewölbten Randzone in Pixeln; 0 = flach. */
  round?: number;
  /** Trennlinie gegenüber bereits Gezeichnetem. */
  edge?: boolean;
  /** Hellt auf (>0) oder dunkelt ab (<0). */
  bias?: number;
  /** Nur auf bereits deckende Pixel malen. */
  clip?: boolean;
  /** Übergänge der Rampe rastern (für große Flächen). */
  dither?: boolean;
}

const LX = -0.52, LY = -0.66, LZ = 0.54;

export class Pix implements PixelRaster {
  readonly rgba: Uint8ClampedArray;
  constructor(readonly width: number, readonly height: number) {
    this.rgba = new Uint8ClampedArray(width * height * 4);
  }

  alpha(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? 0 : this.rgba[(y * this.width + x) * 4 + 3]!;
  }
  color(x: number, y: number): number {
    const o = (y * this.width + x) * 4;
    return (this.rgba[o]! << 16) | (this.rgba[o + 1]! << 8) | this.rgba[o + 2]!;
  }
  set(x: number, y: number, c: number, a = 1): this {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || a <= 0) return this;
    const o = (y * this.width + x) * 4, back = this.rgba[o + 3]! / 255, out = a + back * (1 - a);
    for (let i = 0; i < 3; i++) {
      const src = (c >> (16 - i * 8)) & 255;
      this.rgba[o + i] = (src * a + this.rgba[o + i]! * back * (1 - a)) / out;
    }
    this.rgba[o + 3] = out * 255;
    return this;
  }
  /** Einzelne Akzentpixel: dots(farbe, x,y, x,y, …) */
  dots(c: number, ...xy: number[]): this {
    for (let i = 0; i < xy.length; i += 2) this.set(xy[i]!, xy[i + 1]!, c);
    return this;
  }

  mask(draw: (m: Mask) => void): Mask {
    const m = new Mask(this.width, this.height);
    draw(m);
    return m;
  }
  /** Flache Füllung. */
  fill(ink: Ink, draw: (m: Mask) => void, options: { clip?: boolean; alpha?: number } = {}): this {
    const m = this.mask(draw), { clip = false, alpha = 1 } = options;
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      if (!m.has(x, y) || (clip && this.alpha(x, y) === 0)) continue;
      this.set(x, y, typeof ink === 'function' ? ink(x, y) : ink, alpha);
    }
    return this;
  }
  /** Plastisches Bauteil: Maske aufblasen, beleuchten, gegen den Hintergrund abgrenzen. */
  part(tone: number | Ramp, draw: (m: Mask) => void, options: PartOptions = {}): this {
    const { round = 3, edge = true, bias = 0, clip = false, dither = false } = options;
    const r = typeof tone === 'number' ? ramp(tone) : tone;
    const m = this.mask(draw), w = this.width, h = this.height;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m.has(x, y)) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 < 0) return this;
    if (edge) {
      const line = blend(scaleColor(r[0], 0.62), 0x1c1030, 0.35);
      for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
        if (m.has(x, y) || this.alpha(x, y) === 0) continue;
        if (m.has(x - 1, y) || m.has(x + 1, y) || m.has(x, y - 1) || m.has(x, y + 1)) this.set(x, y, line);
      }
    }
    const reach = Math.ceil(round);
    const rise = (x: number, y: number): number => {
      if (!m.has(x, y)) return 0;
      if (round <= 0) return 1;
      let best = round;
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        if (!m.has(x + i, y + j)) best = Math.min(best, Math.hypot(i, j) - 0.35);
      }
      const t = 1 - Math.max(0, best) / round;
      return Math.sqrt(Math.max(0, 1 - t * t)) * round;
    };
    const bw = x1 - x0 + 3, field = new Float32Array(bw * (y1 - y0 + 3));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) field[(y - y0 + 1) * bw + x - x0 + 1] = rise(x, y);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!m.has(x, y) || (clip && this.alpha(x, y) === 0)) continue;
      const o = (y - y0 + 1) * bw + x - x0 + 1;
      const gx = round > 0 ? (field[o - 1]! - field[o + 1]!) / 2 : 0, gy = round > 0 ? (field[o - bw]! - field[o + bw]!) / 2 : 0;
      const light = (gx * LX + gy * LY + LZ) / Math.hypot(gx, gy, 1) + bias + (dither ? (bayer(x, y) - 0.5) * 0.24 : 0);
      this.set(x, y, r[light < -0.22 ? 0 : light < 0.1 ? 1 : light < 0.38 ? 2 : light < 0.74 ? 3 : light < 0.92 ? 4 : 5]);
    }
    return this;
  }
  /** Farbraster aus Zeichen; nicht zugeordnete Zeichen bleiben leer. */
  sprite(x: number, y: number, rows: readonly string[], palette: Record<string, number>): this {
    rows.forEach((row, j) => [...row].forEach((c, i) => {
      const color = palette[c];
      if (color !== undefined) this.set(x + i, y + j, color);
    }));
    return this;
  }
  /** Quader in 2:1-Isometrie; (x,y) = vordere untere Ecke, w nach rechts hinten, d nach links hinten. `taper` verjüngt nach oben (Barren). */
  isoBox(x: number, y: number, w: number, d: number, h: number, tone: number | Ramp, options: { edge?: boolean; taper?: number } = {}): this {
    const r = typeof tone === 'number' ? ramp(tone) : tone, { edge = true, taper = 0 } = options;
    const t = taper;
    const A: Point = [x, y], B: Point = [x + w, y - w / 2], D: Point = [x - d, y - d / 2];
    const a: Point = [x, y - h - t], b: Point = [x + w - 2 * t, y - w / 2 - h], c: Point = [x + w - d, y - (w + d) / 2 - h + t], e: Point = [x - d + 2 * t, y - d / 2 - h];
    if (edge) this.part(r, (m) => m.poly(A, B, b, c, e, D), { round: 0 });
    this.fill(r[1], (m) => m.poly(A, B, b, a));
    this.fill(r[3], (m) => m.poly(A, a, e, D));
    this.fill(r[4], (m) => m.poly(a, b, c, e));
    // Lichtkante an der Vorderkante der Deckfläche.
    this.fill(r[5], (m) => m.line(e[0] + 0.5, e[1] + 0.5, a[0] - 0.5, a[1] + 0.3, 0.9), { clip: true });
    return this;
  }

  /** Außenkontur in abgedunkelter Nachbarfarbe. */
  outline(strength = 1): this {
    const src = this.rgba.slice(), w = this.width, h = this.height;
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3]! > 200;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      const n = ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).find(([i, j]) => solid(x + i, y + j));
      if (!n) continue;
      const o = ((y + n[1]) * w + x + n[0]) * 4;
      const c = (((src[o]! * 0.24 + 18) | 0) << 16) | (((src[o + 1]! * 0.2 + 8) | 0) << 8) | ((src[o + 2]! * 0.26 + 20) | 0);
      this.set(x, y, c, strength);
    }
    return this;
  }

  stamp(src: PixelRaster, x: number, y: number, options: { flip?: boolean; alpha?: number; tint?: number; amount?: number } = {}): this {
    const { flip = false, alpha = 1, tint = 0, amount = 0 } = options;
    for (let j = 0; j < src.height; j++) for (let i = 0; i < src.width; i++) {
      const o = (j * src.width + (flip ? src.width - 1 - i : i)) * 4, a = src.rgba[o + 3]!;
      if (a === 0) continue;
      let c = (src.rgba[o]! << 16) | (src.rgba[o + 1]! << 8) | src.rgba[o + 2]!;
      if (amount > 0) c = blend(c, tint, amount);
      this.set(Math.round(x) + i, Math.round(y) + j, c, (a / 255) * alpha);
    }
    return this;
  }
  /** Verändert jede deckende Farbe. */
  map(fn: (c: number, x: number, y: number) => number, from = 0, to = this.height): this {
    for (let y = from; y < to; y++) for (let x = 0; x < this.width; x++) {
      const o = (y * this.width + x) * 4;
      if (this.rgba[o + 3] === 0) continue;
      const c = fn(this.color(x, y), x, y);
      this.rgba[o] = (c >> 16) & 255; this.rgba[o + 1] = (c >> 8) & 255; this.rgba[o + 2] = c & 255;
    }
    return this;
  }
}

/** Schneidet transparente Ränder ab. */
export function crop(src: PixelRaster): PixelRaster {
  let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1;
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) if (src.rgba[(y * src.width + x) * 4 + 3]! > 0) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return { width: 1, height: 1, rgba: new Uint8ClampedArray(4) };
  const width = x1 - x0 + 1, height = y1 - y0 + 1, rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) rgba.set(src.rgba.subarray(((y + y0) * src.width + x0) * 4, ((y + y0) * src.width + x0 + width) * 4), y * width * 4);
  return { width, height, rgba };
}

/** Ganzzahlige Vergrößerung ohne Glättung. */
export function enlarge(src: PixelRaster, factor: number): PixelRaster {
  if (factor <= 1) return src;
  const width = src.width * factor, height = src.height * factor, from = new Uint32Array(src.rgba.buffer, src.rgba.byteOffset, src.width * src.height);
  const to = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / factor) * src.width;
    for (let x = 0; x < width; x++) to[y * width + x] = from[row + Math.floor(x / factor)]!;
  }
  return { width, height, rgba: new Uint8ClampedArray(to.buffer) };
}
