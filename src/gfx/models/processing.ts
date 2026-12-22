/** Modelle der Verarbeitungsbetriebe. */
import { COL, GLOW, MAT, hash3, mix, shade, type Paint, type RGB, type Voxels } from '../voxel';
import {
  DARK, GL, awning, banner, barrel, blocks, bush, cart, chimney, crate, defineWork, door, dormer, flag, flowers, hangLamp, heap, hideFrame, house,
  lamp, log, logPile, ore, pick, pixels, planks, sack, sample, vat, wheel, win, yard, type Rect, type Work,
} from './parts-work';
import type { ModelRegistry } from './types';

const DIRT = MAT.soil(0xa98a62);
const TAU = Math.PI * 2;
/** Gepflasterter Hof; mit steigender Stufe heller und regelmäßiger. */
const cobble = (c: RGB): Paint => (x, y, z) => shade(c, ((x + (y >> 1)) % 3 === 0 || y % 2 === 0 ? 0.9 : 1.04) * (0.94 + hash3(x >> 1, y >> 1, z) * 0.12));
const court = (m: Voxels, t: number, x = 1, y = 1, w = 30, d = 30): void => yard(m, x, y, w, d, t === 0 ? DIRT : cobble([0, 0xb3a184, 0xb0a998, 0xbdb7a8][t]!), t >= 2 ? 1 : 1.8);
/** Glühende Fläche mit wanderndem Pulsieren. */
const pulse = (phase: number): Paint => (x, y, z) => {
  const v = hash3(x, y, z) + Math.sin((phase + hash3(z, x, y)) * TAU) * 0.32;
  return v > 0.78 ? GL.white : v > 0.42 ? GL.hot : v > 0.1 ? GL.ember : GL.red;
};

// ───────────────────────────── Sägewerk ─────────────────────────────

function sawmill({ m, t, f, phase, smoke }: Work): void {
  yard(m, 1, 1, 30, 30, (x, y, z) => (hash3(x, y, z) > 0.86 ? 0xe6c78c : sample(DIRT, x, y, z)), 1.8);
  const roofC = pick(t, 0, 0xb8793f, 0xb06a38, 0xa85c36), h = pick(t, 10, 11, 13, 15), r: Rect = { x: 3, y: 3, w: 26, d: 11 }, split = 16;
  const wall = pick<Paint>(t, MAT.planks(0xb88a58), MAT.planks(0xc09058), MAT.planks(0xcc9c62), MAT.planks(0xd2a468));
  house(m, { ...r, h, axis: 'x', steep: pick(t, 0.75, 0.85, 0.95, 1), wall, gable: MAT.planks(0xa8743f), roof: t === 0 ? MAT.thatch() : MAT.shingles(roofC), base: t >= 1 ? MAT.stone() : undefined, baseH: 3, ridge: t === 0 ? 0xa87f3a : shade(roofC, 0.65), trim: t === 0 ? undefined : 0xe8c890, corner: COL.darkWood });
  // Offene Sägehalle rechts
  m.carve(split, r.y + 1, 0, r.x + r.w - split, r.d - 1, h - 1);
  m.box(split, r.y + 1, 0, r.x + r.w - split, r.d - 1, 1, 0xcfae78);
  for (const [x, y] of [[r.x + r.w - 1, r.y + r.d - 1], [r.x + r.w - 1, r.y + 1], [split + 5, r.y + r.d - 1]] as const) m.box(x, y, 0, 1, 1, h, COL.darkWood);
  m.box(split, r.y + r.d - 1, h - 2, r.x + r.w - split, 1, 2, COL.darkWood); m.box(r.x + r.w - 1, r.y + 1, h - 2, 1, r.d - 1, 2, COL.darkWood);
  // Sägetisch: Blatt und wandernder Stamm
  const push = Math.round(Math.sin(phase * TAU) * 2);
  m.box(split + 1, 9, 1, 12, 4, 2, 0x8a5a32);
  log(m, split + 2 + push, 9, 3, 8, 'x');
  const bx = split + 7;
  for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) {
    const q = Math.hypot(i, k);
    if (q > 4.3) continue;
    const tooth = Math.floor(((Math.atan2(k, i) / TAU + 1) * 8 + phase * 2) % 2);
    if (q > 3.4 && tooth) continue;
    m.set(bx + i, 13, 5 + k, q < 1 ? 0x59636f : q > 3 ? 0xf0f5f8 : 0xc3ced8);
  }
  // Fenster und Tür
  win(m, r, '-x', 4, 5, 3, 3); door(m, r, '-y', 4, 0, 4, 7); win(m, r, '-y', 14, 5, 3, 3);
  if (t >= 2) {
    // Lichtband auf dem First
    const q: Rect = { x: r.x + 6, y: r.y + 3, w: 15, d: 5 }, z = h + pick(t, 0, 0, 3, 4);
    house(m, { ...q, z, h: 5, axis: 'x', steep: 0.9, wall: 0xe0bd86, roof: MAT.shingles(roofC), ridge: shade(roofC, 0.65), trim: 0xe8c890, corner: COL.darkWood });
    for (const f of ['+y', '-y'] as const) for (const x of [2, 6, 10]) win(m, q, f, x, z + 2, 2, 2);
  }
  if (t >= 1) smoke.push(chimney(m, r.x + 1, r.y + 2, h, 3, h + pick(t, 0, 9, 11, 13), MAT.stone(0xb0aaa0)));
  // Wasserrad im gemauerten Gerinne
  const cx = 10, cz = 9, R = 7.5;
  m.box(1, 14, 0, 19, 7, 4, MAT.stone(t >= 2 ? 0xb4b0a6 : 0x9b9a93)); m.carve(2, 15, 1, 17, 5, 3); m.box(2, 15, 0, 17, 5, 2, (x, y) => ((x * 2 + y + f) % 7 === 0 ? 0xd9f1fb : sample(MAT.water(0x4a9fd0), x, y, 1)));
  const a = (phase * TAU) / 6, rimC = pick(t, 0xb07a48, 0xb8824c, 0xc08a52, 0xd09a58);
  for (let s = 0; s < 6; s++) for (const q of [R - 0.5, R + 0.8]) {
    const w = a + (s * TAU) / 6;
    m.box(cx + Math.round(Math.cos(w) * q), 15, cz + Math.round(Math.sin(w) * q), 1, 4, 1, 0xe0b06c);
  }
  // Dunkler Radkörper hinten, heller Kranz mit Speichen vorn
  for (let k = -7; k <= 7; k++) for (let i = -7; i <= 7; i++) if (Math.hypot(i, k) <= R - 0.4) m.set(cx + i, 16, cz + k, 0x4c3327);
  wheel(m, cx, 18, cz, R, 'y', a, 6, rimC, shade(rimC, 1.12));
  for (let k = -6; k <= 6; k++) for (let i = -6; i <= 6; i++) { const q = Math.hypot(i, k); if (q <= R - 1 && q > R - 2) m.set(cx + i, 18, cz + k, shade(rimC, 0.8)); }
  m.box(cx, 14, cz, 1, 6, 1, 0x59636f);
  if (t >= 2) {
    // Zulaufrinne über dem Rad
    m.box(1, 15, cz + 9, 9, 4, 1, 0x8a5a32); m.box(1, 15, cz + 10, 9, 1, 1, 0xb98149); m.box(1, 18, cz + 10, 9, 1, 1, 0xb98149); m.box(1, 16, cz + 10, 9, 2, 1, MAT.water(0x5fb6e6));
    m.box(1, 15, 4, 1, 1, cz + 5, 0x7c5330); m.box(1, 18, 4, 1, 1, cz + 5, 0x7c5330);
    m.box(10, 16, cz + 6 + (f % 2), 1, 2, 5, 0xa8dcf5);
  }
  // Holzlager
  logPile(m, 2, 22, 1, 8, 'y', pick(t, 2, 3, 3, 4), pick(t, 1, 2, 2, 3));
  planks(m, 21, 19, 1, 9, 5, pick(t, 3, 6, 9, 9), 0xe8bb78);
  if (t >= 1) planks(m, 19, 26, 1, 9, 4, pick(t, 0, 2, 3, 6), 0xdcaa66);
  if (t === 3) { flag(m, r.x + r.w - 4, r.y + 5, h + 5, 9, 0xc99255, phase, COL.cream); lamp(m, 17, 29, 1, 9); }
}

