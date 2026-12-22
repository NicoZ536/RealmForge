/** Bauteile für Produktions- und Handwerksbetriebe: Wände, Dächer, Requisiten, Tiere, Räder. */
import { COL, GLOW, MAT, TILE, Voxels, hash3, shade, type Axis, type Face, type Paint, type RGB } from '../voxel';
import type { Anchor, BuildingModel, Tier } from './types';

// ───────────────────────────── Modellrahmen ─────────────────────────────

/** Zeichenkontext eines Betriebs; Partikelpunkte werden beim Bauen mitgeschrieben. */
export interface Work {
  m: Voxels;
  t: Tier;
  /** Animationsbild und Phase 0..1. */
  f: number;
  phase: number;
  smoke: Anchor[];
  sparks: Anchor[];
  sparkle: Anchor[];
}
interface WorkSpec {
  size: [number, number];
  h: number;
  frames?: number;
  fps?: number;
  fx?: readonly ('smoke' | 'sparks' | 'sparkle')[];
  draw(w: Work): void;
}

/** Erzeugt ein Gebäudemodell; Anker stammen aus demselben Zeichenlauf und können nie abweichen. */
export function defineWork(spec: WorkSpec): BuildingModel {
  const frames = spec.frames ?? 1;
  const run = (t: Tier, frame: number): Work => {
    const f = ((frame % frames) + frames) % frames;
    const w: Work = { m: new Voxels(spec.size[0] * TILE, spec.size[1] * TILE, spec.h), t, f, phase: f / frames, smoke: [], sparks: [], sparkle: [] };
    spec.draw(w);
    return w;
  };
  const cache = new Map<Tier, Work>();
  const anchors = (t: Tier): Work => {
    let w = cache.get(t);
    if (!w) {
      const full = run(t, 0);
      w = { ...full, m: new Voxels(1, 1, 1) }; // Voxel nicht festhalten
      cache.set(t, w);
    }
    return w;
  };
  const model: BuildingModel = { build: ({ tier, frame }) => run(tier, frame).m };
  if (frames > 1) { model.frames = frames; model.fps = spec.fps ?? 6; }
  if (spec.fx?.includes('smoke')) model.smoke = (t) => anchors(t).smoke;
  if (spec.fx?.includes('sparks')) model.sparks = (t) => anchors(t).sparks;
  if (spec.fx?.includes('sparkle')) model.sparkle = (t) => anchors(t).sparkle;
  return model;
}

/** Farbe eines Materials an einer Stelle – zum Mischen mehrerer Materialien in einer Wand. */
export const sample = (p: Paint, x: number, y: number, z: number): RGB => (typeof p === 'function' ? p(x, y, z) : p);
export const pick = <T>(t: Tier, ...v: [T, T, T, T]): T => v[t];

// ───────────────────────────── Farben ─────────────────────────────

export const GL = { window: 0xffd070 | GLOW, windowLow: 0xffb04a | GLOW, ember: 0xff7a2a | GLOW, hot: 0xffd15c | GLOW, white: 0xfff1b8 | GLOW, red: 0xe8452a | GLOW } as const;
export const DARK = 0x2a2030;
const BARK = 0x9b6540;
const CUT = 0xe2b678;

// ───────────────────────────── Boden ─────────────────────────────

/** Unregelmäßig ausgefranster Hofboden in Höhe z = 0. */
export function yard(m: Voxels, x: number, y: number, w: number, d: number, paint: Paint, ragged = 1.6): void {
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const cx = Math.max(0, 3 - Math.min(i, w - 1 - i)), cy = Math.max(0, 3 - Math.min(j, d - 1 - j));
    const edge = Math.min(i, j, w - 1 - i, d - 1 - j);
    if (cx * cx + cy * cy > 11) continue;
    if (edge < ragged && hash3((x + i) >> 1, (y + j) >> 1, 4) > 0.62) continue;
    m.set(x + i, y + j, 0, paint);
  }
}
/** Weicher Haufen (Kohle, Erz, Sand, Lehm). */
export function heap(m: Voxels, cx: number, cy: number, z: number, r: number, h: number, paint: Paint): void {
  for (let k = 0; k < h; k++) {
    const rr = r * Math.sqrt(1 - k / h);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.hypot(i, j) <= rr + (hash3(cx + i, cy + j, k) - 0.5) * 1.1) m.set(cx + i, cy + j, z + k, paint);
    }
  }
}
export const ore = (base: RGB, vein: RGB, part = 0.25): Paint => (x, y, z) => (hash3(x, y, z) < part ? vein : shade(base, 0.8 + hash3(z, x, y) * 0.4));

