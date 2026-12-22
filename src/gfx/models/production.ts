/** Modelle der Rohstoffbetriebe. */
import { COL, GLOW, MAT, hash3, shade, type Paint, type RGB, type Voxels } from '../voxel';
import {
  DARK, GL, banner, barnDoor, barrel, blocks, bucket, bush, cart, chimney, cow, crate, defineWork, door, dormer, fence, flag, flowers, hangLamp,
  hay, heap, hen, hideFrame, house, ladder, lamp, leanTo, logPile, opening, ore, pick, pine, pixels, planks, roof, sample, sawbuck, sheep, stump, wheel, win, yard, type Work,
} from './parts-work';
import type { ModelRegistry } from './types';

const DIRT = MAT.soil(0xa9825a);
const SAWDUST: Paint = (x, y, z) => (hash3(x, y, z) > 0.9 ? 0xd2ae78 : shade(0xa17c55, 0.92 + hash3(y, x, 2) * 0.14));

// ───────────────────────────── Felsformen ─────────────────────────────

const rock = (c: RGB): Paint => (x, y, z) => {
  const chunk = hash3(x >> 2, y >> 2, z >> 2), seam = (z + Math.floor(hash3(x >> 3, y >> 3, 5) * 3)) % 5 === 0;
  return shade(c, (seam ? 0.84 : 1) * (0.9 + chunk * 0.2) * (0.97 + hash3(x, y, z) * 0.06));
};
/** Höhenfeld füllen; oberste Lage bekommt `top`, falls die Fläche flach genug ist. */
function field(m: Voxels, x0: number, y0: number, w: number, d: number, hf: (x: number, y: number) => number, body: Paint, top: Paint): void {
  for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) {
    const h = Math.round(hf(x, y));
    if (h <= 0) continue;
    m.box(x, y, 0, 1, 1, h, body);
    m.set(x, y, h - 1, top);
  }
}
const mossTop = (stone: RGB, moss: number): Paint => (x, y, z) => (hash3(x >> 1, y >> 1, 3) < moss ? sample(MAT.leaves(0x739a4a), x, y, z) : shade(stone, 1.04 + hash3(x, y, z) * 0.1));

/** Kantiger Felsblock mit steilen Flanken und schräger Kuppe. */
interface Crag { x: number; y: number; rx: number; ry: number; h: number; tx?: number; ty?: number }
function crags(m: Voxels, list: readonly Crag[], x0: number, y0: number, w: number, d: number, stone: RGB, vein: RGB, grassFrom: number): void {
  for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) {
    let h = 0, id = 0, slope = 0;
    list.forEach((c, i) => {
      const dx = (x - c.x) / c.rx, dy = (y - c.y) / c.ry;
      const q = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.72) + (hash3(x >> 1, y >> 1, i) - 0.5) * 0.08;
      if (q > 1) return;
      const v = c.h * (q < 0.55 ? 1 : q < 0.8 ? 1 - (q - 0.55) * 1.1 : 0.72 - (q - 0.8) * 1.6) + (c.tx ?? 0) * dx + (c.ty ?? 0) * dy;
      if (v > h) { h = v; id = i; slope = q; }
    });
    const H = Math.round(h);
    if (H <= 0) continue;
    m.box(x, y, 0, 1, 1, H, (a, b, z) => {
      if (z > 2 && hash3(a >> 1, b >> 1, z + 40) > 0.978) return vein;
      const chunk = hash3((a + (z >> 2)) >> 2, (b + id) >> 2, z >> 2), crack = (z + id * 3) % 6 === 0;
      return shade(stone, (crack ? 0.84 : 1) * (0.92 + chunk * 0.16) * (0.98 + hash3(a, b, z) * 0.04));
    });
    if (H >= grassFrom && slope < 0.62) m.set(x, y, H - 1, MAT.leaves(0x6f9a48));
    else m.set(x, y, H - 1, shade(stone, 1.12 + hash3(x, y, H) * 0.08));
  }
}

// ───────────────────────────── Holzfäller ─────────────────────────────

function lumberjack({ m, t, f, smoke }: Work): void {
  yard(m, 1, 2, 30, 29, SAWDUST);
  const green = COL.greenRoof;
  // Baumbestand hinter der Hütte
  pine(m, 5, 5, 0, pick(t, 24, 27, 30, 38), 4, 0x3f7a45);
  if (t >= 2) pine(m, 28, 3, 0, 19, 2, 0x4c8a4a);
  const w = pick(t, 14, 16, 17, 18), d = pick(t, 9, 10, 11, 11), h = pick(t, 8, 9, 11, 17);
  const r = { x: 9, y: 3, w, d };
  const wall: Paint = t === 3 ? (x, y, z) => (z < 9 ? sample(MAT.logs(0xa56d3e), x, y, z) : sample(MAT.planks(0xc9935a), x, y, z)) : MAT.logs(0xa56d3e);
  const trim = t === 0 ? undefined : 0xe0b06c, roofP = t === 0 ? MAT.thatch(0xc9a052) : MAT.shingles(green), ridge = t === 0 ? 0xa87f3a : 0x365c42;
  const top = house(m, { ...r, h, axis: 'x', wall, roof: roofP, steep: t === 0 ? 0.8 : 0.95, gable: MAT.planks(0xb07a44), base: t >= 2 ? MAT.stone() : undefined, baseH: 3, corner: COL.darkWood, ridge, trim });
  win(m, r, '-y', 4, 4, 2, 3); win(m, r, '-x', 3, 4, 2, 3); door(m, r, '-y', 9, 0, 4, 6, 0xb5773f);
  win(m, r, '+x', 3, t >= 2 ? 4 : 3, 3, 3);
  if (t >= 1) smoke.push(chimney(m, r.x + w - 5, r.y + 2, h, 3, top + 4, MAT.stone(0xb0aaa0)));
  if (t < 3) {
    door(m, r, '+y', w - 7, 0, 4, 7, 0xb5773f);
    if (t >= 1) win(m, r, '+y', 3, t >= 2 ? 5 : 3, 2, 3);
  } else {
    m.box(r.x - 1, r.y - 1, 9, w + 2, d + 2, 1, COL.darkWood);
    win(m, r, '+x', 4, 12, 2, 3); win(m, r, '+y', 2, 12, 2, 3, { box: true });
    // Vorbau mit Quergiebel
    const p = { x: r.x + 8, y: r.y + 4, w: 9, d: 11 };
    const pt = house(m, { ...p, h: 13, axis: 'y', wall, roof: roofP, steep: 1.2, gable: MAT.planks(0xb07a44), base: MAT.stone(), baseH: 3, corner: COL.darkWood, ridge, trim });
    door(m, p, '+y', 3, 0, 3, 7, 0x4c7a55); win(m, p, '+y', 3, 11, 3, 3, { box: true }); win(m, p, '+x', 4, 4, 2, 3);
    m.set(p.x + 4, p.y + 11, pt - 1, COL.gold);
  }
  if (t === 2) banner(m, r, '+y', 0, 4, 6, 0x4c7a55);
  // Holzstoß, Hackklotz, Sägebock
  logPile(m, 2, 15, 1, pick(t, 11, 12, 14, 14), 'y', pick(t, 2, 3, 3, 3), pick(t, 2, 2, 3, 3));
  if (t >= 2) logPile(m, 11, 17, 1, 5, 'y', 1, 1);
  stump(m, 26, 24, 1);
  sawbuck(m, 12, 24, 1, pick(t, 9, 10, 10, 10), Math.round(Math.sin((f / 6) * Math.PI * 2) * 1.4));
  for (const [x, y] of [[21, 28], [27, 28]] as const) m.box(x, y, 1, 2, 1, 1, 0xe2b678);
}

// ───────────────────────────── Steinbruch ─────────────────────────────