// ───────────────────────────── Steinmetz ─────────────────────────────

function stonemason({ m, t, phase, smoke, sparks }: Work): void {
  court(m, t);
  const slate = pick(t, 0, 0x7f8b98, 0x66788c, 0x5a6f8a);
  const r: Rect = { x: 14, y: 3, w: pick(t, 13, 14, 15, 15), d: pick(t, 10, 11, 12, 12) }, h = pick(t, 8, 10, 12, 18);
  house(m, { ...r, h, axis: 'x', steep: 0.9, wall: t === 0 ? MAT.planks(0xa8865e) : MAT.stone(pick(t, 0, 0xb5b0a4, 0xc3bfb2, 0xd6d0c0)), gable: t === 0 ? undefined : MAT.planks(0xb08a5e), roof: t === 0 ? MAT.thatch(0xc4a565) : MAT.shingles(slate), ridge: t === 0 ? 0x9a7d44 : shade(slate, 0.65), trim: t === 0 ? undefined : 0xe4dccb, corner: t === 0 ? COL.darkWood : 0x8f8b84 });
  door(m, r, '+y', 2, 0, 4, 7, 0x8a5a32, 0x6f6e73); win(m, r, '+y', 9, 3, 3, 3, { frame: 0x6f6e73 }); win(m, r, '+x', 4, 3, 3, 3, { frame: 0x6f6e73 }); win(m, r, '-y', 5, 3, 3, 3, { frame: 0x6f6e73 });
  if (t === 3) { m.box(r.x - 1, r.y - 1, 10, r.w + 2, r.d + 2, 1, 0xefe9da); win(m, r, '+y', 3, 13, 2, 3, { arch: true }); win(m, r, '+y', 9, 13, 3, 3, { arch: true }); win(m, r, '+x', 4, 13, 3, 3, { arch: true }); banner(m, r, '+x', 9, 6, 7, 0x5a6f8a); }
  if (t === 2) dormer(m, r.x + 5, r.y + r.d - 1, h, '+y', 5, 0xc3bfb2, MAT.shingles(slate));
  // Flaschenofen
  const kx = 8, ky = 9, H = pick(t, 16, 21, 26, 32), brick = MAT.bricks(pick(t, 0xb86a4a, 0xb4583c, 0xb4583c, 0xbb5a3e));
  for (let k = 0; k < H; k++) {
    const u = k / H, rad = u < 0.45 ? 5.8 : u < 0.78 ? 5.8 - ((u - 0.45) / 0.33) * 3.4 : 2.3;
    m.cylinder(kx, ky, k, rad, 1, t >= 1 && (k === Math.floor(H * 0.45) || k === H - 2) ? 0xd9d2c2 : brick);
  }
  m.box(kx, ky, H - 1, 1, 1, 1, GL.ember); smoke.push([kx + 0.5, ky + 0.5, H + 1]);
  m.box(kx - 3, ky + 5, 0, 7, 2, 7, MAT.stone(0x9b9a93)); m.box(kx - 1, ky + 6, 0, 3, 1, 5, pulse(phase)); m.box(kx - 2, ky + 6, 0, 5, 1, 4, pulse(phase)); m.box(kx - 3, ky + 7, 0, 7, 1, 1, 0x7a4a3a);
  sparks.push([kx, ky + 7, 5]);
  // Ziegel- und Quaderstapel
  blocks(m, 2, 20, 1, 8, 5, pick(t, 4, 6, 8, 10), 0xd0653f, 3, 2); if (t >= 1) blocks(m, 3, 26, 1, 7, 4, pick(t, 0, 4, 6, 6), 0xc95c3a, 3, 2);
  blocks(m, 24, 18, 1, 6, 6, pick(t, 3, 6, 6, 6), 0xd6d2c6, 5, 3);
  // Werkstück mit Meißel
  const wx = 15, wy = 22;
  m.box(wx, wy, 1, 7, 6, 2, 0x8a5a32);
  if (t < 2) { m.box(wx + 1, wy + 1, 3, 5, 4, 5, (x, y, z) => shade(0xe4dfd2, hash3(x, y, z) > 0.8 ? 0.88 : 1)); m.carve(wx + 4, wy + 3, 6, 2, 2, 2); }
  else {
    // Statue im Entstehen bzw. vollendet
    const c = 0xf0ebdf, x = wx + 3, y = wy + 3;
    m.box(x - 2, y - 2, 3, 5, 5, 2, 0xd9d2c2); m.cylinder(x, y, 5, 1.5, 5, (a, b) => shade(c, (a + b) % 2 ? 0.9 : 1.02)); m.box(x - 1, y - 1, 10, 3, 3, 2, c); m.box(x - 2, y, 8, 1, 1, 4, c); m.box(x + 2, y, 9, 1, 1, 5, c); m.box(x, y, 12, 1, 1, 1, c); m.box(x - 1, y - 1, 13, 3, 3, 3, c);
    if (t === 3) { m.box(x + 2, y, 14, 1, 1, 3, COL.gold); m.box(x - 1, y - 1, 16, 3, 3, 1, COL.gold); }
  }
  m.line(wx + 7, wy + 6, 1, wx + 9, wy + 4, 5, 0xd9a766); m.box(wx + 8, wy + 4, 5, 3, 2, 2, 0x7d8794);
  if (t >= 1) for (const [x, y] of [[13, 27], [22, 28], [24, 26]] as const) m.box(x, y, 1, 2, 1, 1, 0xe4dfd2);
  if (t === 3) { for (const x of [25, 29]) { m.box(x - 1, 26, 1, 3, 3, 1, 0xe9e3d5); m.box(x, 27, 2, 1, 1, 9, 0xf6f1e6); m.box(x - 1, 26, 11, 3, 3, 1, 0xe9e3d5); } m.box(24, 26, 12, 7, 3, 1, 0xf6f1e6); }
}

