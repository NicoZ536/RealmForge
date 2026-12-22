/** Bauteile für Wohnhäuser, Wirtschafts- und Verwaltungsbauten. */
import { COL, GLOW, MAT, TILE, Voxels, hash3, mix, shade, type Axis, type Face, type Paint, type RGB } from '../voxel';
import type { Anchor, BuildingModel, ModelContext, Tier } from './types';

/** Grundriss eines Baukörpers in Voxeln. */
export interface Rect { x: number; y: number; w: number; d: number }
export const rect = (x: number, y: number, w: number, d: number): Rect => ({ x, y, w, d });
export const grow = (r: Rect, n: number): Rect => rect(r.x - n, r.y - n, r.w + 2 * n, r.d + 2 * n);
export const FACES: readonly Face[] = ['+y', '+x', '-y', '-x'];

// ───────────────────────────── Oberflächen ─────────────────────────────

/** Ruhiges Quadermauerwerk für große Flächen. */
export const ashlar = (c: RGB = 0xc3bfb2): Paint => (x, y, z) => {
  const row = Math.floor(z / 4);
  const u = x + y + (row % 2) * 4;
  if (z % 4 === 3 || u % 8 === 7) return shade(c, 0.87);
  const n = hash3(Math.floor(u / 8), row, 21);
  return shade(c, n > 0.86 ? 0.93 : 0.98 + n * 0.06);
};
/** Dachziegel mit weicher Reihung. */
export const tiles = (c: RGB): Paint => (x, y, z) => {
  const row = Math.floor(z / 2);
  const n = hash3(Math.floor((x + y + (row % 2) * 2) / 4), row, 31);
  return shade(c, (z % 2 === 0 ? 0.86 : 1.04) * (n > 0.88 ? 0.86 : n < 0.1 ? 1.13 : 0.97 + n * 0.06));
};
/** Grobe Holzschindeln, unregelmäßiger als Ziegel. */
export const shakes = (c: RGB): Paint => (x, y, z) => {
  const row = Math.floor(z / 2);
  const n = hash3(Math.floor((x + y + row) / 3), row, 13);
  return shade(c, (z % 2 === 0 ? 0.84 : 1.02) * (0.84 + n * 0.32));
};
/** Stehfalz-Metalldach (Kupfer, Blei). */
export const seam = (c: RGB): Paint => (x, y, z) => shade(c, ((x - y + 64) % 4 === 0 ? 0.82 : 1) * (0.96 + hash3(x, y, z) * 0.08));
/** Pflaster aus unregelmäßigen Steinen. */
export const cobble = (c: RGB = 0xb0a898): Paint => (x, y) => {
  const n = hash3(Math.floor((x + (Math.floor(y / 2) % 2)) / 2), Math.floor(y / 2), 3);
  return shade(c, 0.88 + n * 0.2);
};
export const slabs = (c: RGB = 0xcfc8b8): Paint => (x, y) => shade(c, (x % 4 === 0 || y % 4 === 0 ? 0.88 : 1) * (0.97 + hash3(x >> 2, y >> 2, 4) * 0.07));
export const LIT = COL.window | GLOW;
const pane = (lit: boolean): Paint => lit
  ? (x, y, z) => (hash3(x + y, z >> 1, 77) > 0.8 ? 0xffdc8c : COL.window) | GLOW
  : (x, y, z) => ((x + y + z) % 5 === 0 ? 0xb5dbe6 : 0x5d8ba6);
/** Buntglas. */
export const stained: Paint = (x, y, z) => [0xff7a5c, 0x6fb7ff, 0xffd45e, 0x8fe08a, 0xc08bff][Math.floor(hash3(x + y, z >> 1, 41) * 5)]! | GLOW;

// ───────────────────────────── Bitmap-Zeichen ─────────────────────────────

export type Palette = Record<string, Paint>;
export const GLYPH = {
  mug: ['.www..', 'wwwww.', 'yyyyyy', 'yoyo.y', 'yoyoyy', 'yyyy..'],
  book: ['b...b', 'bbbbb', 'wwbww', 'wwbww', 'bbbbb'],
  coin: ['.gg.', 'ggGg', 'gGgg', '.gg.'],
  cross: ['.c.', 'ccc', '.c.'],
  bigCross: ['..cc..', '..cc..', 'cccccc', 'cccccc', '..cc..', '..cc..'],
  scales: ['..g..', 'ggggg', 'g.g.g', 'G.g.G', '..g..', '.ggg.'],
  shield: ['ggggg', 'gsSsg', 'gSSSg', 'gsSsg', '.gsg.', '..g..'],
  crown: ['g.g.g', 'g.g.g', 'ggggg', 'GgGgG'],
  swords: ['w...w', '.w.w.', '..w..', '.w.w.', 'g...g'],
  star: ['..g..', '.ggg.', 'ggggg', '.ggg.', '..g..'],
  ship: ['..w..', '.www.', '.www.', 'bbbbb', '.bbb.'],
  lion: ['g.g..', 'ggg.g', '.gggg', '.g.g.'],
} as const;
export const PAL: Palette = {
  w: MAT.flat(0xfff6e0), y: MAT.flat(0xf0b73c), o: MAT.flat(0xc9872a), b: MAT.flat(0x5a3a26), g: MAT.flat(COL.gold), G: MAT.flat(0xfff0a8),
  c: MAT.flat(0x3e9a5c), s: MAT.flat(0x3a62b0), S: MAT.flat(0xf6e8c8), r: MAT.flat(COL.red),
};

// ───────────────────────────── Bauplatz ─────────────────────────────