function quarry({ m, t, phase }: Work): void {
  const base = 0xa9a69c, H = pick(t, 13, 16, 20, 23);
  field(m, 1, 1, 30, 30, (x, y) => {
    const n = hash3(x >> 2, y >> 2, 1);
    const edge = Math.min(x - 1, y - 1, 30 - x, 30 - y);
    if (edge === 0 && hash3(x >> 1, y >> 1, 9) > 0.5) return 0;
    const q = Math.min(x, y) + (n - 0.5) * 2.4;
    const worn = edge < 4 ? Math.floor((4 - edge) * 1.7 * hash3(x >> 2, y >> 2, 7)) : 0; // Außenflanken zerklüftet
    if (q < 5 && x + y < 34) return H + Math.floor(n * 4) - (x + y > 26 ? 5 : 0) - worn;
    if (q < 9 && x + y < 38) return Math.round(H * 0.64);
    if (q < 13 && x + y < 42) return Math.round(H * 0.32);
    return 1;
  }, rock(base), (x, y, z) => (z === 0 ? shade(0xc3b594, 0.92 + hash3(x, y, 1) * 0.16) : z >= H - 1 ? sample(mossTop(base, 0.62), x, y, z) : shade(0xc4c1b4, 0.95 + hash3(x, y, z) * 0.1)));
  if (t >= 1) pine(m, 5, 4, H, 10, 3);
  bush(m, 4, 14, H, 1.6);
  ladder(m, 13, 13, 1, Math.round(H * 0.32) + 4, 'x');
  // Kran
  const bob = Math.round((1 - Math.cos(phase * Math.PI * 2)) * 2.5);
  const mast = pick(t, 15, 19, 25, 29), wood = t === 3 ? 0x7d5a3a : 0xa8743f;
  const cx = 20, cy = 16;
  if (t < 2) {
    for (const [a, b] of [[-4, 0], [4, 0], [0, 4]] as const) m.line(cx + a, cy + b, 1, cx, cy, mast, wood);
    m.line(cx + 3, cy - 3, mast - 2, cx - 5, cy + 6, mast + 3, shade(wood, 1.15));
  } else {
    m.box(cx - 2, cy - 2, 1, 5, 5, 2, MAT.stone());
    m.box(cx, cy, 1, 2, 2, mast, wood);
    m.line(cx, cy, mast - 9, cx - 6, cy + 7, mast, shade(wood, 0.9));
    for (const o of [0, 1]) m.line(cx + 5, cy - 5, mast - 3 + o, cx - 8, cy + 9, mast + 2 + o, shade(wood, 1.2));
    m.box(cx + 5, cy - 6, mast - 6, 3, 3, 5, COL.darkStone);
    wheel(m, cx + 4, cy, 7, 6, 'x', phase * Math.PI * 0.5, 4, 0xd9a766, 0x8a5a32, 2);
    if (t === 3) { m.box(cx, cy, mast + 1, 2, 2, 2, COL.gold); flag(m, cx, cy, mast + 2, 9, COL.red, phase); }
  }
  const hx = cx - (t < 2 ? 5 : 8), hy = cy + (t < 2 ? 6 : 9), hz = pick(t, 6, 8, 11, 12) + bob;
  m.line(hx, hy, mast + 1, hx, hy, hz + 5, 0xe3d2a8);
  m.box(hx - 2, hy - 2, hz, 5, 5, 4, t === 3 ? 0xf0ebe0 : 0xd2cfc3);
  m.box(hx, hy - 2, hz, 1, 5, 5, 0x9b7a4a);
  // Quader und Werkzeug
  blocks(m, 21, 24, 1, 8, 5, pick(t, 3, 3, 6, 6), 0xd6d3c6, 4, 3);
  if (t >= 1) blocks(m, 22, 25, pick(t, 1, 4, 7, 7), 5, 4, 3, 0xe2dfd2, 4, 3);
  if (t === 3) { blocks(m, 25, 5, 1, 5, 7, 6, 0xf3efe6, 5, 3); m.cylinder(28, 15, 1, 1.5, 9, 0xf3efe6); m.box(26, 13, 10, 5, 5, 1, 0xfbf8f0); }
  if (t >= 1) cart(m, 12, 21, 1, 0xa8743f, 0xd6d3c6);
  // Spitzhacke
  m.line(17, 28, 1, 17, 28, 6, 0xd9a766); m.line(15, 28, 6, 19, 28, 6, 0x8b96a3); m.set(14, 28, 5, 0x8b96a3); m.set(20, 28, 5, 0x8b96a3);
  if (t >= 2) lamp(m, 12, 30, 1, 9);
}

// ───────────────────────────── Lehmgrube ─────────────────────────────

function claypit({ m, t, phase, smoke }: Work): void {
  const clay = 0xdd7f45, R = pick(t, 9, 9.5, 10, 10), cx = 19, cy = 20;
  yard(m, 1, 1, 30, 30, MAT.soil(0x9d8160), 1.8);
  // Aufgeworfener Erdrand um die nasse Grube; vorn abgetragen, damit man hineinsieht
  for (let y = 1; y < 31; y++) for (let x = 1; x < 31; x++) {
    const q = Math.hypot(x - cx, y - cy) + (hash3(x >> 1, y >> 1, 2) - 0.5) * 1.2;
    if (q < R - 5.5 - hash3(x >> 1, y >> 1, 1)) m.set(x, y, 0, MAT.water(0x62b0c0));
    else if (q < R - 2) m.box(x, y, 0, 1, 1, q > R - 3.4 && x + y < 42 ? 3 : 1, shade(clay, (hash3(x >> 1, y, 5) > 0.7 ? 0.88 : 1) * (0.97 + hash3(x, y, 1) * 0.08)));
    else if (q < R + 1.6) {
      const h = x + y > 45 ? 2 : x + y > 38 ? 4 : 6;
      m.box(x, y, 0, 1, 1, h, (a, c, z) => shade(z >= h - 2 ? 0x7d5a3e : z % 3 === 2 ? 0xb9602f : clay, 0.95 + hash3(a, c, z) * 0.1));
      m.set(x, y, h - 1, hash3(x >> 1, y >> 1, 6) > 0.86 ? 0x7f9a4c : shade(0x8f6a49, 0.92 + hash3(x, y, 3) * 0.2));
    }
  }
  // Leiter und Spaten in der Grube
  ladder(m, cx - 1, cy - R + 3, 1, 9, 'x');
  m.box(cx + 4, cy + 1, 1, 1, 1, 6, 0xd9a766); m.box(cx + 3, cy + 1, 7, 3, 1, 1, 0xb07c43); m.box(cx + 4, cy + 1, 1, 1, 2, 2, 0x8b96a3);
  // Trockenschuppen mit Lehmziegeln
  const w = pick(t, 13, 14, 15, 17), h = pick(t, 8, 9, 11, 13), r = { x: 2, y: 2, w, d: 7 };
  m.box(r.x, r.y, 0, r.w, 1, h, MAT.planks()); m.box(r.x, r.y, 0, 1, r.d, h, MAT.planks());
  for (const x of [r.x + r.w - 1, r.x + Math.floor(r.w / 2), r.x]) m.box(x, r.y + r.d - 1, 0, 1, 1, h, COL.darkWood);
  m.box(r.x + r.w - 1, r.y, 0, 1, 1, h, COL.darkWood);
  blocks(m, r.x + 2, r.y + 2, 1, r.w - 3, 4, h - 4, 0xe08a50, 4, 2);
  roof(m, { x: 1, y: 1, w: w + 2, d: 9 }, h, 'x', 0.9, t === 0 ? MAT.thatch() : MAT.shingles(pick(t, 0, 0x7f8f6a, 0x5f8a86, 0x4f8a88)), MAT.planks(), t === 0 ? 0xa87f3a : pick(t, 0, 0x5f6e4e, 0x446a68, 0x3a6a6a), t === 0 ? undefined : 0xe0b06c);
  // Eimerwinde am Grubenrand
  if (t >= 1) {
    const bob = Math.round((1 - Math.cos(phase * Math.PI * 2)) * 2);
    const x = 7, y = 19, top = pick(t, 0, 16, 19, 22);
    for (const o of [-3, 3]) m.line(x, y + o, 0, x, y, top, 0xb07c43);
    for (const o of [0, 1]) m.line(x - 3, y, top - 3 + o, x + 9, y, top + 2 + o, 0xd3a063);
    m.box(x - 4, y - 1, top - 5, 3, 3, 3, COL.darkStone);
    m.line(x + 9, y, top + 2, x + 9, y, 8 + bob, 0xe3d2a8);
    bucket(m, x + 8, y - 1, 5 + bob, clay);
  }
  // Fertige Lehmklumpen und Karren
  if (t === 0) heap(m, 5, 19, 1, 3, 5, MAT.soil(clay)); else blocks(m, 2, 24, 1, 6, 5, pick(t, 0, 4, 6, 8), clay, 3, 2);
  if (t === 0) { bucket(m, 5, 25, 1, clay); bucket(m, 9, 28, 1, clay); }
  if (t === 1) barrel(m, 26, 9, 1, 0xa66f3d, 0x62b0c0);
  if (t >= 2) {
    // Kuppelofen
    const kx = 25, ky = 6, kh = t === 3 ? 12 : 10;
    m.ellipsoid(kx, ky, 0, 5, 5, kh, MAT.bricks(0xc06a4a));
    m.box(kx - 2, ky + 4, 0, 5, 2, 6, 0x8f8b88); m.box(kx - 1, ky + 5, 0, 3, 1, 4, GL.ember); m.box(kx, ky + 5, 0, 1, 1, 3, GL.hot);
    smoke.push(chimney(m, kx - 1, ky - 1, kh - 1, 2, kh + 6, MAT.bricks(0xa35a42)));
    if (t === 3) barrel(m, 27, 13, 1, 0xa66f3d, clay);
  }
  if (t === 3) {
    for (const [x, y] of [[26, 27], [29, 24]] as const) { m.cylinder(x, y, 1, 1.5, 3, 0xe08a55); m.box(x, y, 4, 1, 1, 1, 0xa8552f); m.set(x, y, 5, 0xe08a55); }
    flag(m, 9, 5, h + 4, 9, 0x4f8a88, phase, COL.cream);
  }
}