// ───────────────────────────── Mühle ─────────────────────────────

function mill({ m, t, phase }: Work): void {
  yard(m, 2, 2, 28, 28, (x, y, z) => (t === 0 ? sample(DIRT, x, y, z) : hash3(x >> 1, y >> 1, 2) > 0.5 ? 0x8ab356 : sample(cobble(0xbfb08e), x, y, z)), 1.8);
  const cx = 15, cy = 12, H = pick(t, 24, 28, 32, 36), r0 = pick(t, 7.5, 8, 8.6, 9), r1 = pick(t, 6, 6, 6.4, 6.6);
  const low = pick(t, 4, 9, 10, 12);
  const plank = MAT.planks(0xc09058), white = MAT.plaster(0xf3ead2), stone = MAT.stone(0xaba69a);
  for (let k = 0; k < H; k++) {
    const rad = r0 + (r1 - r0) * (k / H);
    const p: Paint = k < low ? stone : t < 2 ? plank : k === low || k === H - 1 ? 0x7c5330 : white;
    m.cylinder(cx, cy, k, rad, 1, p);
  }
  const roofC = pick(t, 0, 0x9a5a3a, 0xc0503c, 0xc0453a);
  // Haube
  if (t === 0) m.cone(cx, cy, H, 7.4, 9, MAT.thatch()); else {
    m.cylinder(cx, cy, H - 1, r1 + 1, 1, 0x7c5330);
    for (let k = 0; k < 11; k++) m.cylinder(cx, cy, H + k, (r1 + 1) * Math.sqrt(Math.max(0, 1 - (k / 11) ** 1.7)), 1, MAT.shingles(roofC));
    m.box(cx, cy, H + 11, 1, 1, pick(t, 0, 2, 3, 4), t === 3 ? COL.gold : 0x59636f); if (t === 3) m.box(cx - 1, cy, H + 13, 3, 1, 1, COL.gold);
  }
  // Tür, Fenster, Galerie
  const wallR = (k: number) => Math.round(r0 + (r1 - r0) * (k / H));
  const col = (k: number): Rect => { const q = wallR(k); return { x: cx - q, y: cy - q, w: q * 2 + 1, d: q * 2 + 1 }; };
  for (const f of ['+y', '-y'] as const) door(m, col(3), f, wallR(3) - 2, 0, 4, 7, t >= 2 ? 0xc0503c : 0x9a6a3c);
  for (const f of ['+x', '-x'] as const) { win(m, col(4), f, wallR(4) - 1, 4, 2, 3); const v = Math.max(low, 7) + 4; win(m, col(v), f, wallR(v) - 1, v, 2, 4, { shutters: t >= 2 ? 0xc0503c : undefined }); }
  const up = Math.max(low, 9) + 4;
  for (const f of ['+y', '-y'] as const) win(m, col(up), f, wallR(up) - 1, up, 2, 3);
  if (t >= 1) {
    const g = r0 + 2.4;
    m.cylinder(cx, cy, low, g, 1, (x, y) => shade(0xc99a66, (x + y) % 2 ? 0.92 : 1.05));
    for (let i = 0; i < 72; i++) { const a = (i * TAU) / 72, x = cx + Math.cos(a) * g, y = cy + Math.sin(a) * g; m.box(Math.round(x), Math.round(y), low + 3, 1, 1, 1, t >= 2 ? 0xf3e9d2 : 0x9a6a3c); if (i % 9 === 0) m.box(Math.round(x), Math.round(y), low + 1, 1, 1, 2, t >= 2 ? 0xf3e9d2 : 0x7c5330); }
  }
  // Speicherhaus (volle Säcke)
  if (t >= 2) {
    const s: Rect = { x: 21, y: 17, w: 9, d: pick(t, 0, 0, 9, 11) }, sh = pick(t, 0, 0, 7, 9);
    house(m, { ...s, h: sh, axis: 'y', steep: 1, wall: MAT.timber(0xf3ead2, 0x7c5330, 4, 0, 8), gable: MAT.planks(0xc09058), roof: MAT.shingles(roofC), ridge: shade(roofC, 0.65), trim: 0xf3ead2, base: stone, baseH: 2 });
    door(m, s, '+y', 3, 0, 3, 5, 0x9a6a3c); win(m, s, '+x', 3, 3, 3, 3);
  }
  // Flügel in der x-z-Ebene vor der +y-Seite
  const zc = H + 2, y = cy + Math.ceil(r1) + 3, R = pick(t, 13, 14, 14, 14.5), a0 = (phase * TAU) / 4;
  m.box(cx, cy, zc, 1, y - cy + 2, 1, 0x6b4226); m.box(cx - 1, y - 1, zc - 1, 3, 1, 3, 0x59636f);
  const cloth = pick<[RGB, RGB]>(t, [0xe8dcc0, 0xe8dcc0], [0xf3ead2, 0xf3ead2], [0xf8f2e2, 0xf8f2e2], [0xfaf5e8, 0xd9584a]);
  for (let s = 0; s < 4; s++) {
    const a = a0 + (s * TAU) / 4 + 0.35, c = Math.cos(a), n = Math.sin(a);
    for (let q = 3.5; q <= R; q += 0.5) for (let w = 0; w <= 4.5; w += 0.5) {
      const tone = Math.floor(q - 3.5) % 4 === 3 ? 0.82 : 1;
      if (cx + c * q - n * w >= 0.5) m.set(cx + c * q - n * w, y, zc + n * q + c * w, shade(cloth[s % 2]!, tone));
    }
  }
  for (let s = 0; s < 4; s++) { const a = a0 + (s * TAU) / 4 + 0.35; m.line(cx, y + 1, zc, cx + Math.cos(a) * R, y + 1, zc + Math.sin(a) * R, 0x7c4a28); }
  m.box(cx, y + 1, zc, 1, 2, 1, t === 3 ? COL.gold : 0x59636f);
  // Mehl- und Kornsäcke, Mühlstein
  sack(m, 2, 20, 1); sack(m, 7, 21, 1); if (t >= 1) sack(m, 4, 25, 1);
  if (t >= 1) cart(m, 11, 25, 1, 0xa8743f, 0xf0e2bd); else sack(m, 13, 25, 1);
  for (let k = 0; k < 7; k++) for (let i = -3; i <= 3; i++) if (Math.hypot(i, k - 3) < 3.6 && t < 2) m.box(24 + i, 21, 1 + k, 1, 2, 1, Math.hypot(i, k - 3) < 1 ? DARK : 0xb8b3a8);
  if (t === 3) flowers(m, 2, 28, 0, 7, 2, [0xf2d75c, 0xe2574c, 0xf4f0ff]);
}