// ───────────────────────────── Haus ─────────────────────────────

export interface Rect { x: number; y: number; w: number; d: number }

export interface HouseSpec extends Rect {
  z?: number;
  h: number;
  wall: Paint;
  roof: Paint;
  axis: Axis;
  steep?: number;
  gable?: Paint;
  base?: Paint;
  baseH?: number;
  over?: number;
  ridge?: Paint;
  trim?: Paint;
  /** Eckpfosten. */
  corner?: Paint;
}
/** Satteldach mit First und Ortgang; gibt die Firsthöhe zurück. */
export function roof(m: Voxels, r: Rect, z: number, axis: Axis, steep: number, paint: Paint, fill: Paint, ridge?: Paint, trim?: Paint): number {
  m.gable(r.x, r.y, z, r.w, r.d, axis, paint, fill, steep, 1);
  const span = axis === 'x' ? r.d : r.w, len = axis === 'x' ? r.w : r.d;
  const put = (s: number, l: number, k: number, p: Paint) => (axis === 'x' ? m.set(r.x + l, r.y + s, k, p) : m.set(r.x + s, r.y + l, k, p));
  let peak = 0;
  for (let s = 0; s < span; s++) {
    const dist = s < span / 2 ? s : span - 1 - s;
    const top = Math.floor(dist * steep) + 1;
    peak = Math.max(peak, top);
    if (trim) for (const l of [0, len - 1]) { put(s, l, z + top, trim); put(s, l, z + top - 1, trim); }
  }
  if (ridge) for (let s = 0; s < span; s++) {
    const dist = s < span / 2 ? s : span - 1 - s;
    if (dist >= Math.ceil(span / 2) - 1) for (let l = 0; l < len; l++) put(s, l, z + peak + (span % 2 ? 0 : 0), ridge);
  }
  return z + peak;
}
export function house(m: Voxels, s: HouseSpec): number {
  const z = s.z ?? 0, over = s.over ?? 1;
  m.box(s.x, s.y, z, s.w, s.d, s.h, s.wall);
  if (s.corner) for (const [x, y] of [[s.x, s.y], [s.x + s.w - 1, s.y], [s.x, s.y + s.d - 1], [s.x + s.w - 1, s.y + s.d - 1]] as const) m.box(x, y, z, 1, 1, s.h, s.corner);
  if (s.base) m.box(s.x, s.y, z, s.w, s.d, s.baseH ?? 2, s.base);
  return roof(m, { x: s.x - over, y: s.y - over, w: s.w + over * 2, d: s.d + over * 2 }, z + s.h - 1, s.axis, s.steep ?? 0.9, s.roof, s.gable ?? s.wall, s.ridge, s.trim);
}

const wallAt = (r: Rect, f: Face): number => (f === '+x' ? r.x + r.w - 1 : f === '-x' ? r.x : f === '+y' ? r.y + r.d - 1 : r.y);
const wallU = (r: Rect, f: Face): number => (f[1] === 'x' ? r.y : r.x);
const out = (f: Face): number => (f[0] === '+' ? 1 : -1);