// ───────────────────────────── Brunnen ─────────────────────────────

function well({ m, t, phase }: Work): void {
  const c = 8, R = pick(t, 4.2, 4.6, 5, 5), rim = pick(t, 5, 5, 6, 6);
  const stone = pick(t, 0x9b9a93, 0xa5a39a, 0xb8b3a4, 0xe4ded0);
  yard(m, 1, 1, 14, 14, (x, y, z) => shade(t >= 2 ? 0xb9b3a2 : 0xa89a80, hash3(x >> 1, y >> 1, z) * 0.22 + 0.86), t >= 2 ? 0 : 2);
  if (t === 3) { m.cylinder(c, c, 0, 6.6, 1, 0xd6cfbd); }
  m.cylinder(c, c, 0, R, rim, MAT.stone(stone));
  m.cylinder(c, c, rim - 1, R, 1, (x, y) => shade(stone, (x + y) % 3 ? 1.12 : 0.95));
  for (let k = 2; k < rim; k++) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - c, y - c) < R - 1.2) m.clear(x, y, k);
  m.cylinder(c, c, 1, R - 1.3, 2, MAT.water(0x4aa3d8));
  // Gestell und Kurbel
  const top = pick(t, 14, 14, 17, 19), wood = t === 3 ? 0xf0ebe0 : 0x8a5a32;
  m.box(c - 5, c, 0, 1, 1, top, wood); m.box(c + 5, c, 0, 1, 1, top, wood);
  if (t >= 2) { m.box(c - 6, c - 1, 0, 2, 3, 4, MAT.stone(stone)); m.box(c + 5, c - 1, 0, 2, 3, 4, MAT.stone(stone)); }
  const axle = top - 3;
  m.box(c - 5, c, axle, 11, 1, 1, 0x6b4226); m.box(c - 2, c, axle, 5, 1, 1, 0xe3d2a8);
  const a = phase * Math.PI * 2;
  m.set(c + 6, c, axle, COL.iron); m.set(c + 6, c + Math.cos(a), axle + Math.sin(a), COL.iron); m.set(c + 6, c + Math.cos(a) * 2, axle + Math.sin(a) * 2, 0xc99255);
  const bz = rim - 1 + Math.round((1 - Math.cos(a)) * (t >= 2 ? 1.7 : 1.4));
  m.box(c, c, bz + 3, 1, 1, Math.max(0, axle - bz - 3), 0xe3d2a8);
  bucket(m, c - 1, c - 1, bz, 0x5fb6e6);
  if (t >= 1) roof(m, { x: c - 6, y: c - 5, w: 13, d: 11 }, top - 1, 'x', pick(t, 1, 0.8, 0.9, 1), t === 1 ? MAT.thatch() : MAT.shingles(pick(t, 0, 0, 0xc05a3c, 0x3f7fa8)), 0x9a6a3c, pick(t, 0, 0xa87f3a, 0x8f3f2d, COL.gold), t === 1 ? undefined : 0xe0bf83);
  else m.box(c - 6, c, top, 13, 1, 1, 0x9a6a3c);
  // Wieder freilegen, damit Eimer und Wasser unter dem Dach sichtbar bleiben: Giebel offen
  if (t >= 1) for (let y = c - 3; y <= c + 3; y++) for (let x = c - 4; x <= c + 4; x++) m.clear(x, y, top - 1);
  if (t === 0) { m.box(12, 12, 1, 1, 1, 1, 0x6b4226); bucket(m, 2, 12, 1); }
  if (t === 1) { bucket(m, 12, 12, 1); flowers(m, 2, 12, 0, 3, 2, [0xf2d75c, 0xe2574c]); }
  if (t >= 2) { flowers(m, 1, 12, 0, 4, 3, [0xf2d75c, 0xe2574c, 0xf4f0ff]); flowers(m, 12, 11, 0, 3, 4, [0x7a8be8, 0xf2d75c, 0xf4f0ff]); bucket(m, 7, 12, 1); }
  if (t === 3) { m.box(c, c, top + 6, 1, 1, 4, COL.gold); m.box(c - 1, c, top + 8, 3, 1, 1, COL.gold); m.box(c + 5, c + 1, 12, 1, 1, 2, GL.hot); m.box(c - 5, c + 1, 12, 1, 1, 2, GL.hot); }
}

// ───────────────────────────── Farm ─────────────────────────────

type Crop = 'wheat' | 'cabbage' | 'flax' | 'carrot' | 'pumpkin' | 'sprout';
function crops(m: Voxels, x: number, y: number, w: number, d: number, kind: Crop, sway: number): void {
  yard(m, x, y, w, d, MAT.soil(0x7d5433), 0);
  m.box(x, y, 0, w, d, 1, (i, j) => shade((j - y) % 3 === 1 ? 0x8f633d : 0x6a4429, 0.92 + hash3(i, j, 0) * 0.16));
  for (let j = 1; j < d; j += 3) for (let i = 1; i < w - 1; i++) {
    const px = x + i, py = y + j, n = hash3(px, py, 2);
    if (kind === 'wheat') {
      const h = 4 + Math.floor(n * 2), lean = Math.sin(i * 0.55 + j * 0.3 - sway * Math.PI * 2) > 0.45 ? 1 : 0;
      m.box(px, py, 1, 1, 1, h - 1, shade(0xc89a3a, 0.88 + n * 0.2)); m.set(px, py + 1, 1, 0xa87f2e); m.box(px, py + 1, 2, 1, 1, 2, shade(0xd6a842, 0.9 + n * 0.2));
      m.box(px + lean, py, h, 1, 1, 2, lean ? 0xffe38a : 0xf3c958);
    } else if (kind === 'flax') {
      m.box(px, py, 1, 1, 1, 3, MAT.leaves(0x5f9c55)); if (n < 0.75) m.set(px, py + 1, 2, 0x6aa85c);
      if (n > 0.35) m.set(px, py, 4, n > 0.7 ? 0x9cb8ff : 0x6f8ff0);
    } else if (kind === 'sprout') {
      if (i % 2) { m.box(px, py, 1, 1, 1, 2, 0x7cbf4e); m.set(px, py + 1, 1, 0x65a843); }
    } else if (kind === 'carrot') {
      if (i % 3 !== 2) { m.box(px, py, 1, 1, 1, i % 3 ? 3 : 2, MAT.leaves(0x69b04a)); m.set(px, py + 1, 1, 0xf08a35); }
    } else if (i % 4 < 3) {
      const mid = i % 4 === 1, c = kind === 'cabbage' ? 0x93cc6a : 0xee8a34;
      m.box(px, py - 1, 1, 1, 3, mid ? 3 : 2, shade(c, mid ? 1.08 : 0.86));
      if (!mid) { m.clear(px, py - 1, 2); m.clear(px, py + 1, 2); }
      if (mid && kind === 'pumpkin') m.set(px, py, 4, 0x4c7a35);
    }
  }
}
function scarecrow(m: Voxels, x: number, y: number, z: number, crow: boolean): void {
  m.box(x, y, z, 1, 1, 10, 0x7c5330);
  m.box(x - 4, y, z + 7, 9, 1, 1, 0x9a6a3c);
  m.box(x - 3, y, z + 6, 7, 1, 2, 0x4f74b8); m.box(x - 1, y - 0, z + 3, 3, 1, 5, 0xc2513f); m.box(x - 1, y, z + 5, 3, 1, 1, 0x7a3a2a);
  m.set(x - 4, y, z + 6, 0xe4bb52); m.set(x + 4, y, z + 6, 0xe4bb52); m.set(x - 1, y, z + 2, 0xe4bb52); m.set(x + 1, y, z + 2, 0xe4bb52);
  m.box(x - 1, y - 1, z + 9, 3, 3, 3, 0xf0d28c); m.set(x - 1, y + 1, z + 10, DARK); m.set(x + 1, y + 1, z + 10, DARK);
  m.box(x - 2, y - 2, z + 12, 5, 5, 1, 0x8a6a2e); m.box(x - 1, y - 1, z + 13, 3, 3, 2, 0xa8843c); m.box(x - 1, y - 1, z + 13, 3, 3, 1, COL.red);
  if (crow) { m.box(x + 4, y, z + 8, 2, 1, 2, 0x2f2b3d); m.set(x + 6, y, z + 9, 0xf0a530); }
}