// ───────────────────────────── Bäckerei ─────────────────────────────

const PRETZEL = ['..bbb.bbb..', '.b...b...b.', 'b...b.b...b', 'b..b...b..b', 'b.b.....b.b', '.b.......b.', '..bb...bb..', '....bbb....'] as const;
function loaves(m: Voxels, x: number, y: number, z: number, w: number, d: number): void {
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) m.set(x + i, y + j, z, i % 3 === 2 ? 0x8f5a2c : hash3(x + i, y + j, 1) > 0.6 ? 0xf0c070 : 0xd98f43);
}
function bakery({ m, t, phase, smoke, sparks }: Work): void {
  court(m, t);
  const orange = pick(t, 0, 0xd98b3e, 0xd98035, 0xd9772f), r: Rect = { x: 12, y: 3, w: pick(t, 14, 15, 17, 17), d: pick(t, 11, 12, 13, 13) }, h = pick(t, 9, 11, 13, 20);
  const wall: Paint = t === 0 ? MAT.plaster(0xe9d3a6) : t < 3 ? MAT.timber(0xf6e6c2, 0x8a5230, 8, 1, 10) : MAT.timber(0xfaedd0, 0x8a4a2c, 8, 1, 10);
  const top = house(m, { ...r, h, axis: 'x', steep: 0.95, wall, gable: t === 0 ? 0xdfc695 : wall, roof: t === 0 ? MAT.thatch(0xd9ab55) : MAT.shingles(orange), base: MAT.stone(0xb5a68f), baseH: 2, ridge: t === 0 ? 0xa87f3a : shade(orange, 0.65), trim: t === 0 ? 0xb98a42 : 0xf8e9c6, corner: 0x7a4a2c });
  const o = r.w - 13;
  door(m, r, '+y', o + 1, 0, 4, 7, 0xa8542f); win(m, r, '+y', o + 7, 3, 4, 3);
  win(m, r, '+x', 4, 4, 4, 3, { box: t >= 1 }); win(m, r, '-y', 5, 4, 3, 3); win(m, r, '-x', 4, 4, 3, 3);
  if (t >= 1) { awning(m, r, '+y', o + 6, 9, 7, 4, 0xd9483b, 0xfaf1dc); m.box(r.x + o + 6, r.y + r.d + 1, 1, 7, 3, 3, 0xa8743f); loaves(m, r.x + o + 6, r.y + r.d + 1, 4, 7, 3); }
  else { m.box(r.x + o + 7, r.y + r.d + 1, 0, 5, 2, 3, 0xa8743f); loaves(m, r.x + o + 7, r.y + r.d + 1, 3, 5, 2); }
  if (t === 2) dormer(m, r.x + 9, r.y + r.d - 1, h, '+y', 6, 0xf6e6c2, MAT.shingles(orange));
  if (t === 3) { win(m, r, '+y', 3, 14, 3, 3, { box: true }); win(m, r, '+y', 10, 14, 3, 3, { box: true }); win(m, r, '+x', 5, 14, 3, 3, { box: true }); win(m, r, '-y', 6, 14, 3, 3); }
  // Lehmkuppelofen
  const kx = 7, ky = 13, R = pick(t, 5, 5.4, 5.8, 5.8), clay = pick<Paint>(t, MAT.plaster(0xd98f5e), MAT.plaster(0xe0a070), MAT.bricks(0xc9704a), MAT.bricks(0xc9704a));
  m.box(kx - 5, ky - 6, 0, 11, 12, 4, MAT.stone(0xa89c8c)); m.ellipsoid(kx, ky, 4, R, R, pick(t, 8, 9, 10, 10), clay);
  m.box(kx - 3, ky + 4, 4, 7, 2, 6, 0x8f5a42); m.box(kx - 2, ky + 5, 4, 5, 1, 4, pulse(phase)); m.box(kx - 1, ky + 5, 8, 3, 1, 1, GL.ember); m.box(kx - 3, ky + 6, 3, 7, 2, 1, 0xc3b8a4); loaves(m, kx - 2, ky + 7, 4, 3, 1);
  smoke.push(chimney(m, kx - 1, ky - 4, 8, 3, top + pick(t, 2, 3, 3, 3), t >= 2 ? MAT.bricks() : MAT.stone(0xb0a08c))); sparks.push([kx, ky + 6, 8]);
  // Große Brezel auf dem First
  const py = r.y + Math.floor(r.d / 2), px = r.x + Math.floor(r.w / 2) - 5;
  m.box(px + 5, py, top, 1, 1, 2, 0x6b4226);
  pixels(m, '+y', py, px, top + 1, PRETZEL, { b: t === 3 ? 0xf2b545 : 0xc9742e });
  // Mehl, Körbe, Brennholz
  sack(m, 2, 22, 1, 0xf3ead2); if (t >= 1) sack(m, 7, 24, 1, 0xf3ead2);
  if (t >= 1) crate(m, 24, 22, 1, 6, 3, 0xc99255, 0xe0a050); if (t >= 2) crate(m, 19, 26, 1, 5, 3, 0xc99255, 0xd98f43);
  if (t === 0) { logPile(m, 3, 27, 1, 7, 'x', 1, 1); crate(m, 24, 21, 1, 5, 3, 0xc99255, 0xe0a050); }
  if (t >= 2) { bush(m, 28, 28, 1, 1.6, 0x5a9a48); lamp(m, 25, 29, 1, 9); }
  if (t === 3) { flowers(m, 3, 27, 1, 7, 3, [0xffd24a, 0xf27a5a, 0xfff4e0]);  }
}

// ───────────────────────────── Schmelzofen ─────────────────────────────