export interface RoofStyle {
  paint: Paint;
  /** Giebelfüllung. */
  fill?: Paint;
  steep?: number;
  over?: number;
  trim?: Paint;
  ridge?: Paint;
  /** Krüppelwalm: Anteil der Giebelhöhe, ab dem abgeschrägt wird. */
  clip?: number;
}
export interface WindowStyle {
  w?: number; h?: number; frame?: Paint; lit?: boolean; arch?: boolean; shutter?: RGB; flowers?: RGB; glass?: Paint; bars?: boolean; sill?: Paint;
}
export interface DoorStyle { w?: number; h?: number; paint?: Paint; frame?: Paint; arch?: boolean; steps?: number; lamp?: boolean; canopy?: Paint }

const WOOD = MAT.flat(COL.darkWood);

export class Site extends Voxels {
  readonly smoke: Anchor[] = [];
  readonly sparkle: Anchor[] = [];
  readonly sparks: Anchor[] = [];
  constructor(w: number, d: number, h: number, readonly frame = 0) { super(w, d, h); }

  /** Schneller Quader für ganzzahlige Maße (die meisten Voxel entstehen hier). */
  override box(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint): this {
    if (!Number.isInteger(x + y * 3 + z * 7) || !Number.isInteger(w + d * 3 + h * 7)) return super.box(x, y, z, w, d, h, paint);
    const x0 = Math.max(0, x), x1 = Math.min(this.w, x + w), y0 = Math.max(0, y), y1 = Math.min(this.d, y + d), z1 = Math.min(this.h, z + h);
    for (let k = Math.max(0, z); k < z1; k++) for (let j = y0; j < y1; j++) {
      const row = (k * this.d + j) * this.w;
      for (let i = x0; i < x1; i++) this.data[row + i] = ((typeof paint === 'function' ? paint(i, j, k) : paint) & 0x1ffffff) | 0x2000000;
    }
    return this;
  }

  // ── Wände ──