function farm({ m, t, f, phase }: Work): void {
  yard(m, 1, 1, 46, 30, (x, y) => (hash3(x, y, 0) > 0.4 ? 0x86b052 : 0x79a349), 1.4);
  const red = 0xb8453a, white = 0xf3e9d2;
  // Scheune
  const w = pick(t, 13, 15, 17, 18), d = pick(t, 13, 14, 15, 15), h = pick(t, 8, 10, 12, 14), r = { x: 3, y: 3, w, d };
  const top = house(m, {
    ...r, h, axis: 'y', steep: pick(t, 0.95, 1, 1.05, 1.1), wall: t === 0 ? MAT.planks(0xa8743f) : MAT.planks(red), gable: t === 0 ? MAT.planks(0xa8743f) : MAT.planks(red),
    roof: t === 0 ? MAT.thatch() : MAT.shingles(pick(t, 0, 0x8d8378, 0x6d7684, 0x596879)), base: t >= 2 ? MAT.stone() : undefined, baseH: 2,
    ridge: t === 0 ? 0xa87f3a : 0x4c5562, trim: t === 0 ? 0xb98a42 : white, corner: t === 0 ? COL.darkWood : white,
  });
  const dw = pick(t, 6, 8, 8, 10), off = Math.floor((w - dw) / 2);
  if (t === 0) { opening(m, r, '+y', off, 0, dw, 7, 0x3c2a26, COL.darkWood); hay(m, r.x + off, r.y + d - 1, 0, 5, 3, 3); } else barnDoor(m, r, '+y', off, dw, 8, 0x9c352d, white);
  barnDoor(m, r, '-y', off, dw, 7, t === 0 ? 0x8a5a32 : 0x9c352d, t === 0 ? COL.darkWood : white);
  opening(m, r, '+y', Math.floor((w - 3) / 2), h + 1, 3, 4, t === 0 ? 0x3c2a26 : 0xe4bb52, t === 0 ? COL.darkWood : white);
  win(m, r, '+x', 3, 4, 2, 3, { frame: t ? white : COL.darkWood }); if (t >= 1) win(m, r, '+x', 9, 4, 2, 3, { frame: white });
  win(m, r, '-x', 3, 4, 2, 3, { frame: t ? white : COL.darkWood });
  if (t >= 2) {
    // Dachreiter mit Wetterhahn
    const x = r.x + Math.floor(w / 2) - 2, y = r.y + 4;
    m.box(x, y, top - 2, 5, 5, 6, white); m.panel('+y', y + 4, x + 1, top + 1, 3, 2, 0x6d7684); m.panel('+x', x + 4, y + 1, top + 1, 3, 2, 0x6d7684);
    m.hip(x - 1, y - 1, top + 4, 7, 7, MAT.shingles(red), 1);
    m.box(x + 2, y + 2, top + 8, 1, 1, 3, DARK); m.box(x + 1, y + 2, top + 11, 4, 1, 1, COL.gold); m.set(x + 4, y + 2, top + 12, COL.red); m.set(x + 1, y + 2, top + 12, COL.gold);
  }
  // Felder
  const s = phase;
  if (t === 0) { crops(m, 20, 3, 13, 13, 'wheat', s); crops(m, 18, 18, 13, 12, 'cabbage', s); crops(m, 34, 18, 12, 12, 'sprout', s); crops(m, 35, 4, 11, 12, 'carrot', s); }
  else if (t === 1) { crops(m, 21, 2, 25, 13, 'wheat', s); crops(m, 18, 18, 14, 12, 'cabbage', s); crops(m, 34, 18, 12, 12, 'pumpkin', s); }
  else if (t === 2) { crops(m, 23, 2, 23, 13, 'wheat', s); crops(m, 18, 18, 14, 12, 'cabbage', s); crops(m, 34, 18, 12, 12, 'flax', s); }
  else { crops(m, 33, 2, 13, 13, 'wheat', s); crops(m, 18, 21, 9, 9, 'pumpkin', s); crops(m, 28, 18, 9, 12, 'cabbage', s); crops(m, 38, 18, 8, 12, 'flax', s); }
  scarecrow(m, pick(t, 33, 34, 34, 40), 16, 1, f % 4 !== 3);
  // Vorplatz
  if (t >= 1) { hay(m, 3, 21, 1, 6, 4, 4); hay(m, 4, 21, 5, 5, 4, 3); }
  if (t === 0) { bucket(m, 4, 21, 1); hen(m, 10, 24, 1, f % 2 === 1); }
  if (t >= 1) { hen(m, 11, 23, 1, f % 2 === 1); hen(m, 8, 28, 1, f % 2 === 0); }
  if (t >= 1) crate(m, 12, 26, 1, 5, 4, 0xb98149, t === 1 ? 0xf08a35 : 0xe2574c);
  if (t >= 2) { barrel(m, 3, 26, 1); fence(m, 2, 31 - 1, 16, 30, 1, 3, 0xe8dcc0); }
  if (t === 3) {
    // Kornsilo und Wohnhaus
    const cx = 26, cy = 8;
    m.cylinder(cx, cy, 0, 5.4, 26, (x, y, z) => (z % 8 === 7 ? 0x6d7684 : shade(0xe9dcc0, (x + y) % 3 === 0 ? 0.88 : 1)));
    m.cone(cx, cy, 26, 6.4, 9, MAT.shingles(0xb8453a)); m.box(cx, cy, 34, 1, 1, 3, COL.gold);
    m.box(cx, cy + 5, 2, 2, 1, 5, 0x9c352d); ladder(m, cx + 5, cy - 1, 1, 26, 'y');
  }
}

// ───────────────────────────── Jagdhütte ─────────────────────────────