const brick = (c: RGB): Paint => MAT.bricks(c, 0xb08a78);
function smelter({ m, t, phase, smoke, sparks }: Work): void {
  court(m, t);
  const metal = pick<RGB>(t, 0xd98a4a, 0xa9b6c2, 0xd5dde4, 0xffcf52);
  const stack = (cx: number, cy: number, base: number, H: number, c: RGB): void => {
    for (let k = 0; k < H; k++) {
      const u = k / H, w = Math.round(2 * (u < 0.3 ? base : base - ((u - 0.3) / 0.7) * (base - 3.6)) + 1), o = w >> 1;
      const band = t >= 1 && k > 6 && k % 10 === 9;
      m.box(cx - o, cy - o, k, w, w, 1, band ? 0x59636f : brick(c));
      for (const [i, j] of [[0, 0], [w - 1, 0], [0, w - 1], [w - 1, w - 1]] as const) m.clear(cx - o + i, cy - o + j, k);
    }
    m.box(cx - 4, cy - 4, H - 2, 9, 9, 3, t >= 2 ? 0x59636f : 0x7a4a3a); m.box(cx - 3, cy - 3, H, 7, 7, 1, pulse(phase));
    m.box(cx, cy, H + 1, 1, 1, 1 + Math.round(1 + Math.sin(phase * TAU)), GL.hot); m.set(cx - 1, cy + 1, H + 1, GL.ember); m.set(cx + 1, cy, H + 1, GL.ember);
    smoke.push([cx + 0.5, cy + 0.5, H + 4]);
  };
  const H = pick(t, 24, 30, 36, 42), cx = 11, cy = 10, b = pick(t, 7, 7, 8, 8);
  // Gebläsehaus
  const r: Rect = { x: 18, y: 3, w: 11, d: pick(t, 10, 11, 12, 12) }, h = pick(t, 7, 9, 11, 13), roofC = pick(t, 0x8a6a4a, 0x6a5a5e, 0x55555f, 0x4c4f5c);
  house(m, { ...r, h, axis: 'y', steep: 0.8, wall: t === 0 ? MAT.planks(0x9a6a3c) : MAT.stone(0xa39c94), gable: t === 0 ? undefined : brick(0xa8553c), roof: MAT.shingles(roofC), ridge: shade(roofC, 0.65), trim: t === 0 ? 0xc99255 : 0xb98a62, corner: 0x5a4238 });
  door(m, r, '+y', 4, 0, 4, 6, 0x7a4a3a, 0x4f4a50); win(m, r, '+x', 3, 3, 4, 3, { frame: 0x4f4a50 }); win(m, r, '-y', 4, 3, 3, 3, { frame: 0x4f4a50 });
  stack(cx, cy, b, H, pick(t, 0xb0654a, 0xb0553c, 0xa84c38, 0xa84c38));
  if (t === 3) stack(24, 8, 4, 30, 0xb0553c);
  // Abstich: glühendes Maul und Rinne
  const my = cy + b;
  m.box(cx - 4, my, 0, 9, 3, 9, MAT.stone(0x8c8684)); m.box(cx - 3, my + 2, 9, 7, 1, 1, 0x8c8684);
  m.box(cx - 2, my + 2, 1, 5, 1, 6, pulse(phase)); m.box(cx - 1, my + 2, 7, 3, 1, 1, GL.ember);
  sparks.push([cx, my + 3, 6]);
  const flow: Paint = (x, y) => { const v = (x + y + 64 - Math.floor(phase * 8)) % 8; return v === 0 ? GL.white : v < 4 ? GL.hot : GL.ember; };
  m.box(cx - 2, my + 3, 0, 5, 30 - my - 4, 2, MAT.stone(0x6f6a6c)); m.box(cx - 1, my + 3, 1, 3, 30 - my - 5, 1, flow);
  m.box(cx + 3, 24, 0, 9, 6, 2, MAT.stone(0x6f6a6c)); for (const x of [cx + 4, cx + 7]) m.box(x, 25, 1, 2, 4, 1, flow); m.box(cx + 1, 26, 1, 3, 1, 1, flow);
  if (t >= 1) { m.box(cx + 10, 25, 1, 1, 4, 1, flow); }
  // Blasebalg
  const puff = Math.round(1 + Math.sin(phase * TAU));
  m.box(1, 7, 0, 3, 7, 2, 0x7c5330); m.box(1, 7, 2, 3, 6, 2 + puff, (_x, _y, z) => (z % 2 ? 0x8a4a3a : 0xc27a52)); m.box(1, 7, 4 + puff, 3, 7, 1, 0x9a6a3c);
  // Kohle, Erz, Barren
  heap(m, 5, 24, 1, 4, pick(t, 4, 5, 6, 6), (x, y, z) => (hash3(x, y, z) > 0.86 ? 0x5a5868 : hash3(x, z, y) > 0.5 ? 0x34303f : 0x28242f));
  heap(m, 26, 20, 1, 3, pick(t, 3, 4, 4, 5), ore(0x7a6a62, metal, 0.35));
  if (t >= 1) for (let k = 0; k < pick(t, 0, 2, 3, 4); k++) for (let i = 0; i < 4 - k; i++) m.box(23 + i * 2 + k, 25 + (k % 2), 1 + k, 2, 4, 1, shade(metal, (i + k) % 2 ? 0.9 : 1.08));
  if (t >= 2) lamp(m, 30, 19, 1, 9);
}

// ───────────────────────────── Schmiede ─────────────────────────────