  /** Hohle Außenwände (der Rohbau zeigt so echte Räume); `cap` schließt oben ab. */
  walls(r: Rect, z: number, h: number, paint: Paint, cap?: Paint): this {
    const t = 2;
    this.box(r.x, r.y, z, r.w, 1, 1, paint).box(r.x, r.y, z, r.w, t, h, paint).box(r.x, r.y + r.d - t, z, r.w, t, h, paint);
    this.box(r.x, r.y + t, z, t, r.d - 2 * t, h, paint).box(r.x + r.w - t, r.y + t, z, t, r.d - 2 * t, h, paint);
    this.box(r.x + t, r.y + t, z, r.w - 2 * t, r.d - 2 * t, 1, MAT.planks(COL.lightWood));
    if (cap) this.box(r.x + t, r.y + t, z + h - 1, r.w - 2 * t, r.d - 2 * t, 1, cap);
    return this;
  }
  /** Umlaufendes Gesims, `out` Voxel vorspringend. */
  band(r: Rect, z: number, h: number, paint: Paint, out = 1): this {
    const g = grow(r, out);
    this.box(g.x, g.y, z, g.w, out + 1, h, paint).box(g.x, g.y + g.d - out - 1, z, g.w, out + 1, h, paint);
    return this.box(g.x, g.y, z, out + 1, g.d, h, paint).box(g.x + g.w - out - 1, g.y, z, out + 1, g.d, h, paint);
  }
  /** Eckquader. */
  quoins(r: Rect, z: number, h: number, paint: Paint): this {
    for (let k = 0; k < h; k++) {
      const n = k % 6 < 3 ? 3 : 2;
      for (let i = 0; i < n; i++) for (const [cx, cy, sx, sy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.d - 1, 1, -1], [r.x + r.w - 1, r.y + r.d - 1, -1, -1]] as const) {
        this.set(cx + sx * i, cy, z + k, paint).set(cx, cy + sy * i, z + k, paint);
      }
    }
    return this;
  }
  at(r: Rect, f: Face, out = 0): number {
    return f === '+x' ? r.x + r.w - 1 + out : f === '-x' ? r.x - out : f === '+y' ? r.y + r.d - 1 + out : r.y - out;
  }
  /** Rechteck auf der Wand; `u` relativ zum Wandanfang, out=0 bündig, 1 = aufgesetzt. */
  on(r: Rect, f: Face, u: number, z: number, w: number, h: number, paint: Paint, out = 0): this {
    return this.panel(f, this.at(r, f, out), (f[1] === 'x' ? r.y : r.x) + u, z, w, h, paint);
  }
  len(r: Rect, f: Face): number { return f[1] === 'x' ? r.d : r.w; }
  /** Bitmap auf eine Ebene; Zeilen von oben nach unten, von außen richtig herum lesbar. */
  glyph(r: Rect, f: Face, u: number, z: number, rows: readonly string[], pal: Palette = PAL, out = 1): this {
    const mirror = f === '+x' || f === '-y';
    rows.forEach((row, k) => {
      for (let i = 0; i < row.length; i++) {
        const p = pal[row[mirror ? row.length - 1 - i : i]!];
        if (p !== undefined) this.on(r, f, u + i, z + rows.length - 1 - k, 1, 1, p, out);
      }
    });
    return this;
  }

  // ── Öffnungen ──

  /** Fenster mit Rahmen; `u` ist die linke Glaskante. */
  win(r: Rect, f: Face, u: number, z: number, o: WindowStyle = {}): this {
    const { w = 3, h = 4, frame = WOOD, lit = true, arch = false } = o;
    this.on(r, f, u - 1, z - 1, w + 2, h + 2, frame);
    this.on(r, f, u, z, w, h, o.glass ?? pane(lit));
    if (arch) {
      this.on(r, f, u - 1, z + h, 1, 1, frame).on(r, f, u, z + h - 1, 1, 1, frame).on(r, f, u + w - 1, z + h - 1, 1, 1, frame);
    }
    if (o.bars) for (let i = 1; i < w; i += 2) this.on(r, f, u + i, z, 1, h, frame);
    else if (w >= 5) this.on(r, f, u + (w >> 1), z, 1, h, frame);
    if (h >= 6 && w >= 4 && !o.bars) this.on(r, f, u, z + (h >> 1), w, 1, frame);
    if (o.sill) this.on(r, f, u - 1, z - 1, w + 2, 1, o.sill, 1);
    if (o.shutter !== undefined) {
      const p: Paint = (_x, _y, k) => shade(o.shutter!, (k - z) % 2 === 0 ? 1 : 0.86);
      this.on(r, f, u - 2, z, 2, h, p).on(r, f, u + w, z, 2, h, p);
    }
    if (o.flowers !== undefined) {
      const c = o.flowers;
      this.on(r, f, u - 1, z - 2, w + 2, 1, WOOD, 1);
      this.on(r, f, u - 1, z - 1, w + 2, 1, (x, y) => ((x + y) % 2 === 0 ? c : COL.leaf), 1);
    }
    return this;
  }
  /** Mehrere gleiche Fenster gleichmäßig über die Wand verteilt. */
  wins(r: Rect, f: Face, z: number, n: number, o: WindowStyle = {}, dark = -1): this {
    const w = o.w ?? 3, L = this.len(r, f);
    for (let i = 0; i < n; i++) this.win(r, f, Math.round((L * (i + 0.5)) / n - w / 2), z, i === dark ? { ...o, lit: false } : o);
    return this;
  }
  door(r: Rect, f: Face, u: number, z: number, o: DoorStyle = {}): this {
    const { w = 4, h = 7, paint = MAT.planks(COL.darkWood), frame = MAT.flat(COL.lightWood), arch = false } = o;
    this.on(r, f, u - 1, z, w + 2, h + 1, frame);
    this.on(r, f, u, z, w, h, paint);
    if (arch) this.on(r, f, u - 1, z + h, 1, 1, frame).on(r, f, u, z + h - 1, 1, 1, frame).on(r, f, u + w - 1, z + h - 1, 1, 1, frame).on(r, f, u, z + h, w, 1, frame);
    if (w >= 6) this.on(r, f, u + (w >> 1), z, 1, h, MAT.flat(0x3a2418));
    this.on(r, f, u + (w >= 6 ? (w >> 1) + 1 : w - 1), z + 3, 1, 1, MAT.flat(COL.gold));
    for (let s = 0; s < (o.steps ?? 0); s++) for (let t = 1; t <= (o.steps ?? 0) - s; t++) this.on(r, f, u - 1, z - (o.steps ?? 0) + s, w + 2, 1, MAT.flat(COL.lightStone), t);
    if (o.lamp) this.on(r, f, u + w + 1, z + 5, 1, 2, MAT.glow(0xffd97a), 1).on(r, f, u + w + 1, z + 7, 1, 1, MAT.flat(0x3a3a44), 1);
    if (o.canopy !== undefined) {
      this.on(r, f, u - 2, z + h + 1, w + 4, 2, o.canopy, 1).on(r, f, u - 2, z + h, w + 4, 2, o.canopy, 2).on(r, f, u - 2, z + h, w + 4, 1, o.canopy, 3);
    }
    return this;
  }

  // ── Dächer ──

  /** Dach aus einem Höhenfeld: Deckung folgt der Oberfläche, darunter Füllung innerhalb des Überstands. */
  field(x: number, y: number, z: number, w: number, d: number, top: (i: number, j: number) => number, s: RoofStyle, edge: (i: number, j: number) => boolean = () => false): this {
    const over = s.over ?? 1;
    const hm = new Int16Array(w * d);
    let peak = 0;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const t = Math.floor(top(i, j)); hm[j * w + i] = t; if (t > peak) peak = t; }
    const q = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= d ? 999 : hm[j * w + i]!);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const t = q(i, j);
      if (t < 0) continue;
      const below = Math.max(0, Math.min(t - 1, q(i - 1, j), q(i + 1, j), q(i, j - 1), q(i, j + 1)));
      const inside = i >= over && j >= over && i < w - over && j < d - over;
      // Füllung nur am Rand – der Dachboden bleibt hohl
      const rim = i < over + 2 || j < over + 2 || i >= w - over - 2 || j >= d - over - 2;
      for (let k = inside && rim && s.fill ? 0 : below; k <= t; k++) {
        const skin = k >= below;
        const p = !skin ? s.fill! : k === t && t === peak && s.ridge ? s.ridge : s.trim && edge(i, j) ? s.trim : s.paint;
        this.set(x + i, y + j, z + k, p);
      }
    }
    return this;
  }
  /** Satteldach über `r` mit Überstand. */
  gableRoof(r: Rect, z: number, axis: Axis, s: RoofStyle): this {
    const over = s.over ?? 1, st = s.steep ?? 1, g = grow(r, over);
    const span = axis === 'x' ? g.d : g.w, len = axis === 'x' ? g.w : g.d;
    const peak = Math.floor(((span - 1) >> 1) * st) + 1;
    const clip = s.clip === undefined ? 999 : Math.floor(peak * s.clip);
    const top = (i: number, j: number) => {
      const a = axis === 'x' ? j : i, l = axis === 'x' ? i : j;
      return Math.min(Math.floor(Math.min(a, span - 1 - a) * st) + 1, clip + Math.min(l, len - 1 - l) * 1.4);
    };
    return this.field(g.x, g.y, z, g.w, g.d, top, s, (i, j) => { const l = axis === 'x' ? i : j; return l === 0 || l === len - 1; });
  }
  /** Walmdach; `profile` erlaubt Mansard- und Glockenformen (Abstand vom Rand → Höhe). */
  hipRoof(r: Rect, z: number, s: RoofStyle & { profile?: (dist: number) => number; maxH?: number }): this {
    const g = grow(r, s.over ?? 1), st = s.steep ?? 1, cap = s.maxH ?? 999;
    const prof = s.profile ?? ((n: number) => n * st + 1);
    return this.field(g.x, g.y, z, g.w, g.d, (i, j) => Math.min(cap, prof(Math.min(i, j, g.w - 1 - i, g.d - 1 - j))), s);
  }
  /** Mansard-Giebeldach (Scheunenform): unten steil, oben flach. */
  gambrel(r: Rect, z: number, axis: Axis, s: RoofStyle, brk = 4, lower = 1.8, upper = 0.6): this {
    const g = grow(r, s.over ?? 1), span = axis === 'x' ? g.d : g.w, len = axis === 'x' ? g.w : g.d;
    const prof = (n: number) => (n <= brk ? n * lower : brk * lower + (n - brk) * upper) + 1;
    return this.field(g.x, g.y, z, g.w, g.d, (i, j) => { const a = axis === 'x' ? j : i; return prof(Math.min(a, span - 1 - a)); }, s, (i, j) => { const l = axis === 'x' ? i : j; return l === 0 || l === len - 1; });
  }
  /** Hohler Zylinder; spart Volumen bei großen Türmen. */
  tube(cx: number, cy: number, z: number, r: number, h: number, paint: Paint, thick = 2.6): this {
    if (r <= thick + 1) return this.cylinder(cx, cy, z, r, h, paint);
    const R = Math.ceil(r), inner = (r - thick) * (r - thick);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const q = i * i + j * j;
      if (q <= r * r + 0.4 && q >= inner) for (let k = 0; k < h; k++) this.set(cx + i, cy + j, z + k, paint);
    }
    return this;
  }
  /** Runder Turmhelm mit leicht geschwungener Traufe. */
  spire(cx: number, cy: number, z: number, r: number, h: number, paint: Paint, tip: Paint | null = MAT.flat(COL.gold)): this {
    for (let k = 0; k < h; k++) { const t = k / h; this.tube(cx, cy, z + k, Math.max(0, r * (1 - t) * (1 - 0.32 * Math.sin(t * Math.PI))), 1, paint); }
    if (tip) this.box(cx, cy, z + h, 1, 1, 3, tip);
    return this;
  }
  /** Quadratischer Spitzhelm. */
  steeple(r: Rect, z: number, h: number, paint: Paint, tip: Paint | null = MAT.flat(COL.gold)): this {
    const half = (Math.min(r.w, r.d) + 2) / 2;
    this.hipRoof(r, z, { paint, profile: (n) => (h * Math.pow(n / Math.max(1, Math.ceil(half) - 1), 1.35)) + 1 });
    if (tip) this.box(r.x + (r.w >> 1), r.y + (r.d >> 1), z + h, 1, 1, 4, tip);
    return this;
  }
  dome(cx: number, cy: number, z: number, r: number, h: number, paint: Paint): this {
    for (let k = 0; k < h; k++) this.cylinder(cx, cy, z + k, r * Math.sqrt(Math.max(0, 1 - (k / h) ** 2)), 1, paint);
    return this;
  }
  /** Gaube mit Fenster; Vorderkante bei `front` (absolute Koordinate), reicht `depth` nach innen. */
  dormer(f: Face, u: number, front: number, z: number, depth: number, wall: Paint, roof: RoofStyle, o: { w?: number; h?: number; lit?: boolean; glass?: Paint } = {}): this {
    const { w = 5, h = 5 } = o;
    const r = f === '+y' ? rect(u, front - depth + 1, w, depth) : f === '-y' ? rect(u, front, w, depth) : f === '+x' ? rect(front - depth + 1, u, depth, w) : rect(front, u, depth, w);
    this.box(r.x, r.y, z, r.w, r.d, h, wall);
    this.win(r, f, (w - 3) >> 1, z + 1, { w: w % 2 === 0 ? 4 : 3, h: h - 2, lit: o.lit ?? true, ...(o.glass === undefined ? {} : { glass: o.glass }) });
    return this.gableRoof(r, z + h - 1, f[1] === 'x' ? 'x' : 'y', { fill: wall, ...roof, steep: 1, over: 1 });
  }
  /** Treppengiebel als Schildwand vor dem Dach. */
  stepGable(r: Rect, f: Face, z: number, paint: Paint, coping: Paint, steep = 1, step = 3): this {
    const L = this.len(r, f);
    for (let u = 0; u < L; u++) {
      const h = Math.floor((Math.floor(Math.min(u, L - 1 - u) / step) * step + step) * steep) + 2;
      for (let o = 0; o >= -1; o--) this.on(r, f, u, z, 1, h, paint, o).on(r, f, u, z + h, 1, 1, coping, o);
    }
    return this;
  }
  chimney(x: number, y: number, z: number, h: number, paint: Paint = MAT.bricks(), s = 3, smoking = true): this {
    this.box(x, y, z, s, s, h, paint);
    this.box(x, y, z + h - 3, s, s, 1, MAT.flat(0xcbbfae)).box(x, y, z + h - 1, s, s, 1, MAT.flat(0xa89a8c));
    if (s > 2) this.box(x + 1, y + 1, z + h - 1, s - 2, s - 2, 1, MAT.flat(0x2e2628));
    if (smoking) this.smoke.push([x + s / 2, y + s / 2, z + h]);
    return this;
  }
  crenels(r: Rect, z: number, paint: Paint, h = 3, step = 5): this {
    this.band(r, z, 1, paint, 0);
    const tooth = Math.ceil(step / 2);
    for (const f of FACES) {
      const L = this.len(r, f);
      for (let u = 0; u < L; u++) if (Math.min(u, L - 1 - u) % step < tooth) this.on(r, f, u, z + 1, 1, h - 1, paint);
    }
    return this;
  }
  roundCrenels(cx: number, cy: number, z: number, r: number, paint: Paint, h = 3): this {
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const q = i * i + j * j;
      if (q > r * r + 0.4 || q < (r - 1.2) * (r - 1.2)) continue;
      const a = Math.floor(((Math.atan2(j, i) + Math.PI) / (2 * Math.PI)) * 16);
      this.box(cx + i, cy + j, z, 1, 1, a % 2 === 0 ? h : 1, paint);
    }
    return this;
  }
  /** Runder Turm mit Zinnen oder Helm; liefert die Oberkante der Mauer. */
  roundTower(cx: number, cy: number, z: number, r: number, h: number, paint: Paint, o: { roof?: Paint; roofH?: number; lights?: number } = {}): this {
    this.tube(cx, cy, z, r, h, paint);
    this.tube(cx, cy, z, r + 0.8, 2, paint);
    this.cylinder(cx, cy, z + h - 2, r + 1, 2, MAT.flat(COL.lightStone));
    for (let k = 0; k < (o.lights ?? 1); k++) {
      const lz = z + h - 9 - k * 11;
      if (lz < z + 4) break;
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
        const X = Math.round(cx + dx), Y = Math.round(cy + dy);
        this.box(X, Y, lz, 1, 1, 4, MAT.flat(LIT));
      }
    }
    if (o.roof !== undefined) this.spire(cx, cy, z + h, r + 2, o.roofH ?? r * 3, o.roof);
    else this.roundCrenels(cx, cy, z + h, r + 1, paint);
    return this;
  }

  // ── Fahnen und Schilder ──

  /** Wehende Fahne am Mast. */
  flag(x: number, y: number, z: number, h: number, c: RGB, o: { len?: number; wid?: number; mark?: RGB; dir?: Axis; phase?: number; pole?: Paint; tail?: boolean } = {}): this {
    const { len = 8, wid = 5, mark, dir = 'x', phase = 0, tail = true } = o;
    this.box(x, y, z, 1, 1, h, o.pole ?? MAT.flat(COL.lightWood)).set(x, y, z + h, MAT.flat(COL.gold));
    for (let i = 1; i <= len; i++) {
      const a = i * 0.95 - (this.frame + phase) * (Math.PI / 2);
      const amp = Math.min(1, i / 3);
      const dz = Math.round(Math.sin(a) * 0.9 * amp - i * 0.08);
      const side = Math.round(Math.cos(a) * 0.7 * amp);
      for (let k = 0; k < wid; k++) {
        if (tail && i > len - 2 && Math.abs(k - (wid - 1) / 2) < i - (len - 2)) continue;
        const col = mark !== undefined && (k === wid >> 1 || i === 3) && i < len - 1 ? mark : shade(c, Math.cos(a) > 0.3 ? 1.12 : Math.cos(a) < -0.5 ? 0.84 : 1);
        this.set(dir === 'x' ? x + i : x + side, dir === 'x' ? y + side : y + i, z + h - 1 - k + dz, col);
      }
    }
    return this;
  }
  /** Wandbanner mit Zackensaum; schwingt mit dem Animationsbild. */
  banner(r: Rect, f: Face, u: number, top: number, w: number, h: number, c: RGB, trim: RGB = COL.gold, phase = 0): this {
    this.on(r, f, u - 1, top, w + 2, 1, MAT.flat(COL.gold), 1);
    const sway = (this.frame + phase) % 4;
    for (let k = 1; k <= h; k++) for (let i = 0; i < w; i++) {
      const tip = h - k;
      if (tip < (w >> 1) && Math.abs(i - (w - 1) / 2) > tip + 0.5) continue;
      const out = k > h - 3 && (sway === 1 || (sway === 2 && i < w / 2)) ? 2 : 1;
      const mid = Math.abs(i - (w - 1) / 2) < 1 && k > 2 && k < h - 2 && k % 5 !== 0;
      this.on(r, f, u + i, top - k, 1, 1, MAT.flat(mid ? trim : shade(c, i === 0 || i === w - 1 ? 0.86 : 1)), out);
    }
    return this;
  }
  /** Hängeschild an Ausleger, quer zur Wand; zeigt das Zeichen nach beiden Seiten. */
  hangSign(r: Rect, f: Face, u: number, z: number, glyph: readonly string[], board: Paint = MAT.flat(0xe9d6ac), pal: Palette = PAL): this {
    const gw = glyph[0]!.length, gh = glyph.length;
    const base = (f[1] === 'x' ? r.y : r.x) + u;
    const dir = f[0] === '+' ? 1 : -1;
    const put = (out: number, k: number, p: Paint) => { const a = this.at(r, f, out); return f[1] === 'x' ? this.set(a, base, k, p) : this.set(base, a, k, p); };
    for (let o = 1; o <= gw + 3; o++) put(o, z + gh + 2, MAT.flat(0x3a3a44));
    for (let i = 0; i < gw + 2; i++) for (let k = 0; k < gh + 2; k++) put(i + 1, z + k, board);
    glyph.forEach((row, k) => { for (let i = 0; i < gw; i++) { const p = pal[row[dir > 0 ? (f === '+y' ? gw - 1 - i : i) : i]!]; if (p !== undefined) put(i + 2, z + gh - k, p); } });
    return this;
  }
  /** Markise über Ladenfront. */
  awning(r: Rect, f: Face, u: number, z: number, w: number, a: RGB, b: RGB, depth = 4): this {
    for (let o = 1; o <= depth; o++) for (let i = 0; i < w; i++) {
      const c = Math.floor(i / 2) % 2 === 0 ? a : b;
      const k = z - Math.floor((o - 1) * 0.7);
      this.on(r, f, u + i, k, 1, 1, MAT.flat(c), o);
      if (o === depth) this.on(r, f, u + i, k - 1, 1, 1, MAT.flat(shade(c, 0.9)), o);
    }
    return this;
  }

  // ── Requisiten ──

  barrel(x: number, y: number, z = 0, c: RGB = 0x9c6535): this {
    for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      if ((i === 0 || i === 3) && (j === 0 || j === 3)) continue;
      this.set(x + i, y + j, z + k, k === 1 || k === 3 ? 0x55555f : k === 4 ? shade(c, 1.2) : shade(c, (i + j) % 2 ? 0.92 : 1.04));
    }
    return this;
  }
  crate(x: number, y: number, z = 0, s = 4, c: RGB = 0xd0a468): this {
    return this.box(x, y, z, s, s, s, (a, b, k) => {
      const e = [a - x, b - y, k - z].filter((v) => v === 0 || v === s - 1).length;
      return shade(c, e >= 2 ? 0.76 : (a + b + k) % 3 === 0 ? 0.93 : 1);
    });
  }
  sack(x: number, y: number, z = 0, c: RGB = 0xcdb283): this {
    return this.box(x, y, z, 3, 3, 3, MAT.noisy(c, 0.12)).set(x + 1, y + 1, z + 3, shade(c, 0.8));
  }
  bush(x: number, y: number, r = 2, c: RGB = COL.leaf, z = 0, bloom?: RGB): this {
    const leaf = MAT.leaves(c);
    return this.ellipsoid(x, y, z + r * 0.7, r, r, r, (a, b, k) => (bloom !== undefined && hash3(a, b, k + 9) > 0.78 ? bloom : typeof leaf === 'function' ? leaf(a, b, k) : leaf));
  }
  tree(x: number, y: number, h: number, r: number, c: RGB = COL.leaf, z = 0): this {
    this.box(x, y, z, 1, 1, h, WOOD).box(x + 1, y, z, 1, 1, h, WOOD);
    return this.ellipsoid(x, y, z + h + r * 0.6, r, r, r * 1.15, MAT.leaves(c));
  }
  /** Säulenzypresse bzw. Formschnitt. */
  cypress(x: number, y: number, h: number, r = 2, c: RGB = 0x3f7a42, z = 0): this {
    this.box(x, y, z, 1, 1, 2, WOOD);
    for (let k = 0; k < h; k++) this.cylinder(x, y, z + 1 + k, r * Math.sin(Math.PI * Math.min(1, 0.25 + (0.75 * k) / h)), 1, MAT.leaves(c));
    return this;
  }
  /** Lattenzaun entlang einer Achse. */
  fence(x: number, y: number, n: number, axis: Axis, c: RGB = COL.lightWood, h = 4, z = 0): this {
    for (let i = 0; i < n; i++) {
      const X = axis === 'x' ? x + i : x, Y = axis === 'x' ? y : y + i;
      if (i % 3 === 0 || i === n - 1) this.box(X, Y, z, 1, 1, h, MAT.flat(shade(c, 0.88)));
      else this.set(X, Y, z + h - 2, c);
    }
    return this;
  }
  hedge(x: number, y: number, w: number, d: number, h = 3, c: RGB = 0x457f3c, z = 0): this { return this.box(x, y, z, w, d, h, MAT.leaves(c)); }
  flowerbed(x: number, y: number, w: number, d: number, colors: readonly RGB[], z = 0): this {
    this.box(x, y, z, w, d, 1, MAT.soil());
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const n = hash3(x + i, y + j, 55);
      if (n > 0.18) this.set(x + i, y + j, z + 1, n > 0.52 ? colors[Math.floor(n * 97) % colors.length]! : COL.leaf);
    }
    return this;
  }
  lamp(x: number, y: number, h = 9, z = 0): this {
    return this.box(x, y, z, 1, 1, h, MAT.flat(0x3a3a44)).box(x - 1, y - 1, z + h, 2, 2, 3, MAT.glow(0xffd97a)).box(x - 1, y - 1, z + h + 3, 2, 2, 1, MAT.flat(0x4a4a58));
  }
  /** Lagerfeuer mit Steinkranz. */
  fire(x: number, y: number, r = 2): this {
    this.cylinder(x, y, 0, r + 1, 1, MAT.noisy(0x8d8a86, 0.3)).cylinder(x, y, 0, r - 0.4, 1, MAT.flat(0x3a2c28));
    this.cylinder(x, y, 1, r - 0.5, 1, MAT.glow(0xff6a2a)).box(x, y, 2, 1, 1, 3, MAT.glow(0xffd25e)).set(x - 1, y, 2, MAT.glow(0xff9a3c)).set(x, y + 1, 2, MAT.glow(0xff9a3c));
    this.smoke.push([x, y, 6]);
    this.sparks.push([x, y, 5]);
    return this;
  }
  column(x: number, y: number, z: number, h: number, paint: Paint = MAT.flat(0xf0ebdd), s = 2): this {
    this.box(x, y, z, s, s, h, paint);
    return this.box(x - 1, y - 1, z, s + 2, s + 2, 1, paint).box(x - 1, y - 1, z + h - 1, s + 2, s + 2, 1, paint);
  }
  /** Klassischer Dreiecksgiebel vor einer Wand. */
  pediment(r: Rect, f: Face, u: number, z: number, w: number, depth: number, paint: Paint, field: Paint): this {
    for (let o = 1; o <= depth; o++) for (let k = 0; k * 2 < w; k++) {
      const n = w - k * 2;
      this.on(r, f, u + k, z + k, n, 1, o === depth ? field : paint, o);
      if (o === depth) this.on(r, f, u + k, z + k, Math.min(2, n), 1, paint, o).on(r, f, u + w - k - Math.min(2, n), z + k, Math.min(2, n), 1, paint, o);
    }
    return this.on(r, f, u, z, w, 1, paint, depth);
  }
  /** Turmuhr, 7×7. */
  clock(r: Rect, f: Face, u: number, z: number): this {
    return this.glyph(r, f, u, z, ['.ggggg.', 'gwwkwwg', 'gwwkwwg', 'gwwkkwg', 'gwwwwwg', 'gwwwwwg', '.ggggg.'], { g: MAT.flat(COL.gold), w: MAT.glow(0xfff3cf), k: MAT.flat(0x3a2a2a) });
  }
  /** Marktstand; die Ware liegt an der Vorderkante `front`. */
  stall(x: number, y: number, w: number, d: number, front: Face, a: RGB, b: RGB, goods: readonly RGB[], z = 0): this {
    const r = rect(x, y, w, d), post = MAT.flat(COL.lightWood);
    for (const [i, j] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]] as const) this.box(x + i, y + j, z, 1, 1, 9, post);
    this.box(x, y, z, w, d, 3, MAT.planks(COL.wood));
    const alongX = front[1] === 'y', L = alongX ? w : d, D = alongX ? d : w;
    // Auslage ragt vor das Tuch
    for (let o = 1; o <= 3; o++) {
      this.on(r, front, 0, z, L, 4 - (o > 2 ? 1 : 0), MAT.planks(COL.lightWood), o);
      for (let u = 0; u < L; u++) if (u % 4 !== 3) this.on(r, front, u, z + 4 - (o > 2 ? 1 : 0), 1, 1, MAT.noisy(goods[Math.floor(u / 4) % goods.length]!, 0.3), o);
    }
    for (let q = -1; q <= D; q++) for (let u = -1; u <= L; u++) {
      const fall = front[0] === '+' ? D - q : q + 1;
      const c = Math.floor((u + 1) / 3) % 2 === 0 ? a : b;
      const k = z + 9 + Math.floor(fall * 0.45);
      const X = alongX ? x + u : x + q, Y = alongX ? y + q : y + u;
      this.set(X, Y, k, c).set(X, Y, k - 1, shade(c, 0.92));
      if ((front[0] === '+' ? q === D : q === -1) && Math.floor(u / 2) % 2 === 0) this.set(X, Y, k - 2, shade(c, 0.9));
    }
    return this;
  }
  /** Wirtshaustisch mit Bänken und Krügen. */
  table(x: number, y: number, n: number, axis: Axis, z = 0): this {
    const wood = MAT.flat(0xb98550), bench = MAT.flat(0x8a5c36);
    if (axis === 'x') this.box(x, y + 2, z + 3, n, 3, 1, wood).box(x + 1, y + 3, z, 1, 1, 3, bench).box(x + n - 2, y + 3, z, 1, 1, 3, bench).box(x, y, z + 1, n, 1, 1, bench).box(x, y + 6, z + 1, n, 1, 1, bench).set(x, y, z, bench).set(x + n - 1, y, z, bench).set(x, y + 6, z, bench).set(x + n - 1, y + 6, z, bench);
    else this.box(x + 2, y, z + 3, 3, n, 1, wood).box(x + 3, y + 1, z, 1, 1, 3, bench).box(x + 3, y + n - 2, z, 1, 1, 3, bench).box(x, y, z + 1, 1, n, 1, bench).box(x + 6, y, z + 1, 1, n, 1, bench).set(x, y, z, bench).set(x, y + n - 1, z, bench).set(x + 6, y, z, bench).set(x + 6, y + n - 1, z, bench);
    for (let i = 1; i < n - 1; i += 3) { const X = axis === 'x' ? x + i : x + 3, Y = axis === 'x' ? y + 3 : y + i; this.set(X, Y, z + 4, 0xf0b73c).set(X, Y, z + 5, 0xfff6e0); }
    return this;
  }
  /** Planwagen bzw. offener Karren, Deichsel nach +axis. */
  cart(x: number, y: number, axis: Axis, load: 'cover' | 'goods' | 'gold', cover: RGB = 0xeadfc4, z = 0): this {
    const put = (i: number, j: number, k: number, w: number, d: number, h: number, p: Paint) => (axis === 'x' ? this.box(x + i, y + j, z + k, w, d, h, p) : this.box(x + j, y + i, z + k, d, w, h, p));
    put(0, 1, 2, 11, 6, 3, MAT.planks(0xa8733f));
    put(1, 2, 4, 9, 4, 1, MAT.flat(0x5a3a26));
    for (const i of [1, 7]) for (const j of [0, 7]) { put(i, j, 0, 3, 1, 4, MAT.flat(0x5a3a26)); put(i - 1, j, 1, 5, 1, 2, MAT.flat(0x5a3a26)); put(i + 1, j, 1, 1, 1, 2, MAT.flat(0xc9a06a)); }
    put(11, 3, 2, 4, 2, 1, MAT.flat(0x7a4e2c));
    if (load === 'cover') for (let j = 0; j < 8; j++) put(0, j, 5, 11, 1, [3, 5, 6, 7, 7, 6, 5, 3][j]!, (a, b) => shade(cover, ((axis === 'x' ? a - x : b - y) % 5 === 0 ? 0.84 : 1)));
    else if (load === 'goods') { put(1, 2, 5, 4, 4, 4, MAT.planks(0xc99a5c)); put(6, 2, 5, 3, 2, 3, MAT.noisy(0xcdb283)); put(6, 4, 5, 3, 2, 2, MAT.flat(cover)); }
    else put(1, 2, 5, 9, 4, 1, MAT.noisy(COL.gold, 0.4));
    return this;
  }
  /** Übungspuppe. */
  dummy(x: number, y: number, z = 0): this {
    return this.box(x, y, z, 1, 1, 4, WOOD).box(x - 1, y - 1, z + 3, 3, 3, 5, MAT.thatch(0xdcb45c)).box(x - 3, y, z + 6, 7, 1, 1, WOOD).box(x - 1, y - 1, z + 8, 3, 3, 2, MAT.thatch(0xe6c274)).box(x - 1, y + 1, z + 4, 3, 1, 1, MAT.flat(COL.red));
  }
  /** Zielscheibe auf Dreibein. */
  target(x: number, y: number, f: Face, z = 0): this {
    const r = rect(x, y, 1, 1);
    const pal: Palette = { r: MAT.flat(COL.red), w: MAT.flat(0xfff6e0), y: MAT.flat(COL.gold) };
    this.box(x, y, z, 1, 1, 3, WOOD).glyph(r, f, -3, z + 2, ['..rrr..', '.rwwwr.', 'rwrrrwr', 'rwryrwr', 'rwrrrwr', '.rwwwr.', '..rrr..'], pal, 0);
    return this.on(r, f, -2, z, 1, 3, WOOD, -1).on(r, f, 2, z, 1, 3, WOOD, -1);
  }
  weaponRack(x: number, y: number, axis: Axis, z = 0): this {
    for (let i = 0; i < 9; i++) {
      const X = axis === 'x' ? x + i : x, Y = axis === 'x' ? y : y + i;
      this.set(X, Y, z + 3, COL.darkWood);
      if (i % 8 === 0) this.box(X, Y, z, 1, 1, 5, WOOD);
      else if (i % 2 === 0) this.box(X, Y, z, 1, 1, 6, MAT.flat(COL.lightWood)).box(X, Y, z + 6, 1, 1, 3, MAT.flat(0xc9d2da));
    }
    return this;
  }
  /** Rundbrunnen mit Fontäne. */
  fountain(x: number, y: number, r: number, z = 0, stone: Paint = MAT.flat(0xe4ddcc)): this {
    this.cylinder(x, y, z, r, 3, stone).cylinder(x, y, z + 1, r - 1.2, 2, MAT.water(0x59b0dc));
    this.cylinder(x, y, z + 1, 1, 6, stone).cylinder(x, y, z + 6, 2.2, 1, stone).cylinder(x, y, z + 7, 1.2, 1, MAT.flat(0xbfe8f7)).box(x, y, z + 8, 1, 1, 2, MAT.flat(0xe6f8ff));
    for (const [i, j] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) this.box(x + i, y + j, z + 3, 1, 1, 3, MAT.flat(0xbfe8f7));
    return this;
  }
  /** Standbild auf Sockel. */
  statue(x: number, y: number, z: number, c: RGB = COL.gold): this {
    this.box(x - 2, y - 2, z, 5, 5, 4, MAT.flat(0xe4ddcc)).box(x - 1, y - 1, z + 4, 3, 3, 1, MAT.flat(0xd0c8b4));
    return this.box(x - 1, y, z + 5, 3, 1, 5, MAT.flat(c)).box(x, y, z + 10, 1, 1, 2, MAT.flat(shade(c, 1.12))).box(x + 2, y, z + 8, 1, 1, 5, MAT.flat(shade(c, 0.8)));
  }
  coins(x: number, y: number, z: number, r: number): this {
    for (let k = 0; k < r; k++) this.cylinder(x, y, z + k, r - k - 0.3, 1, (a, b, c) => (hash3(a, b, c + 3) > 0.7 ? 0xfff0a0 : hash3(a, b, c) < 0.25 ? 0xc48d2c : COL.gold));
    this.sparkle.push([x, y, z + r]);
    return this;
  }
}