function antlers(m: Voxels, x: number, at: number, z: number, c: RGB = 0xfff4d8): void {
  m.box(x, at, z, 3, 1, 3, 0x8a5a3a); m.box(x, at, z, 3, 1, 1, 0x5e3b28); m.set(x + 1, at + 1, z, DARK);
  for (const s of [-1, 1]) {
    const o = s === 1 ? x + 2 : x;
    m.set(o, at, z + 3, c); m.box(o + s, at, z + 3, 1, 1, 2, c); m.box(o + s * 3, at, z + 4, 1, 1, 3, c); m.set(o + s * 2, at, z + 4, c);
  }
}
function deer(m: Voxels, x: number, y: number, z: number): void {
  const c = 0xb87a48;
  for (const i of [0, 5]) for (const j of [0, 2]) m.box(x + i, y + j, z, 1, 1, 3, 0x7a4c2c);
  m.box(x, y, z + 3, 6, 3, 3, (i, j, k) => (k === z + 3 ? 0xd9ab7c : hash3(i, j, k) > 0.86 ? 0xe8caa0 : c));
  m.box(x + 5, y + 1, z + 5, 2, 1, 4, c); m.box(x + 6, y + 1, z + 8, 3, 1, 2, c); m.set(x - 1, y + 1, z + 5, 0xf3ead2);
  m.line(x + 6, y + 1, z + 10, x + 5, y + 2, z + 13, 0xf3e6c8); m.line(x + 6, y + 1, z + 10, x + 5, y, z + 13, 0xf3e6c8); m.set(x + 7, y + 2, z + 12, 0xf3e6c8); m.set(x + 7, y, z + 12, 0xf3e6c8);
}
function hunter({ m, t, f, smoke, sparks }: Work): void {
  yard(m, 1, 2, 30, 28, DIRT, 1.8);
  const wood = 0x85562f;
  const w = pick(t, 14, 15, 16, 17), d = pick(t, 11, 12, 13, 13), h = pick(t, 4, 7, 9, 14), r = { x: 3, y: 3, w, d };
  const top = house(m, {
    ...r, h, axis: 'y', steep: pick(t, 1.5, 1.25, 1.25, 1.2), wall: MAT.logs(wood), gable: MAT.logs(shade(wood, 1.12)),
    roof: t === 0 ? (x, y, z) => (hash3(x >> 1, y >> 1, z >> 1) > 0.7 ? 0x7f9a4a : sample(MAT.thatch(0xa98a4a), x, y, z)) : MAT.shingles(pick(t, 0, 0x94543a, 0x8f4038, 0x8f4038)),
    base: t >= 2 ? MAT.stone(0x8c8a85) : undefined, baseH: 3, ridge: t === 0 ? 0x86703a : 0x5f2c2a, trim: t < 2 ? 0xd3a063 : 0xeed9ae, corner: COL.darkWood,
  });
  door(m, r, '+y', Math.floor(w / 2) - 2, 0, 4, 7, 0x9c4f35);
  antlers(m, r.x + Math.floor(w / 2) - 1, r.y + d, pick(t, 9, 10, 12, 21));
  win(m, r, '+x', 4, pick(t, 1, 3, 4, 4), 3, pick(t, 2, 3, 3, 3)); win(m, r, '-y', 6, 3, 2, 3); win(m, r, '-x', 5, pick(t, 1, 3, 4, 4), 2, pick(t, 2, 3, 3, 3));
  if (t >= 2) { win(m, r, '+y', 1, 4, 2, 3); win(m, r, '+y', w - 3, 4, 2, 3); }
  if (t === 3) {
    m.box(r.x - 1, r.y - 1, 10, w + 2, d + 2, 1, COL.darkWood);
    win(m, r, '+y', 2, 13, 3, 3, { box: true }); win(m, r, '+y', w - 5, 13, 3, 3, { box: true }); win(m, r, '+x', 4, 13, 3, 3, { shutters: 0x4c7a55 });
    banner(m, r, '+x', 9, 7, 6, 0x4c7a55);
  }
  if (t >= 1) smoke.push(chimney(m, r.x + 2, r.y + 2, h, 3, top + 1, MAT.stone(0x8c8a85)));
  // Hochsitz
  if (t >= 1) {
    const x = 23, y = 4, z = pick(t, 0, 15, 19, 24);
    for (const [a, b] of [[0, 0], [6, 0], [0, 6], [6, 6]] as const) m.line(x + a, y + b, 0, x + (a ? 5 : 1), y + (b ? 5 : 1), z, 0x9a6a3c);
    m.line(x, y + 6, 2, x + 5, y + 5, z - 3, 0x7c5330); m.line(x + 6, y + 6, 2, x + 5, y + 1, z - 3, 0x7c5330);
    m.box(x, y, z, 7, 7, 1, 0xb98a58); m.box(x, y, z + 1, 7, 7, 3, MAT.planks(0x8f6236)); m.carve(x + 1, y + 1, z + 1, 5, 5, 3);
    for (const [a, b] of [[0, 0], [6, 0], [0, 6], [6, 6]] as const) m.box(x + a, y + b, z + 4, 1, 1, 4, 0x7c5330);
    m.hip(x - 1, y - 1, z + 7, 9, 9, t === 1 ? MAT.thatch(0xa98a4a) : MAT.shingles(0x8f4038), 0.9);
    ladder(m, x + 2, y + 7, 0, z + 2, 'x');
    if (t === 3) flag(m, x + 3, y + 3, z + 11, 8, 0x4c7a55, f / 4);
  }
  // Felle, Lagerfeuer, Beute
  hideFrame(m, 2, 21, 1, 'x', 0xe0a468);
  if (t >= 2) hideFrame(m, 3, 27, 1, 'x', 0xefd3a6);
  const fx = 19, fy = 26;
  for (const [a, b] of [[-2, 0], [2, 0], [0, 2], [0, -2], [-1, 1], [1, 1], [1, -1], [-1, -1]] as const) m.set(fx + a, fy + b, 1, COL.stone);
  m.box(fx - 1, fy, 1, 3, 1, 1, GL.ember); m.box(fx, fy - 1, 1, 1, 3, 1, GL.ember); m.box(fx, fy, 2, 1, 1, 2 + (f % 2), GL.hot); m.set(fx + (f % 2 ? 1 : -1), fy, 2, GL.ember);
  m.box(fx - 4, fy, 1, 1, 1, 6, 0x7c5330); m.box(fx + 4, fy, 1, 1, 1, 6, 0x7c5330); m.box(fx - 4, fy, 7, 9, 1, 1, 0x7c5330);
  m.box(fx - 1, fy, 5, 3, 1, 2, 0xa8492f); m.set(fx - 2, fy, 6, 0xf3ead2); m.set(fx + 2, fy, 6, 0xf3ead2);
  sparks.push([fx, fy, 4]);
  // Zielscheibe bzw. Hirsch
  if (t === 3) deer(m, 22, 22, 1); else {
    const x = 27, y = 19;
    m.box(x - 2, y - 1, 1, 1, 1, 8, 0x7c5330); m.box(x + 2, y - 1, 1, 1, 1, 8, 0x7c5330);
    for (let k = -3; k <= 3; k++) for (let i = -3; i <= 3; i++) { const q = Math.hypot(i, k); if (q < 3.5) m.set(x + i, y, 6 + k, q < 1 ? COL.red : q < 2.3 ? 0xf6efe0 : COL.red); }
    m.line(x + 1, y + 1, 7, x + 1, y + 4, 8, 0x5b3d28);
  }
}

// ───────────────────────────── Fischerhütte ─────────────────────────────

function boat(m: Voxels, x: number, y: number, z: number, len: number, c: RGB): void {
  for (let i = 0; i < len; i++) {
    const e = Math.min(i, len - 1 - i), half = e === 0 ? 0 : e < 3 ? 1 : 2, lift = e === 0 ? 2 : e === 1 ? 1 : 0;
    for (let j = -half; j <= half; j++) for (let k = lift; k < 4 + (e < 2 ? 1 : 0); k++) {
      const hull = Math.abs(j) === half || k === lift;
      if (hull) m.set(x + i, y + j, z + k, k >= 3 ? 0xf3e9d2 : k === 2 ? c : shade(c, 0.85));
    }
  }
  for (const i of [Math.floor(len * 0.35), Math.floor(len * 0.65)]) m.box(x + i, y - 1, z + 2, 1, 3, 1, 0xd3a063);
  m.line(x + 3, y + 1, z + 4, x + len - 2, y - 1, z + 4, 0xe0bf83);
}
function fish(m: Voxels, x: number, y: number, z: number, c: RGB): void {
  m.box(x, y, z, 1, 1, 4, c); m.set(x, y, z, shade(c, 0.7)); m.set(x, y + 1, z + 2, shade(c, 1.2));
}
function fisher({ m, t, phase, smoke }: Work): void {
  yard(m, 1, 1, 30, 30, MAT.noisy(0xe2cb92, 0.12), 1.8);
  const blue = pick(t, 0x7a9aa8, 0x4f86b0, 0x3f74ad, 0x35649f);
  // Pfahlhütte
  const z0 = pick(t, 2, 3, 4, 4), w = pick(t, 13, 14, 16, 17), d = pick(t, 10, 11, 12, 12), h = pick(t, 7, 8, 9, 16), r = { x: 3, y: 3, w, d };
  for (const x of [r.x, r.x + 6, r.x + w - 1]) for (const y of [r.y, r.y + d + 2]) m.box(x, y, 0, 1, 1, z0, 0x6b4a34);
  m.box(r.x, r.y, 0, w, d - 1, z0 - 1, 0x4a3a35);
  m.box(r.x - 1, r.y - 1, z0 - 1, w + 2, d + 5, 1, (x, y) => shade(0xc9a472, (x % 3 === 0 ? 0.8 : 1) * (0.95 + hash3(x, y, 1) * 0.1)));
  const wall = t === 3 ? (x: number, y: number, z: number) => (z < 13 ? sample(MAT.planks(0xe6dcc4), x, y, z) : sample(MAT.planks(0x9fc3d0), x, y, z)) : MAT.planks(pick(t, 0xa98c6a, 0xbfa580, 0xe6dcc4, 0));
  const top = house(m, { ...r, z: z0, h, axis: 'x', steep: 0.95, wall, gable: wall, roof: t === 0 ? MAT.thatch(0xb9a878) : MAT.shingles(blue), ridge: t === 0 ? 0x8f7f55 : shade(blue, 0.7), trim: t === 0 ? undefined : 0xf3ead2, corner: 0x6b4a34 });
  door(m, r, '+y', 2, z0, 4, 6, 0x3f74ad); win(m, r, '+y', 9, z0 + 2, 2, 3, { shutters: t >= 1 ? blue : undefined });
  win(m, r, '+x', 4, z0 + 2, 3, 3); win(m, r, '-y', 5, z0 + 2, 3, 3); win(m, r, '-x', 4, z0 + 2, 2, 3);
  m.box(r.x + 2, r.y + d + 4, 0, 4, 2, z0 - 1, 0xb98a58);
  if (t === 3) {
    m.box(r.x - 1, r.y - 1, 13, w + 2, d + 2, 1, 0x6b4a34);
    win(m, r, '+y', 3, 15, 2, 3, { box: true }); win(m, r, '+y', 10, 15, 3, 3, { box: true }); win(m, r, '+x', 4, 15, 3, 3);
  }
  if (t >= 1) smoke.push(chimney(m, r.x + 2, r.y + 2, z0 + h, 3, top + 2, MAT.stone(0xb0aa9c)));
  // Großer Fisch als Aushang am Giebel
  if (t >= 1) pixels(m, '+x', r.x + w + 1, r.y + Math.floor(d / 2) - 4, z0 + h - 1, ['..sss...s', '.sssssss.', 'sesswsss.', '.sssssss.', '..sss...s'], { s: 0xf28a4a, e: DARK, w: 0xffc58a });
  // Leuchtturmlaterne
  if (t >= 2) {
    const x = 25, y = 5, H = pick(t, 0, 0, 22, 32);
    m.box(x - 2, y - 2, 0, 6, 6, 3, MAT.stone());
    m.box(x - 1, y - 1, 3, 4, 4, H - 3, (_x, _y, z) => (Math.floor(z / 5) % 2 ? 0xf3ead2 : 0xc94f43));
    m.box(x - 2, y - 2, H, 6, 6, 1, 0x4c4a58); m.box(x - 1, y - 1, H + 1, 4, 4, 4, GL.white); m.box(x - 1, y - 1, H + 1, 1, 1, 4, 0x4c4a58); m.box(x + 2, y + 2, H + 1, 1, 1, 4, 0x4c4a58); m.box(x - 1, y + 2, H + 1, 1, 1, 4, 0x4c4a58); m.box(x + 2, y - 1, H + 1, 1, 1, 4, 0x4c4a58);
    m.hip(x - 2, y - 2, H + 5, 6, 6, 0x35649f, 1); m.box(x, y, H + 8, 2, 2, 2, COL.gold);
  }
  // Trockengestell mit Fischen
  const gx = 23, gy = pick(t, 8, 12, 13, 13), n = pick(t, 3, 3, 4, 4);
  m.box(gx, gy, 1, 1, 1, 10, 0x7c5330); m.box(gx, gy + 11, 1, 1, 1, 10, 0x7c5330); m.box(gx, gy, 10, 1, 12, 1, 0x9a6a3c);
  for (let i = 0; i < n; i++) { const y = gy + 2 + i * Math.floor(9 / n); m.box(gx, y, 5, 1, 2, 4, i % 2 ? 0x9fc3d6 : 0xb8d4de); m.set(gx, y, 5, 0x6e93a8); m.set(gx, y + 1, 9, 0xe3d2a8); m.set(gx, y, 4, 0x6e93a8); m.set(gx, y + 1, 4, 0x6e93a8); m.set(gx + 1, y + 1, 8, DARK); }
  // Netz zum Trocknen
  if (t >= 1) for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) if ((i + k) % 2 === 0 || k === 6) m.set(2, 20 + i, 1 + k, k === 6 ? 0xc94f43 : 0xe3d2a8);
  boat(m, pick(t, 5, 6, 5, 5), 25, 1, pick(t, 13, 15, 17, 17), pick(t, 0x9a6a3c, 0xc94f43, 0xc94f43, 0x2f7f8a));
  if (t >= 2) barrel(m, 25, 26, 1, 0xa66f3d, 0xb8d4de);
  if (t === 1) crate(m, 26, 25, 1, 4, 3, 0xb98149, 0xb8d4de);
  if (t === 0) { bucket(m, 25, 25, 1, 0xb8d4de); fish(m, 22, 28, 0, 0xb8d4de); }
  if (t === 3) flag(m, r.x + w - 3, r.y + 5, top, 8, 0xf3ead2, phase, blue);
}