function anvil(m: Voxels, x: number, y: number, z: number): void {
  m.box(x, y, z, 4, 3, 3, 0x7c5330); m.box(x, y, z + 1, 4, 3, 1, 0x59636f);
  m.box(x + 1, y, z + 3, 2, 3, 1, 0x4f5866); m.box(x - 1, y, z + 4, 6, 3, 2, (_x, _y, k) => (k === z + 5 ? 0xaab6c2 : 0x5b6675)); m.box(x + 5, y + 1, z + 4, 2, 1, 2, 0x8b96a3);
}
function smithy({ m, t, f, phase, smoke, sparks }: Work): void {
  court(m, t);
  const slate = pick(t, 0, 0x4a5a74, 0x3f5273, 0x384c74), r: Rect = { x: 9, y: 3, w: pick(t, 17, 18, 20, 20), d: pick(t, 10, 11, 12, 12) }, h = pick(t, 9, 11, 13, 19);
  const wall: Paint = t === 0 ? MAT.logs(0x94643c) : t < 3 ? MAT.stone(pick(t, 0, 0x9b958f, 0xa8a29a, 0)) : (x, y, z) => (z < 11 ? sample(MAT.stone(0xa8a29a), x, y, z) : sample(MAT.timber(0xe9dfc8, 0x4a3a3a, 7, 11, 9), x, y, z));
  const top = house(m, { ...r, h, axis: 'x', steep: 0.95, wall, gable: t === 0 ? MAT.planks(0x8a5a32) : t === 3 ? wall : MAT.planks(0x7a5238), roof: t === 0 ? MAT.thatch(0xb8944c) : MAT.shingles(slate), ridge: t === 0 ? 0x8f713a : 0x2c3a56, trim: t === 0 ? undefined : 0xb98a62, corner: COL.darkWood });
  door(m, r, '+y', r.w - 6, 0, 4, 7, 0x7a4a3a, 0x3f3a44); win(m, r, '+x', 4, 4, 3, 3, { frame: 0x3f3a44 }); win(m, r, '-y', 5, 4, 3, 3, { frame: 0x3f3a44 }); win(m, r, '-x', 4, 4, 3, 3, { frame: 0x3f3a44 });
  if (t === 3) { m.box(r.x - 1, r.y - 1, 10, r.w + 2, r.d + 2, 1, 0x4a3a3a); win(m, r, '+y', 9, 13, 3, 3); win(m, r, '+y', 15, 13, 3, 3); win(m, r, '+x', 4, 13, 3, 3); banner(m, r, '+x', 9, 6, 7, 0xb5383a); }
  if (t === 2) dormer(m, r.x + 12, r.y + r.d - 1, h, '+y', 5, 0xa8a29a, MAT.shingles(slate));
  // Offene Esse mit Rauchfang vor der Wand
  const ex = 4, ey = r.y + r.d - 2, ew = 9;
  m.box(ex, ey, 0, ew, 7, 5, MAT.stone(0x8c8684)); m.box(ex + 1, ey + 1, 5, ew - 2, 5, 1, pulse(phase));
  m.box(ex + 2, ey + 2, 6, ew - 4, 3, 1, pulse(phase + 0.4)); m.box(ex + 3 + (f % 3), ey + 3, 7, 1, 1, 2, GL.hot); m.box(ex + 6 - (f % 2), ey + 2, 7, 1, 1, 1, GL.ember);
  m.box(ex + 2, ey + 6, 1, ew - 4, 1, 2, GL.ember);
  const hood = 12;
  m.box(ex, ey - 5, 5, ew, 5, hood - 4, MAT.stone(0x8c8684)); m.box(ex + 2, ey - 1, 6, ew - 4, 1, 5, 0x3a2a2c);
  for (let k = 0; k < 5; k++) m.box(ex + Math.floor(k / 1.6), ey - 5, hood + k, ew - Math.floor(k / 1.6) * 2, 8 - k, 1, MAT.stone(0x8c8684));
  smoke.push(chimney(m, ex + 2, ey - 5, hood + 4, 5, top + pick(t, 4, 5, 6, 6), t === 0 ? MAT.stone(0x9b958f) : MAT.bricks(0xa8553c)));
  sparks.push([ex + 4, ey + 3, 8]);
  // Amboss mit Werkstück und Hammer
  const ax = 21, ay = 24, hit = f % 4;
  anvil(m, ax, ay, 1); m.box(ax, ay + 1, 7, 4, 1, 1, GL.ember);
  if (hit === 1) { m.set(ax - 2, ay + 1, 9, GL.hot); m.set(ax + 1, ay + 4, 9, GL.hot); m.set(ax + 5, ay + 1, 10, GL.white); m.set(ax + 2, ay + 1, 8, GL.white); }
  sparks.push([ax + 1, ay + 1, 9]);
  // Wasserfass, Waffenständer, Kohlen
  barrel(m, 27, 18, 1, 0x8f6236, 0x5fb6e6); m.line(ax + 5, ay + 4, 1, ax + 5, ay + 4, 6, 0xd9a766); m.box(ax + 4, ay + 4, 6, 3, 1, 2, 0x8b96a3);
  const wx = 2, wy = 25, rack = pick(t, 7, 9, 11, 13);
  m.box(wx, wy, 1, 1, 1, 8, 0x7c5330); m.box(wx + rack, wy, 1, 1, 1, 8, 0x7c5330); m.box(wx, wy, 7, rack + 1, 1, 1, 0x9a6a3c); m.box(wx, wy, 3, rack + 1, 1, 1, 0x9a6a3c);
  for (let i = 0; i * 3 + 2 < rack; i++) {
    const x = wx + 2 + i * 3, blade = 0xe6eef4;
    if (i % 2 === 0) { m.box(x, wy + 1, 3, 1, 1, 9, blade); m.box(x - 1, wy + 1, 3, 3, 1, 1, COL.gold); m.box(x, wy + 1, 1, 1, 1, 2, 0x7a3a2a); }
    else { m.box(x, wy + 1, 1, 1, 1, 11, 0xd9a766); m.box(x, wy + 1, 9, 2, 1, 3, blade); }
  }
  if (t >= 2) lamp(m, 28, 27, 1, 9);
  if (t === 3) { flag(m, r.x + r.w - 5, r.y + 6, top, 9, 0xb5383a, phase); }
}

// ───────────────────────────── Weberei ─────────────────────────────

const DYES: readonly RGB[] = [0xd9483b, 0xf0b63c, 0x3f86d0, 0x57ab5a, 0xa35bc8, 0xf08aa8];
function weaver({ m, t, phase, smoke }: Work): void {
  court(m, t);
  const purple = pick(t, 0, 0x8a62a0, 0x7d529c, 0x74479c), r: Rect = { x: 3, y: 3, w: pick(t, 17, 18, 20, 21), d: pick(t, 10, 11, 11, 11) }, h = pick(t, 9, 11, 13, 20);
  const wall: Paint = t === 0 ? MAT.planks(0xc4a078) : MAT.timber(pick(t, 0, 0xf0e2cc, 0xf5e8d6, 0xf8eddf), 0x6a4458, 7, 0, 10);
  const top = house(m, { ...r, h, axis: 'x', steep: 0.95, wall, gable: wall, roof: t === 0 ? MAT.thatch(0xc8a868) : MAT.shingles(purple), base: t >= 1 ? MAT.stone(0xb3aaa6) : undefined, baseH: 2, ridge: t === 0 ? 0x9a7d44 : shade(purple, 0.65), trim: t === 0 ? undefined : 0xf0dfe8, corner: 0x5a3a4a });
  door(m, r, '+y', 2, 0, 4, 7, 0x8a62a0); win(m, r, '+y', 9, 4, 5, 3); if (t >= 2) win(m, r, '+y', 16, 4, 2, 3); win(m, r, '+x', 3, 4, 4, 3, { box: t >= 2 }); win(m, r, '-y', 5, 4, 4, 3); win(m, r, '-x', 4, 4, 3, 3);
  if (t === 2) { dormer(m, r.x + 3, r.y + r.d - 1, h, '+y', 5, 0xf5e8d6, MAT.shingles(purple)); dormer(m, r.x + 12, r.y + r.d - 1, h, '+y', 5, 0xf5e8d6, MAT.shingles(purple)); }
  if (t === 3) { for (const x of [2, 8, 14]) win(m, r, '+y', x, 13, 3, 4, { arch: true }); win(m, r, '+x', 3, 13, 4, 4, { arch: true }); dormer(m, r.x + 8, r.y + r.d - 1, h, '+y', 5, 0xf8eddf, MAT.shingles(purple)); }
  if (t >= 1) smoke.push(chimney(m, r.x + 2, r.y + 2, h, 3, top + 3, MAT.bricks(0xa8655c)));
  // Trockenleinen mit flatternden Tüchern
  const line = (y: number, x0: number, x1: number, z: number, k0: number, long: number): void => {
    m.box(x0, y, 1, 1, 1, z, 0x7c5330); m.box(x1, y, 1, 1, 1, z, 0x7c5330); m.box(x0, y, z, x1 - x0 + 1, 1, 1, 0xe3d2a8);
    let k = k0;
    for (let x = x0 + 1; x + 4 <= x1; x += 5) {
      const c = DYES[k++ % DYES.length]!;
      for (let i = 0; i < 4; i++) for (let q = 0; q < long; q++) {
        const sway = Math.round(Math.sin((phase + x * 0.07 - q * 0.09) * TAU) * (q / long) * 1.7);
        m.set(x + i, y + sway, z - q, q === long - 2 && k % 2 === 0 ? 0xfaf1dc : shade(c, i === 0 || i === 3 ? 0.9 : 1.06));
      }
    }
  };
  line(19, 2, pick(t, 13, 18, 18, 18), 10, 0, 7); if (t >= 1) line(26, 2, pick(t, 0, 13, 18, 18), 9, 3, 6);
  // Färbebottiche
  const pots: [number, number, number][] = t === 0 ? [[24, 20, 0], [20, 26, 2]] : [[24, 18, 0], [28, 23, 1], [23, 25, 2], ...(t >= 2 ? [[28, 29, 4] as [number, number, number]] : [])];
  for (const [x, y, c] of pots) vat(m, Math.min(28, x), Math.min(28, y), 1, 2.4, 4, (i, j, k) => (k === 3 ? 0x5b5f6b : shade(0xa66f3d, (i + j) % 2 ? 0.9 : 1.06)), DYES[c]!);
  // Stoffballen
  if (t >= 1) for (let i = 0; i < 3; i++) { m.box(r.x + r.w + 2, 5 + i * 3, 1, 5, 2, 3, DYES[i + 2]!); m.box(r.x + r.w + 6, 5 + i * 3, 1, 1, 2, 3, 0xfaf1dc); }
  if (t === 3) { flag(m, r.x + r.w - 4, r.y + 5, top, 9, 0xa35bc8, phase, 0xfaf1dc); lamp(m, 21, 29, 1, 9); }
}