/** Fenster bündig in der Wand, mit Rahmen und vorstehender Bank. */
export function win(m: Voxels, r: Rect, f: Face, off: number, z: number, w = 2, h = 3, o: { frame?: RGB; shutters?: RGB; box?: boolean; lit?: boolean; arch?: boolean } = {}): void {
  const at = wallAt(r, f), u = wallU(r, f) + off, frame = o.frame ?? COL.darkWood;
  m.panel(f, at, u - 1, z - 1, w + 2, h + 2, frame);
  const lit = o.lit !== false;
  m.panel(f, at, u, z, w, h, (_x, _y, k) => (lit ? (k === z ? GL.windowLow : GL.window) : k === z + h - 1 ? 0xb9e3ec : COL.glassDay));
  if (w >= 4) m.panel(f, at, u + Math.floor(w / 2), z, 1, h, frame);
  if (o.arch) { m.panel(f, at, u, z + h - 1, 1, 1, frame); m.panel(f, at, u + w - 1, z + h - 1, 1, 1, frame); }
  if (o.shutters !== undefined) { m.panel(f, at + out(f), u - 2, z, 1, h, o.shutters); m.panel(f, at + out(f), u + w + 1, z, 1, h, o.shutters); }
  if (o.box) m.panel(f, at + out(f), u - 1, z - 1, w + 2, 1, (x, y) => ((x + y) % 2 ? 0xe2574c : 0x5da343));
}
/** Tür mit Rahmen, Querband, Klinke und Trittstein. */
export function door(m: Voxels, r: Rect, f: Face, off: number, z = 0, w = 4, h = 7, c: RGB = COL.lightWood, frame: RGB = COL.darkWood): void {
  const at = wallAt(r, f), u = wallU(r, f) + off;
  m.panel(f, at, u - 1, z, w + 2, h + 1, frame);
  m.panel(f, at, u, z, w, h, (x, y, k) => shade(c, (k - z === 1 || k - z === h - 2 ? 0.7 : 1) * ((x + y) % 2 ? 0.94 : 1.06)));
  m.panel(f, at, u + w - 1, z + Math.floor(h / 2), 1, 1, COL.gold);
  m.panel(f, at + out(f), u - 1, z, w + 2, 1, COL.lightStone, 2);
}
/** Großes Scheunentor mit Kreuzstreben. */
export function barnDoor(m: Voxels, r: Rect, f: Face, off: number, w: number, h: number, c: RGB, trim: RGB): void {
  const at = wallAt(r, f), u = wallU(r, f) + off;
  m.panel(f, at, u, 0, w, h, (x, y, k) => {
    const i = (f[1] === 'x' ? y : x) - u;
    return i === 0 || i === w - 1 || k === h - 1 || k === Math.floor(h / 2) - 1 ? trim : i === w >> 1 ? shade(c, 0.6) : c;
  });
}
/** Offene dunkle Toröffnung. */
export function opening(m: Voxels, r: Rect, f: Face, off: number, z: number, w: number, h: number, fill: Paint = DARK, frame?: RGB): void {
  const at = wallAt(r, f), u = wallU(r, f) + off;
  if (frame !== undefined) m.panel(f, at, u - 1, z, w + 2, h + 1, frame);
  m.panel(f, at, u, z, w, h, fill);
}
/** Schornstein mit Krone; liefert den Rauchpunkt. */
export function chimney(m: Voxels, x: number, y: number, z: number, w: number, top: number, paint: Paint = MAT.bricks(), cap: RGB = COL.darkStone): Anchor {
  m.box(x, y, z, w, w, top - z, paint);
  if (w >= 4) m.box(x - 1, y - 1, top - 2, w + 2, w + 2, 1, cap);
  else m.box(x, y, top - 1, w, w, 1, shade(cap, 1.25));
  m.box(x, y, top, w, w, 1, cap);
  if (w >= 3) m.box(x + 1, y + 1, top, w - 2, w - 2, 1, DARK);
  return [x + w / 2, y + w / 2, top + 1];
}
/** Dachgaube auf der +y- bzw. +x-Schräge. */
export function dormer(m: Voxels, x: number, y: number, z: number, f: '+x' | '+y', w: number, wall: Paint, paint: Paint): void {
  const depth = 7, h = 5;
  const r: Rect = f === '+y' ? { x, y: y - depth + 1, w, d: depth } : { x: x - depth + 1, y, w: depth, d: w };
  m.box(r.x, r.y, z, r.w, r.d, h, wall);
  roof(m, { x: r.x - 1, y: r.y - 1, w: r.w + 2, d: r.d + 2 }, z + h - 1, f === '+y' ? 'y' : 'x', 1, paint, wall);
  win(m, r, f, Math.floor((w - 2) / 2), z + 1, 2, 3);
}
/** Pultdach auf Pfosten; Traufe zeigt zur Seite `f`. */
export function leanTo(m: Voxels, r: Rect, f: Face, low: number, high: number, paint: Paint, post: Paint = MAT.flat(COL.darkWood)): void {
  const len = f[1] === 'x' ? r.w : r.d;
  for (let j = 0; j < r.d; j++) for (let i = 0; i < r.w; i++) {
    const a = f === '+x' ? i : f === '-x' ? r.w - 1 - i : f === '+y' ? j : r.d - 1 - j;
    const z = Math.round(high - ((high - low) * a) / Math.max(1, len - 1));
    m.set(r.x + i, r.y + j, z, paint);
    m.set(r.x + i, r.y + j, z - 1, paint);
  }
  const a = f === '+x' ? [[r.x + r.w - 2, r.y + 1], [r.x + r.w - 2, r.y + r.d - 2]] : f === '-x' ? [[r.x + 1, r.y + 1], [r.x + 1, r.y + r.d - 2]] : f === '+y' ? [[r.x + 1, r.y + r.d - 2], [r.x + r.w - 2, r.y + r.d - 2]] : [[r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1]];
  for (const [x, y] of a as [number, number][]) m.box(x, y, 0, 1, 1, low, post);
}
/** Gestreifte Markise vor einer Wand. */
export function awning(m: Voxels, r: Rect, f: Face, off: number, z: number, w: number, depth: number, a: RGB, b: RGB): void {
  const at = wallAt(r, f), u = wallU(r, f) + off;
  for (let t = 1; t <= depth; t++) m.panel(f, at + out(f) * t, u, z - Math.floor(t / 2), w, 1, (x, y) => (Math.floor(((f[1] === 'x' ? y : x) - u) / 2) % 2 ? b : a));
  m.panel(f, at + out(f) * depth, u, z - Math.floor(depth / 2) - 1, w, 1, (x, y) => (Math.floor(((f[1] === 'x' ? y : x) - u) / 2) % 2 ? b : a));
}