// ───────────────────────────── Viehhof ─────────────────────────────

function livestock({ m, t, f, phase, smoke }: Work): void {
  m.box(2, 2, 0, 44, 28, 1, (x, y) => {
    const n = hash3(x, y, 1), worn = hash3(x >> 2, y >> 2, 2) > 0.8;
    return worn ? shade(0xa99a5a, 0.94 + n * 0.12) : n > 0.93 ? 0xf0e58a : shade(0x86b84f, 0.93 + n * 0.13);
  });
  yard(m, 2, 2, 19, 28, (x, y) => (hash3(x, y, 3) > 0.75 ? 0xe0bf6b : shade(0xb09061, 0.93 + hash3(x, y, 1) * 0.14)), 1);
  // Stall mit Heuboden
  const wall = pick(t, 0x9a6a3c, 0xa8703e, 0xeadfc4, 0xeadfc4), w = pick(t, 14, 15, 16, 17), d = pick(t, 12, 13, 14, 14), h = pick(t, 9, 11, 13, 15), r = { x: 3, y: 3, w, d };
  const body: Paint = t < 2 ? MAT.planks(wall) : MAT.timber(0xf0e4c8, 0x6b4226, 8, 0, 9);
  const roofC = pick(t, 0, 0x9a7a4a, 0x8a6b3f, 0x6f8a4a);
  const top = house(m, { ...r, h, axis: 'x', steep: pick(t, 0.8, 0.9, 1, 1.05), wall: body, gable: MAT.planks(0xb07a44), roof: t < 1 ? MAT.thatch() : t === 1 ? MAT.thatch(0xdcb25a) : MAT.shingles(roofC), base: t >= 2 ? MAT.stone() : undefined, baseH: 3, ridge: t < 2 ? 0xa87f3a : shade(roofC, 0.7), trim: t < 2 ? 0x8a5a32 : 0xf3e9d2, corner: COL.darkWood });
  opening(m, r, '+y', 2, 0, 6, 7, 0x3c2a26, COL.darkWood); m.box(r.x + 2, r.y + d - 1, 0, 6, 1, 3, 0xc99255);
  cow(m, r.x + 2, r.y + d - 4, 0, 1, 0x8a5236, 0x8a5236, false); m.box(r.x + 2, r.y + d - 1, 3, 6, 1, 1, 0x9a6a3c);
  door(m, r, '+y', w - 5, 0, 3, 6, 0x5f8a4a);
  opening(m, r, '+x', 3, h, 5, 5, 0xe4bb52, COL.darkWood); hay(m, r.x + w - 1, r.y + 3, h, 2, 5, 2);
  win(m, r, '+x', 4, 4, 3, 3); win(m, r, '-y', 6, 4, 3, 3); door(m, r, '-x', 4, 0, 4, 7, 0x5f8a4a);
  if (t >= 2) dormer(m, r.x + 5, r.y + d - 1, h, '+y', 6, 0xf0e4c8, MAT.shingles(roofC));
  if (t >= 2) smoke.push(chimney(m, r.x + w - 5, r.y + 2, h, 3, top + 2, MAT.bricks()));
  if (t === 3) {
    // Futtersilo aus Holz
    const cx = 25, cy = 7;
    m.cylinder(cx, cy, 0, 4.4, 24, (x, y, z) => (z % 6 === 5 ? 0x5b5f6b : shade(0xb07a44, (x - y) % 2 ? 0.92 : 1.06)));
    m.cone(cx, cy, 24, 5.6, 8, MAT.shingles(roofC)); m.box(cx, cy, 31, 1, 1, 3, COL.gold); m.set(cx + 1, cy, 33, COL.gold);
    flag(m, r.x + 1, r.y + 6, top, 8, 0x6f8a4a, phase, COL.cream);
  }
  // Zäune rund um die Weide
  const fc = pick(t, 0xb98a58, 0xc99a66, 0xf0e6d0, 0xf6efe0);
  fence(m, 21, 2, 45, 2, 1, 4, fc); fence(m, 45, 2, 45, 29, 1, 4, fc); fence(m, 20, 29, 45, 29, 1, 4, fc);
  fence(m, 20, 18, 20, 29, 1, 4, fc);
  // Trog und Heu
  m.box(22, 12, 1, 4, 7, 2, 0xa5a39c); m.box(23, 13, 2, 2, 5, 1, 0x5fb6e6);
  hay(m, 3, 20, 1, 6, 5, 4); if (t >= 1) hay(m, 4, 20, 5, 5, 5, 3); if (t >= 2) hay(m, 3, 26, 1, 6, 3, 3);
  if (t >= 1) { m.box(12, 26, 1, 3, 3, 5, 0xb8c4cc); m.box(12, 26, 5, 3, 3, 1, 0xf6f0e0); m.set(13, 27, 6, 0x7d8794); bucket(m, 16, 25, 1, 0xf6f0e0); } else bucket(m, 13, 26, 1, 0xf6f0e0);
  // Tiere – jedes grast in eigenem Takt
  const g = (o: number) => (f + o) % 4 < 2, st = (o: number) => ((f + o) % 4 === 1 ? 1 : 0);
  const black = 0x3b3340, brown = 0xa8623a, white = 0xf6f0e4;
  cow(m, 33, 23, 1, 1, white, black, g(0)); sheep(m, 24, 24, 1, -1, g(1));
  if (t < 3) sheep(m, 25 + st(3), 5, 1, 1, g(3));
  if (t >= 1) cow(m, 32 + st(1), 13, 1, -1, brown, t >= 2 ? white : brown, g(2)); else sheep(m, 36, 12, 1, 1, g(2));
  if (t >= 2) sheep(m, 36, 5, 1, -1, g(0));
  if (t === 3) sheep(m, 28 + st(3), 18, 1, 1, g(3), 0x7a675c);
  hen(m, 12, 21, 1, f % 2 === 0); if (t >= 1) hen(m, 16, 22, 1, f % 2 === 1);
}