// ───────────────────────────── Gerberei ─────────────────────────────

function tannery({ m, t, phase, smoke }: Work): void {
  court(m, t);
  const olive = pick(t, 0, 0x8f8a42, 0x7f8440, 0x76803c), r: Rect = { x: 3, y: 3, w: pick(t, 16, 18, 20, 21), d: pick(t, 9, 10, 10, 11) }, low = pick(t, 8, 9, 10, 11), h = low + pick(t, 0, 6, 7, 8);
  const wood = MAT.planks(0x94623c);
  const top = house(m, { ...r, h: t === 0 ? low : h, axis: 'x', steep: 0.9, wall: t === 0 ? wood : (x, y, z) => (z < low ? sample(MAT.stone(0xa59c8e), x, y, z) : sample(wood, x, y, z)), gable: wood, roof: t === 0 ? MAT.thatch(0xb39a54) : MAT.shingles(olive), ridge: t === 0 ? 0x86703a : shade(olive, 0.65), trim: t === 0 ? undefined : 0xd3b27a, corner: 0x5a3a28 });
  door(m, r, '+y', 2, 0, 4, 6, 0x7a4a2c); win(m, r, '+y', 10, 3, 3, 3); win(m, r, '+x', 3, 3, 3, 3); win(m, r, '-y', 5, 3, 3, 3); win(m, r, '-x', 3, 3, 3, 3);
  // Offener Trockenboden mit Häuten
  const HIDE: readonly RGB[] = [0xd99a5c, 0xb5713f, 0xe8c79a, 0x9a5a34, 0xd98048];
  if (t >= 1) {
    for (const f of ['+y', '-y'] as const) {
      const y = f === '+y' ? r.y + r.d - 1 : r.y;
      m.box(r.x + 1, y, low + 1, r.w - 2, 1, h - low - 2, 0x33222a);
      for (let x = r.x + 1, i = 0; x + 2 < r.x + r.w; x += 4, i++) { m.box(x, y, low + 1 + (i % 2), 3, 1, h - low - 2 - (i % 2), HIDE[i % 5]!); m.box(x + 3, y, low + 1, 1, 1, h - low - 2, 0x7c5330); }
      m.box(r.x, y, low, r.w, 1, 1, 0xc99255);
    }
    m.box(r.x + r.w - 1, r.y + 1, low + 1, 1, r.d - 2, h - low - 2, 0x33222a); for (let i = 0; i < 2; i++) m.box(r.x + r.w - 1, r.y + 2 + i * 4, low + 1, 1, 3, h - low - 2, HIDE[i + 1]!);
    m.box(r.x + r.w, r.y - 0, low, 1, r.d, 1, 0xc99255);
    smoke.push(chimney(m, r.x + 2, r.y + 2, h, 3, top + 3, MAT.stone(0xb0a48e)));
  }
  // Gerbgruben im Hof
  const juice: readonly RGB[] = [0x9a4f28, 0xc98a3c, 0x7a2f2a, 0xb9a24a, 0x5f7a4a, 0xa8562c];
  const n = pick(t, 3, 4, 5, 6), spots = [[6, 19], [14, 19], [6, 27], [14, 27], [22, 27], [22, 19]] as const;
  for (let i = 0; i < n; i++) {
    const [x, y] = spots[i]!;
    vat(m, x, y, 0, 3.4, 4, MAT.stone(t >= 2 ? 0xc3bcab : 0xaaa294), (a, b) => ((a * 3 + b * 5 + Math.floor(phase * 4)) % 11 === 0 ? mix(juice[i]!, 0xffffff, 0.35) : juice[i]!));
  }
  // Rührstab, der im Kreis wandert
  const a = phase * TAU; m.line(14 + Math.cos(a) * 1.5, 19 + Math.sin(a) * 1.5, 4, 14 - Math.cos(a), 19 - Math.sin(a), 11, 0xe0bf83);
  // Häute im Spannrahmen
  if (t < 2) hideFrame(m, 18, 27, 1, 'x', 0xe5a86c);
  hideFrame(m, 29, 15, 1, 'y', 0xf2c48e); if (t === 3) hideFrame(m, 28, 3, 1, 'y', 0xf2dcb4);
  if (t >= 1) barrel(m, 25, pick(t, 0, 5, 7, 10) + 5, 1);
  if (t >= 2) lamp(m, 18, 23, 1, 9);
  if (t === 3) flag(m, r.x + r.w - 4, r.y + 5, top, 9, 0xc98a3c, phase, 0x5a3a28);
}

// ───────────────────────────── Glashütte ─────────────────────────────