// ───────────────────────────── Modellhülle ─────────────────────────────

/**
 * Kontext mit optionaler Spielart: Reicht der Aufrufer `variant` durch, unterscheiden sich
 * nebeneinanderstehende Häuser gleicher Stufe in Farbe und Beiwerk. Ohne Angabe gilt 0.
 */
export type VariantContext = ModelContext & { variant?: number };
export type Draw = (s: Site, tier: Tier, variant: number) => void;

export function defineModel(tw: number, td: number, h: number, draw: Draw, anim?: { frames: number; fps: number }): BuildingModel {
  const cache = new Map<Tier, Site>();
  const make = (tier: Tier, frame: number, variant: number): Site => {
    const s = new Site(tw * TILE, td * TILE, h, frame);
    draw(s, tier, variant);
    return s;
  };
  // Austrittspunkte entstehen beim Bauen; behalten werden nur die Punkte, nicht das Modell.
  const anchors = (tier: Tier): Site => {
    let hit = cache.get(tier);
    if (!hit) {
      const full = make(tier, 0, 0);
      hit = new Site(1, 1, 1);
      hit.smoke.push(...full.smoke); hit.sparkle.push(...full.sparkle); hit.sparks.push(...full.sparks);
      cache.set(tier, hit);
    }
    return hit;
  };
  return {
    build: (ctx: VariantContext) => make(ctx.tier, ctx.frame, ctx.variant ?? 0),
    ...anim,
    smoke: (tier) => anchors(tier).smoke,
    sparkle: (tier) => anchors(tier).sparkle,
    sparks: (tier) => anchors(tier).sparks,
  };
}
export const pick = <T,>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;
export { mix, shade };