// ───────────────────────────── Mine ─────────────────────────────

function mine({ m, t, phase, smoke, sparkle }: Work): void {
  const c = 0x918d98, H = pick(t, 23, 26, 28, 29), face = 17;
  yard(m, 1, 12, 30, 19, MAT.soil(0x94836d), 1.8);
  const vein = pick<RGB>(t, 0xd98a4a, 0xd98a4a, 0xdfe7ee, 0xffd257);
  crags(m, [
    { x: 12, y: 8, rx: 9, ry: 8, h: H, tx: -2, ty: 1 },
    ...(t < 2 ? [{ x: 21, y: 9, rx: 8, ry: 8, h: H * 0.72, tx: 3 }] : []),
    { x: 5, y: 12, rx: 4.5, ry: 6, h: H * 0.62, ty: 2 },
    { x: 24, y: 14, rx: 6, ry: 5, h: H * (t < 2 ? 0.42 : 0.26), tx: 2 },
    { x: 4, y: 5, rx: 4, ry: 4, h: H * 0.8 },
    { x: 28, y: 5, rx: 3, ry: 4, h: H * 0.4 },
  ], 1, 1, 30, 18, c, vein, H * 0.6);
  // Stollenmundloch
  const px = 7, pw = 11, ph = 12;
  m.box(px, face - 5, 0, pw, 6, ph + 1, rock(shade(c, 0.95)));
  m.box(px + 1, face - 3, 0, pw - 2, 5, ph - 1, DARK);
  m.carve(px + 2, face - 2, 1, pw - 4, 4, ph - 2);
  m.box(px + 2, face - 3, 1, pw - 4, 1, ph - 2, (_x, _y, z) => (z < 4 ? 0x4a2f33 : 0x1d1626));
  const beam = 0xa8743f;
  for (const x of [px, px + pw - 2]) m.box(x, face + 1, 0, 2, 2, ph, MAT.logs(beam));
  m.box(px - 1, face + 1, ph, pw + 2, 2, 2, shade(beam, 1.15)); m.box(px - 1, face - 4, ph + 2, pw + 2, 7, 1, 0x7c5330);
  hangLamp(m, px + 5, face + 2, ph - 3);
  if (t >= 1) { m.set(px + 3, face + 3, ph, 0xcfd6dc); m.line(px + 3, face + 3, ph - 1, px + 7, face + 3, ph + 3, 0xe0bf83); m.line(px + 7, face + 3, ph - 1, px + 3, face + 3, ph + 3, 0xe0bf83); m.box(px + 2, face + 3, ph + 2, 1, 1, 2, 0xdfe7ec); m.box(px + 8, face + 3, ph + 2, 1, 1, 2, 0xdfe7ec); }
  // Gleise und Lore
  const rx = px + 3;
  for (let y = face - 2; y < 30; y++) { if (y % 3 === 0) m.box(rx - 1, y, 0, 7, 1, 1, 0x6b4a34); m.set(rx, y, 1, 0xa9b4bf); m.set(rx + 4, y, 1, 0xa9b4bf); }
  const load = pick<RGB>(t, 0x3a3844, 0xd98a4a, 0xc8d2da, 0xffd257);
  const cy = 21 + Math.round((1 - Math.cos(phase * Math.PI * 2)) * 1);
  m.box(rx, cy, 2, 5, 7, 2, 0x4f5866); m.box(rx - 1, cy - 0, 4, 7, 7, 3, 0x7d8794); m.box(rx - 1, cy, 6, 7, 7, 1, 0x5b6573);
  m.box(rx, cy + 1, 6, 5, 5, 1, ore(load, shade(load, 1.3))); m.box(rx + 1, cy + 2, 7, 3, 3, 1, ore(load, shade(load, 1.35)));
  // Förderturm mit Seilscheibe
  if (t >= 2) {
    const x = 24, y = 8, z = pick(t, 0, 0, 30, 40), tc = t === 3 ? 0x59636f : 0x9a6a3c;
    m.box(x - 5, y - 4, 0, 11, 10, 6, MAT.stone(0xa5a09a));
    for (const [a, b] of [[-4, -3], [4, -3], [-4, 4], [4, 4]] as const) m.line(x + a, y + b, 5, x + Math.sign(a) * 2, y + Math.sign(b) * 2, z, tc);
    for (let k = 10; k < z - 4; k += 7) { const s = 4 - (k / z) * 2; m.line(x - s, y + s, k, x + s, y + s, k + 5, shade(tc, 0.85)); m.line(x + s, y - s, k + 5, x + s, y + s, k, shade(tc, 0.85)); m.box(x - s, y + s, k, s * 2 + 1, 1, 1, tc); m.box(x + s, y - s, k, 1, s * 2 + 1, 1, tc); }
    m.box(x - 3, y - 3, z, 7, 7, 1, shade(tc, 1.2));
    wheel(m, x, y + 2, z + 5, 5, 'y', phase * Math.PI / 2, 4, t === 3 ? COL.gold : 0x4f5866, 0x7d8794, 1);
    m.line(x - 5, y + 2, z + 4, x - 5, y + 2, 6, 0xd9cfae);
    if (t === 3) { m.gable(x - 6, y - 5, 5, 13, 12, 'x', MAT.shingles(0x596879), MAT.stone(0xa5a09a), 0.5); win(m, { x: x - 5, y: y - 4, w: 11, d: 10 }, '+y', 2, 2, 2, 2); win(m, { x: x - 5, y: y - 4, w: 11, d: 10 }, '+x', 4, 2, 2, 2); }
  }
  // Erzhaufen, Kisten, Lampen
  heap(m, 25, 24, 1, pick(t, 3, 4, 4, 5), pick(t, 3, 5, 6, 7), ore(0x6f6a78, vein, 0.32));
  if (t >= 1) { m.box(2, 21, 1, 5, 6, 6, MAT.planks()); leanTo(m, { x: 1, y: 20, w: 7, d: 8 }, '+y', 7, 9, MAT.shingles(0x7a5a3a)); m.panel('+y', 26, 3, 1, 3, 5, 0x3c2a26); }
  if (t >= 1) lamp(m, 19, 27, 1, 9);
  if (t >= 2) { smoke.push(chimney(m, 28, 4, 5, 3, pick(t, 0, 0, 15, 19), MAT.bricks())); planks(m, 19, 20, 1, 3, 5, 3); }
  if (t === 3) {
    for (const [x, y, z, h] of [[4, 11, 14, 5], [6, 13, 13, 4], [9, 5, 26, 6], [12, 4, 27, 4]] as const) { m.box(x, y, z - 4, 2, 2, h + 4, 0x7fe3ea | GLOW); m.box(x, y, z + h, 1, 1, 2, 0xd8fbff | GLOW); }
    sparkle.push([5, 12, 20], [10, 6, 33]);
  }
  sparkle.push([25, 24, 8]);
}

// ───────────────────────────── Kräutergarten ─────────────────────────────