// ───────────────────────────── Requisiten ─────────────────────────────

/** Rundholz mit 3×3 Querschnitt, helle Schnittflächen. */
export function log(m: Voxels, x: number, y: number, z: number, len: number, axis: Axis, c: RGB = BARK): void {
  for (let l = 0; l < len; l++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const end = l === 0 || l === len - 1, mid = a === 1 && b === 1;
    const col = end ? (mid ? 0xb67f45 : CUT) : shade(c, (a === 1 ? 1.2 : 0.82) * (0.92 + hash3(l >> 1, a + x, b + z) * 0.18));
    if (axis === 'x') m.set(x + l, y + a, z + b, col); else m.set(x + a, y + l, z + b, col);
  }
}
/** Pyramidenförmiger Holzstoß; `n` Stämme in der untersten Lage. */
export function logPile(m: Voxels, x: number, y: number, z: number, len: number, axis: Axis, n: number, rows = n, c?: RGB): void {
  for (let r = 0; r < rows && n - r > 0; r++) for (let i = 0; i < n - r; i++) {
    const o = i * 3 + Math.floor(r * 1.5);
    if (axis === 'x') log(m, x + (r % 2), y + o, z + r * 3, len, 'x', c); else log(m, x + o, y + (r % 2), z + r * 3, len, 'y', c);
  }
}
/** Bretterstapel mit Lagerhölzern. */
export function planks(m: Voxels, x: number, y: number, z: number, w: number, d: number, h: number, c: RGB = 0xd9a766): void {
  const long: Axis = w > d ? 'x' : 'y';
  m.box(x, y, z, w, d, h, (i, j, k) => {
    const across = long === 'x' ? j - y : i - x, along = long === 'x' ? i - x : j - y;
    if ((k - z) % 3 === 2) return along % 4 === 1 ? COL.darkWood : 0x7c5330;
    return shade(c, (across % 2 ? 0.93 : 1.07) * (0.94 + hash3(across, k, 2) * 0.12));
  });
}
export function barrel(m: Voxels, x: number, y: number, z: number, c: RGB = 0xa66f3d, fill: Paint = 0x7a4f2c): void {
  m.box(x, y, z, 4, 4, 5, (i, j, k) => (k - z === 1 || k - z === 3 ? 0x5b5f6b : shade(c, (i + j) % 2 ? 0.9 : 1.08)));
  for (const [a, b] of [[0, 0], [3, 0], [0, 3], [3, 3]] as const) m.carve(x + a, y + b, z, 1, 1, 5);
  m.box(x + 1, y + 1, z + 4, 2, 2, 1, fill);
}
export function crate(m: Voxels, x: number, y: number, z: number, s = 5, h = s, c: RGB = 0xb98149, fill?: Paint): void {
  m.box(x, y, z, s, s, h, (i, j, k) => {
    const a = i - x === 0 || i - x === s - 1, b = j - y === 0 || j - y === s - 1, e = k - z === 0 || k - z === h - 1;
    return shade(c, Number(a) + Number(b) + Number(e) >= 2 ? 0.72 : 1.05);
  });
  if (fill !== undefined) {
    m.box(x + 1, y + 1, z + h - 1, s - 2, s - 2, 1, fill);
    for (let j = 1; j < s - 1; j++) for (let i = 1; i < s - 1; i++) if (hash3(x + i, y + j, 3) > 0.45) m.set(x + i, y + j, z + h, fill);
  }
}
export function sack(m: Voxels, x: number, y: number, z: number, c: RGB = 0xe3d2a8, top?: RGB): void {
  m.box(x, y, z, 4, 4, 3, (_i, _j, k) => shade(c, k === z ? 0.82 : 1));
  m.box(x + 1, y + 1, z + 3, 2, 2, 1, 0x9a5a34);
  m.box(x + 1, y + 1, z + 4, 2, 2, 1, top ?? shade(c, 1.05));
}
export function bucket(m: Voxels, x: number, y: number, z: number, fill: Paint = COL.water): void {
  m.box(x, y, z, 3, 3, 3, (_i, _j, k) => (k - z === 1 ? 0x5b5f6b : 0xa66f3d));
  m.set(x + 1, y + 1, z + 2, fill);
}
export function fence(m: Voxels, x0: number, y0: number, x1: number, y1: number, z = 0, h = 4, c: RGB = 0xb98a58, step = 5): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  for (let i = 0; i <= n; i++) {
    const x = x0 + dx * i, y = y0 + dy * i;
    if (i % step === 0 || i === n) m.box(x, y, z, 1, 1, h + 1, shade(c, 0.85));
    m.set(x, y, z + h - 1, c);
    if (h > 5) m.set(x, y, z + 1, shade(c, 0.92));
  }
}
export function stump(m: Voxels, x: number, y: number, z: number, axe = true): void {
  m.cylinder(x, y, z, 2, 3, BARK);
  m.cylinder(x, y, z + 3, 2, 1, (i, j) => (i === x && j === y ? 0xb67f45 : CUT));
  if (!axe) return;
  // Axt steckt schräg im Klotz: Stiel ragt nach rechts oben, Schneide unten
  m.line(x, y, z + 6, x + 4, y - 3, z + 9, 0xf0c684);
  m.box(x - 1, y, z + 4, 2, 1, 4, 0xe3eaf0); m.box(x - 2, y, z + 4, 1, 1, 2, 0xffffff); m.set(x + 1, y, z + 6, 0xc94f43);
}
/** Sägebock mit aufgelegtem Stamm und Säge. */
export function sawbuck(m: Voxels, x: number, y: number, z: number, len = 10, pull = 0): void {
  for (const o of [2, len - 3]) {
    m.line(x + o, y - 1, z, x + o, y + 3, z + 5, 0xc99255);
    m.line(x + o, y + 3, z, x + o, y - 1, z + 5, 0xb07c43);
  }
  log(m, x, y, z + 3, len, 'x');
  const s = x + (len >> 1);
  m.box(s, y - 3 + pull, z + 5, 1, 8, 2, 0xe3eaf0);
  m.box(s, y - 4 + pull, z + 5, 1, 1, 3, 0xc94f43);
  m.box(s, y + 5 + pull, z + 5, 1, 1, 3, 0xc94f43);
}
export function lamp(m: Voxels, x: number, y: number, z: number, h = 9, post: RGB = 0x4a3a3a): void {
  m.box(x, y, z, 1, 1, h, post);
  m.box(x, y, z + h, 1, 1, 2, GL.hot);
  m.set(x, y, z + h + 2, post);
}
export function hangLamp(m: Voxels, x: number, y: number, z: number): void {
  m.set(x, y, z + 2, 0x3a3440); m.box(x, y, z, 1, 1, 2, GL.hot);
}
/** Banner an Mast; `sway` bewegt das Tuch. */
export function flag(m: Voxels, x: number, y: number, z: number, h: number, c: RGB, sway = 0, c2: RGB = COL.gold): void {
  m.box(x, y, z, 1, 1, h, 0x6b4a34);
  m.set(x, y, z + h, COL.gold);
  const dir = x + 8 >= m.w ? -1 : 1; // Tuch weht nie über die Grundfläche hinaus
  for (let i = 1; i <= 7; i++) {
    const dy = Math.round(Math.sin(i * 0.9 - sway * Math.PI * 2) * 0.8);
    const cut = i > 5 ? 1 : 0;
    m.box(x + i * dir, y + dy, z + h - 5 + cut, 1, 1, 5 - cut * 2, (_a, _b, k) => (k === z + h - 3 ? c2 : c));
  }
}
/** Hängendes Wappenbanner auf einer Wand. */
export function banner(m: Voxels, r: Rect, f: Face, off: number, z: number, h: number, c: RGB, c2: RGB = COL.gold): void {
  const at = wallAt(r, f) + out(f), u = wallU(r, f) + off;
  m.panel(f, at, u - 1, z + h, 5, 1, 0x6b4a34);
  m.panel(f, at, u, z, 3, h, c);
  m.panel(f, at, u + 1, z - 1, 1, 1, c);
  m.panel(f, at, u + 1, z + Math.floor(h / 2) - 1, 1, 3, c2);
}
/** Bild aus Zeichen; '.' = leer. Reihen von oben nach unten, auf Wand oder frei stehend. */
export function pixels(m: Voxels, f: Face, at: number, u: number, z: number, rows: readonly string[], map: Record<string, RGB>, depth = 1): void {
  const flip = f === '+x' || f === '-y'; // Leserichtung von links nach rechts im Bild
  rows.forEach((row, r) => [...row].forEach((ch, i) => {
    const c = map[ch];
    if (c !== undefined) m.panel(f, at, u + (flip ? row.length - 1 - i : i), z + rows.length - 1 - r, 1, 1, c, depth);
  }));
}
export function flowers(m: Voxels, x: number, y: number, z: number, w: number, d: number, cols: readonly RGB[], density = 0.55): void {
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    m.set(x + i, y + j, z, MAT.leaves(0x4c8f3c));
    const n = hash3(x + i, y + j, 8);
    if (n < density) m.set(x + i, y + j, z + 1, cols[Math.floor((n / density) * cols.length)]!);
  }
}
export function bush(m: Voxels, x: number, y: number, z: number, r: number, c: RGB = COL.leaf): void {
  m.ellipsoid(x, y, z + r * 0.6, r, r, r * 0.9, MAT.leaves(c));
}
export function pine(m: Voxels, x: number, y: number, z: number, h: number, r: number, c: RGB = 0x3f7a45): void {
  m.box(x, y, z, 1, 1, h - 2, 0x6b4226);
  m.box(x - 1, y, z, 3, 1, 3, 0x6b4226); m.box(x, y - 1, z, 1, 3, 3, 0x6b4226);
  const layers = Math.max(3, Math.round(h / 7)), step = (h - 4) / layers;
  for (let l = 0; l < layers; l++) {
    const rr = r * (1 - (l / layers) * 0.62);
    m.cone(x, y, z + 3 + Math.round(l * step), rr, Math.ceil(step * 1.5), MAT.leaves(shade(c, 0.9 + l * 0.08)));
  }
  m.set(x, y, z + h, shade(c, 1.3));
}
/** Stehendes Rad in der x-z-Ebene (axis 'y') oder y-z-Ebene (axis 'x'). */
export function wheel(m: Voxels, cx: number, cy: number, cz: number, r: number, axis: Axis, angle: number, spokes: number, rim: Paint, spoke: Paint, thick = 1): void {
  const R = Math.ceil(r);
  const put = (a: number, b: number, t: number, p: Paint) => (axis === 'y' ? m.set(cx + a, cy + t, cz + b, p) : m.set(cx + t, cy + a, cz + b, p));
  for (let t = 0; t < thick; t++) {
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const q = Math.hypot(a, b);
      if (q <= r + 0.3 && q > r - 1) put(a, b, t, rim);
    }
    for (let s = 0; s < spokes; s++) {
      const w = angle + (s * Math.PI * 2) / spokes;
      for (let q = 0; q < r - 0.5; q += 0.5) put(Math.round(Math.cos(w) * q), Math.round(Math.sin(w) * q), t, spoke);
    }
    put(0, 0, t, COL.iron);
  }
}
/** Kleiner Karren entlang x, optional beladen. */
export function cart(m: Voxels, x: number, y: number, z: number, body: RGB, load?: Paint, iron = false): void {
  m.box(x, y + 1, z + 2, 8, 4, 1, shade(body, 0.8));
  m.box(x, y + 1, z + 3, 8, 4, 3, body);
  m.box(x + 1, y + 2, z + 4, 6, 2, 2, load ?? DARK);
  if (load !== undefined) m.box(x + 2, y + 2, z + 6, 4, 2, 1, load);
  if (iron) { m.box(x, y + 1, z + 5, 8, 4, 1, 0x4f5866); m.box(x + 1, y + 2, z + 5, 6, 2, 1, load ?? DARK); }
  for (const wx of [x + 1, x + 5]) for (const wy of [y, y + 5]) {
    m.box(wx, wy, z, 2, 1, 3, 0x4a3a33); m.set(wx, wy, z + 1, COL.iron);
  }
}
/** Zuber/Bottich mit Flüssigkeit. */
export function vat(m: Voxels, cx: number, cy: number, z: number, r: number, h: number, wall: Paint, liquid: Paint): void {
  m.cylinder(cx, cy, z, r, h, wall);
  m.cylinder(cx, cy, z + h - 1, r - 1, 1, liquid);
}
/** Ziegel-, Block- oder Barrenstapel mit sichtbaren Fugen. */
export function blocks(m: Voxels, x: number, y: number, z: number, w: number, d: number, h: number, c: RGB, bw = 4, bh = 3): void {
  m.box(x, y, z, w, d, h, (i, j, k) => {
    const row = Math.floor((k - z) / bh), u = i - x + (j - y) + (row % 2) * (bw >> 1);
    const joint = u % bw === bw - 1 || (k - z) % bh === bh - 1;
    return shade(c, joint && k !== z + h - 1 ? 0.7 : 0.94 + hash3(Math.floor(u / bw), row, 6) * 0.16);
  });
}
export function ladder(m: Voxels, x: number, y: number, z0: number, z1: number, axis: Axis): void {
  for (let k = z0; k < z1; k++) for (let i = 0; i < 3; i++) {
    if (i === 1 && (k - z0) % 2) continue;
    if (axis === 'x') m.set(x + i, y, k, i === 1 ? 0xd3a063 : 0xa8743f); else m.set(x, y + i, k, i === 1 ? 0xd3a063 : 0xa8743f);
  }
}
const HIDE = ['x..xx..x', 'xxxxxxxx', '.xxxxxx.', '..xxxx..', '..xxxx..', '.xxxxxx.', 'xxxxxxxx', 'x......x'] as const;
/** Tierhaut im Spannrahmen, 10 Voxel breit; `axis` = Verlauf des Rahmens. */
export function hideFrame(m: Voxels, x: number, y: number, z: number, axis: Axis, c: RGB): void {
  const put = (u: number, k: number, p: RGB) => (axis === 'x' ? m.set(x + u, y, z + k, p) : m.set(x, y + u, z + k, p));
  for (let k = 0; k <= 11; k++) for (const u of [0, 9]) put(u, k, 0x6b4630);
  for (let u = 0; u <= 9; u++) { put(u, 11, 0x8a5e3c); put(u, 1, 0x6b4630); }
  HIDE.forEach((row, r) => [...row].forEach((ch, i) => {
    if (ch === 'x') put(i + 1, 10 - r, shade(c, i === 3 || i === 4 ? 0.88 : 1.06));
  }));
}