function bottle(m: Voxels, x: number, y: number, z: number, c: RGB): void {
  m.box(x, y, z, 2, 2, 3, (_a, _b, k) => (k === z ? shade(c, 0.8) : c)); m.set(x, y, z + 3, c); m.set(x, y, z + 4, 0xf3ead2); m.set(x + 1, y + 1, z + 2, 0xffffff);
}
function glassworks({ m, t, phase, smoke, sparks }: Work): void {
  court(m, Math.max(1, t));
  const teal = pick(t, 0x6fa39a, 0x5c9a92, 0x4f9a96, 0x44a09c), H = pick(t, 32, 39, 47, 56), cx = 11, cy = 11, R = pick(t, 8, 8.6, 9, 9.4);
  // Glashalle
  const r: Rect = { x: 17, y: 3, w: 12, d: pick(t, 12, 13, 14, 14) }, h = pick(t, 9, 11, 13, 15);
  const glassRoof: Paint = (x, y, z) => ((y - r.y) % 4 === 0 ? 0xe9f3ee : z % 5 === 0 ? 0x5c8f8a : hash3(x >> 1, y >> 1, z >> 1) > 0.7 ? 0xd2f5f5 : 0x8fd3da);
  house(m, { ...r, h, axis: 'y', steep: 1, wall: MAT.bricks(0xb8694a, 0xd9b89a), gable: MAT.bricks(0xb8694a, 0xd9b89a), roof: t >= 2 ? glassRoof : MAT.shingles(teal), ridge: t >= 2 ? 0xe9f3ee : shade(teal, 0.65), trim: 0xe9e3d0, base: MAT.stone(0xb5ada0), baseH: 2, corner: 0xd9cfb8 });
  win(m, r, '+x', 2, 4, 3, pick(t, 3, 4, 5, 6), { frame: 0xe9e3d0, arch: true }); win(m, r, '+x', 7, 4, 3, pick(t, 3, 4, 5, 6), { frame: 0xe9e3d0, arch: true });
  win(m, r, '-y', 4, 4, 3, 4, { frame: 0xe9e3d0, arch: true }); door(m, r, '+y', 4, 0, 4, 7, 0x3f8f8a, 0xe9e3d0);
  if (t >= 1) m.ellipsoid(r.x + 5.5, r.y + r.d - 1, h + 4, 2.4, 0.6, 2.4, GL.window);
  // Glaskegel
  for (let k = 0; k < H; k++) {
    const u = k / H, rad = R * (1 - 0.72 * Math.pow(u, 0.85));
    const ring = t >= 1 && (k === 12 || k === Math.floor(H * 0.62) || k === H - 3);
    m.cylinder(cx, cy, k, rad, 1, k < 2 ? MAT.stone(0xb5ada0) : ring ? 0xefe6d0 : t >= 2 && k > H - 9 ? MAT.metal(teal) : MAT.bricks(0xc06a48, 0xd9b89a));
  }
  m.cylinder(cx, cy, H - 1, 1.5, 1, pulse(phase)); smoke.push([cx + 0.5, cy + 0.5, H + 1]);
  // Zweites Arbeitsloch zur Halle, eines nach hinten
  m.box(cx + Math.round(R) - 1, cy + 3, 3, 2, 4, 6, 0x8f8b84); m.box(cx + Math.round(R), cy + 4, 3, 1, 2, 5, pulse(phase)); m.box(cx - 1, cy - Math.round(R), 3, 3, 1, 5, pulse(phase));
  const fy = cy + Math.round(R) - 1;
  m.box(cx - 3, fy, 0, 7, 3, 9, MAT.stone(0xb5ada0)); m.box(cx - 2, fy + 2, 1, 5, 1, 6, pulse(phase)); m.box(cx - 1, fy + 2, 7, 3, 1, 1, GL.hot); m.box(cx - 4, fy, 9, 9, 3, 1, 0xefe6d0);
  sparks.push([cx, fy + 3, 7]);
  // Auslage mit farbigem Glas
  const cols = [0x58c6e0, 0xe86a8a, 0x7fd66a, 0xf0b845, 0xa77bf0, 0x58c6e0], n = pick(t, 2, 3, 4, 4);
  m.box(13, 27, 1, n * 4 + 1, 3, 3, 0xa8743f); m.box(13, 27, 3, n * 4 + 1, 3, 1, 0xe0bf83);
  for (let i = 0; i < n; i++) bottle(m, 14 + i * 4, 27, 4, cols[i]!);
  // Sand und Kisten
  heap(m, 5, 24, 1, 4, pick(t, 4, 5, 5, 6), MAT.noisy(0xf2dfa8, 0.06)); m.box(5, 25, 4, 1, 1, 6, 0xd9a766);
  if (t >= 1) crate(m, 26, 19, 1, 4, 3, 0xb98149, 0x8fd3da);
  if (t >= 2) { hangLamp(m, 29, 10, 9); lamp(m, 30, 25, 1, 9); }
  if (t === 3) {
    // Buntglasrosette und Kristallspitze
    const c = [0xe86a8a, 0xf0b845, 0x58c6e0, 0x7fd66a];
    for (let k = -3; k <= 3; k++) for (let i = -3; i <= 3; i++) { const q = Math.hypot(i, k); if (q < 3.6) m.set(r.x + 6 + i, r.y + r.d, h + 3 + k, q > 2.9 ? 0xefe6d0 : q < 1 ? GL.white : c[(Math.floor(((Math.atan2(k, i) + Math.PI) / TAU) * 8) + 8) % 4]! | GLOW); }
    flag(m, 28, 5, h + 2, 11, teal, phase, 0xf3fbff);
  }
}

export const PROCESSING_MODELS: ModelRegistry = {
  sawmill: defineWork({ size: [2, 2], h: 40, frames: 8, fps: 8, fx: ['smoke'], draw: sawmill }),
  stonemason: defineWork({ size: [2, 2], h: 44, frames: 4, fps: 4, fx: ['smoke', 'sparks'], draw: stonemason }),
  mill: defineWork({ size: [2, 2], h: 58, frames: 8, fps: 8, draw: mill }),
  bakery: defineWork({ size: [2, 2], h: 48, frames: 4, fps: 4, fx: ['smoke', 'sparks'], draw: bakery }),
  smelter: defineWork({ size: [2, 2], h: 52, frames: 4, fps: 5, fx: ['smoke', 'sparks'], draw: smelter }),
  smithy: defineWork({ size: [2, 2], h: 48, frames: 4, fps: 5, fx: ['smoke', 'sparks'], draw: smithy }),
  weaver: defineWork({ size: [2, 2], h: 46, frames: 6, fps: 5, fx: ['smoke'], draw: weaver }),
  tannery: defineWork({ size: [2, 2], h: 44, frames: 6, fps: 4, fx: ['smoke'], draw: tannery }),
  glassworks: defineWork({ size: [2, 2], h: 62, frames: 4, fps: 4, fx: ['smoke', 'sparks'], draw: glassworks }),
};