function herbBed(m: Voxels, x: number, y: number, w: number, d: number, kind: number, frame: RGB): void {
  m.box(x, y, 0, w, d, 3, frame); m.box(x + 1, y + 1, 2, w - 2, d - 2, 1, MAT.soil(0x6a4429));
  for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) {
    const n = hash3(x + i, y + j, kind);
    if (kind === 0) { // Lavendel
      m.box(x + i, y + j, 3, 1, 1, 2, MAT.leaves(0x6f9c62)); if (n > 0.3) m.box(x + i, y + j, 5, 1, 1, 1 + Math.floor(n * 2.4), n > 0.7 ? 0xb99af2 : 0x8f6bd6);
    } else if (kind === 1) { // Ringelblume
      m.box(x + i, y + j, 3, 1, 1, 1 + Math.floor(n * 2), MAT.leaves(0x57a04a)); if (n > 0.52) m.set(x + i, y + j, 4 + Math.floor(n * 2), n > 0.78 ? 0xffd24a : 0xff9a3c);
    } else if (kind === 2) { // Mohn und Salbei
      m.box(x + i, y + j, 3, 1, 1, 2, MAT.leaves(0x7fb08a)); if (n > 0.66) m.box(x + i, y + j, 5, 1, 1, 2, 0xe2473c);
    } else { // Nachtleuchten
      m.box(x + i, y + j, 3, 1, 1, 1 + Math.floor(n * 2), MAT.leaves(0x3f8f70));
      if (i % 3 === 1 && j % 3 === 1) {
        const k = 5 + Math.floor(hash3(i, j, 9) * 3), cap = (i + j) % 2 ? 0x6fe8dc | GLOW : 0xa58bff | GLOW;
        m.box(x + i, y + j, 3, 1, 1, k - 3, 0xe8f2dc); m.box(x + i, y + j, k, 2, 1, 1, cap); m.set(x + i, y + j, k + 1, cap);
      }
    }
  }
}
function herbgarden({ m, t, f, sparkle }: Work): void {
  yard(m, 1, 1, 30, 30, (x, y) => (t >= 2 ? shade(0xcfc4a6, (x % 4 === 0 || (y + (x >> 2) * 2) % 4 === 0 ? 0.86 : 1) * (0.96 + hash3(x, y, 0) * 0.08)) : shade(0xb99a6b, 0.92 + hash3(x, y, 1) * 0.16)), 1);
  const bedC = pick(t, 0x9a6a3c, 0xb07a44, 0xb7b1a2, 0xd9d2c0);
  herbBed(m, 2, 17, 8, 12, 0, bedC); herbBed(m, 12, 21, 8, 9, 1, bedC); herbBed(m, 22, 21, 8, 9, 3, bedC); herbBed(m, 22, 10, 8, 9, 2, bedC);
  // Gartenhaus / Gewächshaus
  if (t < 2) {
    const r = { x: 3, y: 3, w: pick(t, 10, 13, 0, 0), d: 10 }, h = pick(t, 8, 10, 0, 0);
    house(m, { ...r, h, axis: 'x', steep: 0.95, wall: t === 0 ? MAT.planks(0xb88a58) : MAT.timber(0xf0e4c8, 0x6b4226, 6, 0, 10), gable: MAT.planks(0xc09058), roof: t === 0 ? MAT.thatch(0xb9b45a) : MAT.shingles(0x5f9a6a), ridge: t === 0 ? 0x8c8a3c : 0x3f6e4c, trim: t ? 0xe8d5aa : undefined, corner: COL.darkWood });
    door(m, r, '+y', 2, 0, 4, 6, 0x5f9a6a); win(m, r, '+x', 3, 3, 3, 3); win(m, r, '-y', 3, 3, 3, 3);
    if (t === 1) win(m, r, '+y', 9, 3, 2, 3, { box: true });
    for (let i = 0; i < 4; i++) m.box(r.x + r.w, r.y + 2 + i * 2, h - 3, 1, 1, 2, [0x8f6bd6, 0x6fae4a, 0xe2a83c, 0x6fae4a][i]!);
  } else {
    // Glashaus mit Eisenrippen
    const r = { x: 3, y: 3, w: 17, d: 12 }, h = pick(t, 0, 0, 10, 12), rib = t === 3 ? 0xf6f0e0 : 0x4d8a72;
    m.box(r.x, r.y, 0, r.w, r.d, 3, MAT.stone(0xc3bfb2));
    const glass: Paint = (x, y, z) => ((x - r.x) % 4 === 0 && (y - r.y) % 4 === 0 ? rib : (x + y + z) % 9 === 0 ? 0xeafcff : hash3(x >> 2, y >> 2, z >> 2) > 0.62 ? 0x8fd6a8 : 0xa9e4e4);
    m.box(r.x, r.y, 3, r.w, r.d, h - 3, (x, y, z) => ((y === r.y + r.d - 1 || y === r.y ? (x - r.x) % 4 === 0 : (y - r.y) % 4 === 0) || z === 3 || z === h - 1 ? rib : z < 6 && hash3(x, y, z) > 0.35 ? 0x5fae62 : glass(x, y, z)));
    roof(m, { x: r.x, y: r.y, w: r.w, d: r.d }, h - 1, 'x', 0.8, (x, y, z) => ((x - r.x) % 4 === 0 ? rib : glass(x, y + 1, z)), (x, y, z) => ((y - r.y) % 4 === 0 ? rib : glass(x, y, z)), rib, rib);
    m.panel('+y', r.y + r.d - 1, r.x + 6, 0, 5, 9, rib); m.panel('+y', r.y + r.d - 1, r.x + 7, 0, 3, 8, 0xffe9a8 | GLOW); m.panel('+x', r.x + r.w - 1, r.y + 5, 5, 3, 4, 0xffe9a8 | GLOW);
    if (t === 3) {
      const cx = r.x + 8, cy = r.y + 6;
      m.cylinder(cx, cy, h + 1, 5, 6, (x, y) => ((x + y) % 3 === 0 ? rib : 0xa9e4e4));
      m.ellipsoid(cx, cy, h + 7, 5.3, 5.3, 5.5, (x, y, z) => ((x === cx || y === cy || z === h + 7 ? rib : (x + y + z) % 7 === 0 ? 0xf2fdff : 0x9fe0dc)));
      m.box(cx, cy, h + 13, 1, 1, 4, COL.gold); m.box(cx - 1, cy, h + 14, 3, 1, 1, COL.gold);
    }
  }
  // Bienenkörbe, Rankbogen, Kessel
  const hive = (x: number, y: number) => { m.box(x - 1, y - 1, 1, 4, 4, 2, 0x8a5a32); m.ellipsoid(x + 0.5, y + 0.5, 3, 2, 2, 4, (_a, _b, k) => (k % 2 ? 0xe4b24a : 0xc48f34)); m.set(x + 1, y + 3, 3, DARK); m.set(x + 1, y + 2, 4, DARK); };
  hive(26, 4);
  m.set(29 + [0, 1, 1, 0][f]!, 7, 8 + [0, 1, 2, 1][f]!, 0xffd24a); m.set(24 + [1, 0, 0, 1][f]!, 8, 7 + [1, 2, 0, 0][f]!, 0xffd24a);
  if (t >= 1) {
    // Rosenbogen am Eingang
    const y = 16, x = 12, H = pick(t, 0, 10, 12, 13);
    for (const o of [0, 7]) m.box(x + o, y, 0, 1, 2, H - 2, MAT.leaves(0x4f9a48));
    m.box(x + 1, y, H - 2, 6, 2, 2, MAT.leaves(0x4f9a48)); m.box(x + 1, y, H - 3, 1, 2, 1, 0x4f9a48); m.box(x + 6, y, H - 3, 1, 2, 1, 0x4f9a48);
    for (let i = 0; i < 26; i++) { const a = Math.floor(hash3(i, 1, 1) * 8), top = a > 0 && a < 7; m.set(x + a, y + 2, top ? H - 1 - (i % 2) : Math.floor(hash3(i, 2, 2) * (H - 2)), i % 3 ? 0xf27a9a : 0xffe0ea); }
    for (const o of [0, 7]) for (let k = 1; k < H - 2; k++) if (hash3(o, k, 5) > 0.5) m.set(x + o, y + 1, k, k % 2 ? 0xf27a9a : 0xffe0ea);
  }
  if (t >= 1) bush(m, 29, 19, 1, 1, 0x4f9a48);
  sparkle.push([26, 26, 7]); if (t >= 2) sparkle.push([11, 9, 22]);
}

export const PRODUCTION_MODELS: ModelRegistry = {
  lumberjack: defineWork({ size: [2, 2], h: 48, frames: 6, fps: 4, fx: ['smoke'], draw: lumberjack }),
  quarry: defineWork({ size: [2, 2], h: 46, frames: 8, fps: 4, draw: quarry }),
  claypit: defineWork({ size: [2, 2], h: 30, frames: 8, fps: 4, fx: ['smoke'], draw: claypit }),
  well: defineWork({ size: [1, 1], h: 32, frames: 8, fps: 5, draw: well }),
  farm: defineWork({ size: [3, 2], h: 42, frames: 4, fps: 3, draw: farm }),
  hunter: defineWork({ size: [2, 2], h: 48, frames: 4, fps: 5, fx: ['smoke', 'sparks'], draw: hunter }),
  fisher: defineWork({ size: [2, 2], h: 48, frames: 4, fps: 4, fx: ['smoke'], draw: fisher }),
  livestock: defineWork({ size: [3, 2], h: 40, frames: 4, fps: 1.5, fx: ['smoke'], draw: livestock }),
  mine: defineWork({ size: [2, 2], h: 56, frames: 8, fps: 5, fx: ['smoke', 'sparkle'], draw: mine }),
  herbgarden: defineWork({ size: [2, 2], h: 34, frames: 4, fps: 4, fx: ['sparkle'], draw: herbgarden }),
};