// ───────────────────────────── Tiere ─────────────────────────────

/** Rind, Blick nach +x (`dir` 1) oder −x. */
export function cow(m: Voxels, x: number, y: number, z: number, dir: 1 | -1, coat: RGB, spot: RGB, graze: boolean): void {
  const X = (i: number) => (dir === 1 ? x + i : x + 9 - i);
  for (const i of [0, 5]) for (const j of [0, 3]) m.box(X(i), y + j, z, 1, 1, 2, shade(coat, 0.72));
  for (let i = 0; i <= 6; i++) for (let j = 0; j < 4; j++) for (let k = 2; k < 6; k++) {
    m.set(X(i), y + j, z + k, hash3((i + x) >> 1, (j + y) >> 1, (k >> 1) + 9) > 0.56 ? spot : coat);
  }
  m.set(X(2), y + 1, z + 1, 0xe7a7a0);
  m.box(X(-1), y + 1, z + 2, 1, 1, 4, shade(coat, 0.7));
  const hz = graze ? z + 1 : z + 4;
  for (let j = 1; j < 3; j++) {
    for (let k = 0; k < 3; k++) for (const i of [7, 8]) m.set(X(i), y + j, hz + k, k === 2 ? spot : coat);
    m.set(X(9), y + j, hz, 0xeab0a2); m.set(X(9), y + j, hz + 1, 0xeab0a2);
  }
  m.set(X(7), y, hz + 3, 0xf3ead2); m.set(X(7), y + 3, hz + 3, 0xf3ead2);
  m.set(X(8), y + 3, hz + 1, DARK);
}
export function sheep(m: Voxels, x: number, y: number, z: number, dir: 1 | -1, graze: boolean, wool: RGB = 0xf6f0e0): void {
  const X = (i: number) => (dir === 1 ? x + i : x + 6 - i);
  for (const i of [1, 3]) for (const j of [0, 2]) m.set(X(i), y + j, z, 0x4a3d3d);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) for (let k = 1; k < 5; k++) {
    if (k === 4 && (i === 0 || i === 4)) continue;
    m.set(X(i), y + j, z + k, shade(wool, 0.92 + hash3(x + i, y + j, k) * 0.12));
  }
  const hz = graze ? z + 1 : z + 3;
  m.box(X(5), y + 1, hz, 1, 1, 2, 0x4a3d3d); m.set(X(6), y + 1, hz, 0x4a3d3d);
  m.set(X(5), y + 1, hz + 2, wool);
}
export function hen(m: Voxels, x: number, y: number, z: number, peck: boolean): void {
  m.box(x, y, z, 2, 1, 2, 0xf6efe0); m.set(x + 2, y, z + (peck ? 0 : 2), 0xf6efe0);
  m.set(x + 2, y, z + (peck ? 1 : 3), COL.red);
}
/** Heuballen/Heuhaufen. */
export function hay(m: Voxels, x: number, y: number, z: number, w: number, d: number, h: number): void {
  m.box(x, y, z, w, d, h, (i, j, k) => shade(0xe4bb52, (i - x === 2 || i - x === w - 3 ? 0.72 : 0.92) + hash3(i, j, k) * 0.2));
}
