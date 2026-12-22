import type { WonderId } from '../../game/types';
import { COL, MAT, Voxels, hash3, mix, shade, type Face, type Paint, type RGB } from '../voxel';
import {
  ALL_FACES, along, ashlar, battlements, blob, body, boulder, cornice, crane, crystal, dome, door, flag, foliage, heightField, lanternPost, leafTree, noise2, paving,
  put, quoins, rock, roof, rosette, roundStone, scaffold, shell, spire, tube, wallAt, wallBanner, windowPane,
} from './parts-special';

const S = 64, C = 31, H = 134;
const canvas = (): Voxels => new Voxels(S, S, H);
const TAU = Math.PI * 2;
const ring = (n: number, r: number, draw: (x: number, y: number, i: number, a: number) => void, phase = 0): void => {
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + phase; draw(Math.round(C + Math.cos(a) * r), Math.round(C + Math.sin(a) * r), i, a); }
};
const block = (m: Voxels, x: number, y: number, z = 0, w = 5, d = 5, h = 4, c: RGB = 0xe4dccb): void => { m.box(x, y, z, w, d, h, ashlar(c, 5, 9)); };
/** Hohe Bogenöffnungen rund um einen Rundturm; `draw` färbt je Voxel. */
function arcade(m: Voxels, r: number, z: number, h: number, n: number, half: number, phase: number, paint: (k: number, w: number, i: number) => RGB | null): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + phase, c = Math.cos(a), s = Math.sin(a);
    for (let k = 0; k < h; k++) for (let w = -half; w <= half; w += 0.5) {
      if (k === h - 1 && Math.abs(w) > half - 0.9 && half > 0.9) continue;
      const col = paint(k, w, i);
      if (col === null) continue;
      for (let q = r + 1.5; q > r - 2.5; q -= 0.4) { const x = Math.round(C + c * q - s * w), y = Math.round(C + s * q + c * w); if (m.get(x, y, z + k)) { m.set(x, y, z + k, col); break; } }
    }
  }
}

// ═════════════════════════ Der große Leuchtturm ═════════════════════════

function lighthouse(stage: number): Voxels {
  const m = canvas();
  const white = 0xf0e8d8, stone = ashlar(white, 5, 8), done = stage >= 5;
  // Brandung und Felseninsel
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = Math.hypot(x - C, y - C);
    if (q > 31.4) continue;
    const shore = 26 + noise2(x, y, 6, 3) * 3.4, foam = Math.abs(q - shore) < 1.1 || (q > 30.2 && hash3(x, y, 1) > 0.6);
    m.set(x, y, 0, foam ? 0xe6f7ff : Math.sin(q * 1.3 + noise2(x, y, 7, 2) * 5) > 0.72 ? 0x6fc0e6 : shade(0x3587c2, 0.94 + hash3(x >> 1, y >> 1, 1) * 0.1));
  }
  const cliff = rock(0x8f8a8c, 3);
  heightField(m, body(3, 3, 58, 58), (x, y) => {
    const q = Math.hypot(x - C, y - C) + (noise2(x, y, 5, 8) - 0.5) * 5;
    return q > 26.5 ? 0 : q > 23 ? 3 + noise2(x, y, 3, 4) * 5 : 7;
  }, (x, y, z, top) => (z === top && z === 6 ? (noise2(x, y, 5, 6) > 0.56 ? shade(0x86ac54, 0.92 + hash3(x, y, 2) * 0.14) : shade(0xcbbd9c, 0.94 + hash3(x, y, 3) * 0.1)) : typeof cliff === 'function' ? cliff(x, y, z) : cliff));
  ring(9, 27, (x, y, i) => boulder(m, x, y, 0, 2.6, 2.6, 5 + (i % 3) * 2, 0x827d82, i), 0.3);
  const G = 7;
  // Fundament
  const plinth = body(13, 13, 37, 37);
  m.box(plinth.x, plinth.y, G, plinth.w, plinth.d, 2, MAT.stone(0xb7ac98));
  if (stage === 0) {
    for (const [x, y] of [[16, 16], [42, 16], [16, 42], [42, 42]] as const) shell(m, body(x, y, 6, 6), G + 2, 4, stone);
    m.box(24, 24, G + 2, 15, 15, 1, paving(0xe2d8c2, 5));
    block(m, 26, 41, G + 2); block(m, 33, 42, G + 2, 4, 4, 3); block(m, 43, 28, G + 2); block(m, 43, 34, G + 2, 5, 4, 4); block(m, 44, 30, G + 6, 3, 3, 3);
    crane(m, 28, 20, G + 2, 26, 14, 'y', stone); scaffold(m, body(23, 23, 17, 17), G + 2, 16);
    flag(m, 17, 45, G + 2, 18, 0xc2413b, 0, { len: 8, tall: 5, accent: 0xffffff });
    return m;
  }
  // Etappe 1: Sockelfestung mit Arkaden
  const base = body(15, 15, 33, 33), bz = G + 2, bh = 14;
  shell(m, base, bz, bh, stone); quoins(m, base, bz, bh, MAT.flat(0xfffaf0)); cornice(m, base, bz + bh - 1, MAT.flat(done ? COL.gold : 0xfffaf0), 1, 1);
  m.box(base.x, base.y, bz + bh, base.w, base.d, 1, paving(0xdacfb8, 5)); battlements(m, base, bz + bh + 1, MAT.flat(0xf6eedd), 2, 4);
  for (const f of ALL_FACES) along(base, [f], 5, 3, (ff, at, u, i) => {
    if (i === 2) { door(m, ff, at, u - 1, bz, { w: 5, h: 9, frame: done ? COL.gold : 0xa89a80, paint: MAT.planks(0x3a5f8a), step: null }); return; }
    windowPane(m, ff, at, u, bz + 3, { w: 3, h: 6, arch: true, frame: 0xb8aa90 });
  });
  for (let i = 0; i < 6; i++) m.box(27, 48 + i, G - 0, 9, 1, Math.max(1, 3 - (i >> 1)), MAT.flat(0xe8dec8)).box(48 + i, 27, G, 1, 9, Math.max(1, 3 - (i >> 1)), MAT.flat(0xe8dec8));
  for (const x of [16, 43]) for (const y of [16, 43]) { m.box(x, y, bz + bh + 1, 4, 4, 7, stone); m.box(x + 1, y + 3, bz + bh + 3, 2, 1, 3, MAT.glow(COL.window)).box(x + 3, y + 1, bz + bh + 3, 1, 2, 3, MAT.glow(COL.window)); spire(m, body(x - 1, y - 1, 6, 6), bz + bh + 8, 9, MAT.shingles(0x3a6ea8), done ? COL.gold : null); }
  const z1 = bz + bh + 1;
  if (stage === 1) {
    shell(m, body(21, 21, 21, 21), z1, 5, stone); scaffold(m, body(21, 21, 21, 21), z1, 16); crane(m, 24, 24, z1 + 5, 20, 15, 'x', stone); block(m, 36, 43, z1, 5, 4, 4); return m;
  }
  // Etappe 2: sich verjüngender Vierkantturm
  const h2 = 34;
  for (let k = 0; k < h2; k++) { const inset = Math.floor(k / 9), t = body(21 + inset, 21 + inset, 21 - inset * 2, 21 - inset * 2); shell(m, t, z1 + k, 1, stone); if (k % 9 === 8) cornice(m, body(t.x, t.y, t.w, t.d), z1 + k, MAT.flat(0xfffaf0), 0, 1); }
  for (let k = 0; k < 3; k++) for (const f of ALL_FACES) { const inset = Math.floor((k * 9 + 4) / 9), t = body(21 + inset, 21 + inset, 21 - inset * 2, 21 - inset * 2); along(t, [f], 3, 2, (ff, at, u) => windowPane(m, ff, at, u, z1 + k * 9 + 2, { w: 2, h: 5, arch: true, frame: 0xb8aa90, sill: false })); }
  const z2 = z1 + h2, deck = body(22, 22, 19, 19);
  m.box(deck.x, deck.y, z2, deck.w, deck.d, 2, MAT.flat(done ? 0xf0c65a : 0xf6eedd)); battlements(m, deck, z2 + 2, MAT.flat(0xf6eedd), 2, 4);
  if (stage === 2) { scaffold(m, body(24, 24, 15, 15), z2 + 2, 15, 0xc0905a, ALL_FACES); tube(m, C, C, z2 + 2, 7, 4, roundStone(C, C, 7, white, 4, 5)); crane(m, 28, 28, z2 + 2, 18, 12, 'y', stone); return m; }
  // Etappe 3: Achteckschaft mit Lisenen
  const h3 = 26, z3 = z2 + 2;
  tube(m, C, C, z3, 7.4, h3, roundStone(C, C, 7.4, white, 5, 6)); m.cylinder(C, C, z3 + 1, 8, 1, MAT.flat(0xfffaf0)).cylinder(C, C, z3 + 13, 8, 1, MAT.flat(done ? COL.gold : 0xfffaf0));
  for (const z of [z3 + 3, z3 + 16]) arcade(m, 7.4, z, 8, 8, 1, 0, () => MAT.glow(COL.window) as RGB);
  for (let k = 0; k < 4; k++) m.cylinder(C, C, z3 + h3 + k, 7.4 + k * 0.7, 1, MAT.flat(shade(0xf6eedd, 0.9 + k * 0.04)));
  const z4 = z3 + h3 + 4;
  ring(24, 9.6, (x, y, i) => m.box(x, y, z4, 1, 1, i % 2 ? 2 : 1, MAT.flat(done ? COL.gold : 0xf6eedd)));
  if (stage === 3) { scaffold(m, body(25, 25, 13, 13), z4, 15, 0xc0905a, ALL_FACES); crane(m, C, C, z4, 16, 9, 'x', MAT.flat(COL.gold)); return m; }
  // Etappe 4: Säulenrund der Laterne
  const h4 = 13;
  m.cylinder(C, C, z4, 7, 2, MAT.flat(0xfffaf0));
  ring(8, 6.4, (x, y) => m.box(x, y, z4 + 2, 1, 1, h4, MAT.flat(0xfffaf0)).box(x, y, z4 + 2, 1, 1, 1, MAT.flat(0xd8ccb4)), 0.39);
  m.cylinder(C, C, z4 + 2, 2, 3, MAT.stone(0x7a7078)).cylinder(C, C, z4 + 5, 3.4, 1, MAT.flat(COL.gold));
  const z5 = z4 + 2 + h4;
  m.cylinder(C, C, z5, 8, 2, MAT.flat(done ? COL.gold : 0xfffaf0));
  if (!done) { scaffold(m, body(25, 25, 13, 13), z4, 24, 0xc0905a, ['-x', '-y']); for (let k = 0; k < 8; k++) ring(8, 6.6 - k * 0.7, (x, y) => m.set(x, y, z5 + 2 + k, 0xc0905a)); return m; }
  // Vollendung: ewiges Feuer, goldene Kuppel, Strahlenkranz
  m.cylinder(C, C, z4 + 6, 4.2, 3, MAT.glow(0xff9a2c)).cylinder(C, C, z4 + 8, 5, 4, MAT.glow(0xffc84d)).cylinder(C, C, z4 + 11, 4, 2, MAT.glow(0xffe88a)).cylinder(C, C, z4 + 13, 2.6, 2, MAT.glow(0xfffbe0));
  for (let i = -2; i <= 2; i++) for (let k = Math.abs(i); k < 6 - Math.abs(i); k++) m.set(C + 5, C + i, z4 + 7 + k, MAT.glow(0xfffbe0)).set(C + i, C + 5, z4 + 7 + k, MAT.glow(0xfffbe0));
  dome(m, C, C, z5 + 2, 7, 7, MAT.metal(0x3a86b8), COL.gold, 8);
  m.box(C, C, z5 + 9, 1, 1, 9, MAT.flat(COL.gold)).cylinder(C, C, z5 + 12, 1.6, 2, MAT.glow(0xfff0a8)); for (const [i, j] of [[-3, 0], [3, 0], [0, -3], [0, 3]] as const) m.line(C, C, z5 + 13, C + i, C + j, z5 + 13, COL.gold);
  for (const f of ['+x', '+y', '-x', '-y'] as const) { const [u0, at] = [C - 9, f[0] === '+' ? 47 : 15]; for (const o of [0, 16]) wallBanner(m, f, at, u0 + o, bz + 2, 3, 10, 0x2f6ac0); }
  ring(8, 24, (x, y) => { if (Math.abs(x - C) > 8 && Math.abs(y - C) > 8) lanternPost(m, x, y, G, 7); }, 0.39);
  return m;
}

// ═════════════════════════ Die Himmelskathedrale ═════════════════════════

/** Wolken leuchten von innen: oben weiß, unten zartes Himmelblau. */
const cloud = (cz: number, r: number): Paint => (x, y, z) => MAT.glow(mix(0x9fbde8, 0xffffff, Math.max(0, Math.min(1, ((z - cz + r) / (2 * r)) * 1.15 + (noise2(x, y, 3, 4) - 0.5) * 0.5)))) as RGB;
const TINTS: readonly RGB[] = [0x7fd0ff, 0xffa0d8, 0xffe07a, 0xb79aff];
function stained(m: Voxels, f: Face, at: number, u: number, z: number, w: number, h: number, seed: number, frame: RGB): void {
  windowPane(m, f, at, u, z, { w, h, frame, arch: true, sill: false });
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) if (!(w > 2 && k === h - 1 && (i === 0 || i === w - 1))) put(m, f, at, u + i, z + k, 0, MAT.glow(TINTS[((k >> 1) + i + seed) % 4]!));
}

function skyCathedral(stage: number): Voxels {
  const m = canvas();
  const done = stage >= 5, gold = MAT.flat(COL.gold), ivory = 0xf6f1e8;
  // Runenplatz am Boden
  m.cylinder(C, C, 0, 30, 1, roundStone(C, C, 30, 0xa9a4bc, 3, 7)).cylinder(C, C, 1, 28, 1, (x, y) => {
    const q = Math.hypot(x - C, y - C), a = Math.atan2(y - C, x - C);
    if (Math.abs(q - 24) < 0.8 || Math.abs(q - 13) < 0.7) return stage >= 1 ? (MAT.glow(0x9fdcff) as RGB) : 0xd9b45c;
    if (q > 14 && q < 23 && Math.abs(((a / (TAU / 8)) % 1 + 1) % 1 - 0.5) < 0.05) return stage >= 1 ? (MAT.glow(0xb9a8ff) as RGB) : 0xd9b45c;
    return shade(q > 24 ? 0xcbc6da : 0xe2deec, (Math.floor(q / 3) + Math.floor((a + 4) * 5)) % 2 ? 1 : 0.94);
  });
  // Acht Pylone tragen den Zauber
  ring(8, 26, (x, y, i) => {
    const near = x + y > 2 * C + 12, h = stage === 0 ? 5 + (i % 3) * 3 : near ? 10 : 20;
    m.box(x - 2, y - 2, 1, 5, 5, 2, MAT.stone(0xb0abc4)).box(x - 1, y - 1, 3, 3, 3, h, ashlar(0xd8d3e6, 4, 5));
    if (stage >= 1) { m.box(x - 2, y - 2, 3 + h, 5, 5, 1, gold); crystal(m, x, y, 4 + h, near ? 6 : 9, 1.8, i % 2 ? 0x8fdcff : 0xc09bff); for (let k = 5; k < h + 2; k += 3) m.set(x + 1, y, k, MAT.glow(0x8fdcff)).set(x, y + 1, k, MAT.glow(0x8fdcff)); }
  }, 0.39);
  if (stage === 0) {
    m.cylinder(C, C, 2, 11, 2, roundStone(C, C, 11, ivory, 3, 6)).cylinder(C, C, 4, 9, 1, paving(0xf0eaf6, 4)); crystal(m, C, C, 5, 14, 3, 0x9fdcff);
    crane(m, 22, 27, 2, 26, 12, 'y', ashlar(ivory)); crane(m, 40, 24, 2, 22, 11, 'y', MAT.flat(COL.gold)); block(m, 14, 40, 2, 5, 5, 4, ivory); block(m, 40, 42, 2, 5, 4, 4, ivory); block(m, 41, 42, 6, 4, 4, 3, ivory); block(m, 44, 36, 2, 4, 4, 4, ivory);
    return m;
  }
  // Schwebender Fels: spitz nach unten, oben eben
  const top = [0, 26, 34, 34, 34, 34][stage]!, R = [0, 15, 25, 26, 26, 26][stage]!, depth = [0, 12, 21, 22, 22, 22][stage]!;
  const under = rock(0x8b84a6, 7);
  for (let y = 2; y < 62; y++) for (let x = 2; x < 62; x++) {
    const q = Math.hypot(x - C, y - C) + (noise2(x, y, 6, 5) - 0.5) * 6;
    if (q > R) continue;
    const t = q / R, low = Math.round(top - depth * (1 - t ** 1.5) - noise2(x, y, 3, 9) * 4 - 2);
    for (let z = Math.max(2, low); z <= top; z++) m.set(x, y, z, z === top ? (stage >= 2 && q < R - 3 ? paving(0xe6e0ee, 4) : (a: number, b: number) => shade(0x86b85c, 0.92 + hash3(a, b, 1) * 0.16)) : z === top - 1 ? 0x7a9f56 : q < R - 5 && z > low + 4 ? 0x5f5878 : z > low + 1 && z < low + 4 && hash3(x >> 1, y >> 1, z >> 1) > 0.93 ? MAT.glow(0x9fdcff) : under);
  }
  // Lichtsäule zwischen Rune und Fels
  for (let z = 2; z < top - depth + 2; z++) m.cylinder(C, C, z, z % 4 === 0 ? 2.4 : 1.2, 1, MAT.glow(z % 4 === 0 ? 0xffffff : 0xa9e4ff));
  for (const [i, [x, y, z, r]] of ([[9, 49, top - 6, 6], [50, 11, top - 8, 6], [53, 42, top - 13, 5], [38, 54, top - 17, 5]] as const).entries()) if (stage >= 2 && i < stage) {
    for (const [a, b, s] of [[0, 0, 1], [-5, -3, 0.7], [5, 3, 0.74], [2, -5, 0.6]] as const) blob(m, x + a, y + b, z - (1 - s) * 2, r * s, r * s, r * s * 0.62, cloud(z - (1 - s) * 2, r * s * 0.62), 0.1, i);
  }
  if (stage === 1) { crystal(m, C, C, top + 1, 12, 2.6, 0x9fdcff); crystal(m, C - 6, C + 4, top + 1, 7, 1.6, 0xc09bff); scaffold(m, body(24, 24, 15, 15), top + 1, 10); return m; }
  // Grundriss: Längsschiff (y), Querschiff (x), Türme an der Schauseite
  const Z = top + 1, wall = ashlar(ivory, 5, 8), trim = 0xffffff, sky = MAT.shingles(0x5b8fd8);
  const nave = body(24, 13, 15, 36), trans = body(15, 23, 33, 13), nh = 24;
  if (stage === 2) {
    for (const b of [nave, trans]) shell(m, b, Z, 5, wall);
    m.carve(25, 14, Z, 13, 34, 6).carve(16, 24, Z, 31, 11, 6); m.box(25, 14, Z, 13, 34, 1, paving(0xd8d0e6, 4)).box(16, 24, Z, 31, 11, 1, paving(0xd8d0e6, 4));
    for (const x of [18, 36]) shell(m, body(x, 42, 9, 9), Z, 9, wall);
    scaffold(m, body(22, 20, 19, 19), Z, 24, 0xc0905a, ['-x', '-y']); crane(m, 21, 20, Z, 30, 14, 'y', wall); block(m, 44, 38, Z, 4, 4, 4, ivory); return m;
  }
  const apse = roundStone(C, 14, 7, ivory, 5, 6);
  tube(m, C, 14, Z, 7, nh - 4, apse); dome(m, C, 14, Z + nh - 4, 7, 6, MAT.metal(0x5b8fd8), done ? COL.gold : 0xc8d8f0, 8);
  shell(m, nave, Z, nh, wall); shell(m, trans, Z, nh, wall);
  for (const b of [nave, trans]) { quoins(m, b, Z, nh, MAT.flat(trim)); cornice(m, b, Z + nh - 1, done ? gold : MAT.flat(trim)); }
  for (const f of ['+x', '-x'] as const) { rosette(m, f, wallAt(trans, f), 29, Z + nh - 5, 4, TINTS, trim); for (const u of [25, 31]) stained(m, f, wallAt(trans, f), u, Z + 2, 3, 11, u, trim); for (const u of [15, 19, 37, 41]) stained(m, f, wallAt(nave, f), u, Z + 4, 2, 15, u, trim); }
  for (const f of ['+y', '-y'] as const) for (const u of [16, 20, 40, 44]) stained(m, f, wallAt(trans, f), u, Z + 4, 2, 15, u, trim);
  const ridge = roof(m, nave, Z + nh, 'y', sky, { steep: 1.3, over: 1, wall, trim: MAT.flat(trim), ridge: done ? gold : MAT.flat(trim) });
  roof(m, trans, Z + nh, 'x', sky, { steep: 1.3, over: 1, wall, trim: MAT.flat(trim), ridge: done ? gold : MAT.flat(trim) });
  // Westtürme
  const th = stage === 3 ? 24 : 40;
  for (const x of [18, 36]) {
    const t = body(x, 42, 9, 9);
    shell(m, t, Z, th, wall); quoins(m, t, Z, th, MAT.flat(trim)); for (const k of [12, 25, th - 1]) if (k < th) cornice(m, t, Z + k, done ? gold : MAT.flat(trim));
    for (const f of ALL_FACES) { const u = (f[1] === 'x' ? t.y : t.x) + 3; stained(m, f, wallAt(t, f), u, Z + 2, 3, 8, x, trim); stained(m, f, wallAt(t, f), u, Z + 14, 3, 9, x + 1, trim); if (th > 30) stained(m, f, wallAt(t, f), u, Z + 28, 3, 9, x + 2, trim); }
    if (stage === 3) scaffold(m, t, Z + 10, 24, 0xc0905a, ALL_FACES);
    if (stage >= 4) for (const i of [0, 7]) for (const j of [0, 7]) spire(m, body(x + i, 42 + j, 2, 2), Z + th, 6, MAT.flat(trim), null);
    if (done) spire(m, body(x, 42, 9, 9), Z + th, 22, sky, COL.gold);
  }
  // Schauseite
  const front = wallAt(nave, '+y');
  rosette(m, '+y', front, C, Z + nh - 5, 4, TINTS, done ? COL.gold : trim); door(m, '+y', front, 28, Z, { w: 6, h: 10, frame: done ? COL.gold : 0xb8a88a, paint: MAT.planks(0x5a5fa8), step: MAT.flat(0xffffff) });
  if (stage === 3) { crane(m, C, 29, ridge, 18, 14, 'y', wall); return m; }
  // Vierungsturm
  const c = body(25, 23, 13, 13), ch = 16;
  shell(m, c, Z + nh, ridge - Z - nh + ch, wall); quoins(m, c, ridge, ch, MAT.flat(trim)); cornice(m, c, ridge + ch - 1, done ? gold : MAT.flat(trim));
  for (const f of ALL_FACES) for (const o of [2, 8]) stained(m, f, wallAt(c, f), (f[1] === 'x' ? c.y : c.x) + o, ridge + 3, 3, 10, o, trim);
  for (const i of [-1, 12]) for (const j of [-1, 12]) { m.box(c.x + i, c.y + j, ridge - 2, 2, 2, ch + 2, MAT.flat(trim)); spire(m, body(c.x + i, c.y + j, 2, 2), ridge + ch, 8, done ? gold : MAT.flat(trim), null); }
  if (!done) { scaffold(m, c, ridge, ch + 8, 0xc0905a, ALL_FACES); crane(m, C, 29, ridge + ch, 14, 10, 'x', MAT.flat(COL.gold)); return m; }
  const tip = ridge + ch;
  spire(m, body(c.x + 1, c.y + 1, 11, 11), tip, 124 - tip, (x, y, z) => ((z - tip) % 8 === 7 ? COL.gold : shade(0x5b8fd8, 0.94 + hash3(x >> 1, y >> 1, z >> 1) * 0.12)), null);
  m.box(C, 29, 123, 1, 1, 6, gold).box(C - 1, 28, 125, 3, 3, 3, MAT.glow(0xfff4c0)).set(C, 29, 129, MAT.glow(0xffffff));
  // Strebebögen, Gärten, Wasserfälle aus Licht und kreisende Kristalle
  for (const y of [18, 40]) for (const s of [-1, 1]) { const x0 = s < 0 ? 23 : 39; for (let k = 0; k < 7; k++) m.box(x0 + s * k, y, Z + 15 - Math.floor((k * k) / 5), 1, 2, 2, MAT.flat(trim)); m.box(x0 + s * 7, y, Z, 2, 2, 14, MAT.flat(trim)).box(x0 + s * 7, y, Z + 14, 2, 2, 2, gold); }
  for (const [x, y] of [[13, 34], [49, 36], [48, 19], [13, 20]] as const) leafTree(m, x, y, Z, 12, 3.4, 0xf2a6c8, x, 0x7a5a5a, 0xffffff);
  for (const [x, y] of [[10, 40], [44, 50], [53, 30]] as const) for (let z = Z; z > 4; z--) { const w = z > Z - 2 ? 0 : 1; if (z < 16 && hash3(x, y, z) > z / 14) continue; for (let i = 0; i <= w; i++) m.set(x + i, y, z, MAT.glow((z + i) % 3 === 0 ? 0xffffff : 0xa6e4ff)); }
  ring(8, 28, (x, y, i) => { const z = 62 + Math.round(Math.sin(i * 1.7) * 7); const c = i % 2 ? 0x9fdcff : 0xd3b0ff; m.set(x, y, z, MAT.glow(shade(c, 0.8))).box(x - 1, y, z + 1, 3, 1, 3, MAT.glow(c)).box(x, y - 1, z + 1, 1, 3, 3, MAT.glow(c)).set(x, y, z + 4, MAT.glow(mix(c, 0xffffff, 0.5))).box(x, y, z + 5, 1, 1, 2, MAT.glow(0xffffff)); }, 0.2);
  return m;
}

// ═════════════════════════ Der Weltenbaum ═════════════════════════

function worldTree(stage: number): Voxels {
  const m = canvas();
  const done = stage >= 5;
  // Heiliger Hain mit Quellring
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = Math.hypot(x - C, y - C) + (noise2(x, y, 6, 2) - 0.5) * 4;
    if (q > 30) continue;
    const pool = Math.abs(q - 23.5) < 2.1;
    m.set(x, y, 0, pool ? (stage >= 2 ? (MAT.glow(hash3(x, y, 1) > 0.86 ? 0xd8fff4 : 0x62cfd8) as RGB) : 0x4aa3d0) : shade(mix(0x6fae4c, 0x57a05c, noise2(x, y, 5, 4)), 0.92 + hash3(x, y, 2) * 0.16));
    if (!pool && q < 21.5) m.set(x, y, 1, shade(mix(0x79b850, 0x5ca85e, noise2(x, y, 5, 4)), 0.92 + hash3(x, y, 2) * 0.16));
    if (!pool && hash3(x, y, 9) > 0.965) m.set(x, y, 2, [0xffffff, 0xf7b6dc, 0xffe07a][Math.floor(hash3(x, y, 8) * 3)]!);
  }
  for (const o of [-1, 0, 1]) for (let i = 19; i < 30; i++) m.set(C + o * 1, C + i, 1, 0xd8ceb4).set(C + i, C + o, 1, 0xd8ceb4);
  // Runensteine
  ring(8, 27, (x, y, i) => {
    const near = x + y > 2 * C + 10, h = near ? 6 : 11 + (i % 2) * 3;
    m.box(x - 1, y - 1, 0, 3, 3, h, rock(0xa3a7a6, i)).box(x - 1, y - 1, h, 2, 2, 1, MAT.flat(0x7f9f5a));
    for (let k = 3; k < h - 1; k += 2) { const c = stage >= 1 ? (MAT.glow(0x8ff0c0) as RGB) : 0x6f7a78; m.set(x + 1, y, k, c).set(x, y + 1, k, c); }
  }, 0.39);
  const h = [15, 36, 58, 82, 106, 128][stage]!, trunkR = [0.8, 1.9, 3.2, 4.6, 6, 6.8][stage]!, crownR = [4, 11, 17.5, 23, 27, 29][stage]!;
  const bark = 0x8a6244, forkZ = Math.round(h * [0.5, 0.42, 0.4, 0.36, 0.34, 0.32][stage]!);
  // Stamm mit Wurzelanlauf und gedrehter Maserung
  const flare = trunkR * 1.5;
  for (let z = 1; z < forkZ + trunkR * 2; z++) {
    const r = trunkR * (1 - (z / h) * 0.55) + flare * Math.exp(-z / (trunkR * 1.4 + 0.5));
    const Rr = Math.ceil(r + 1);
    for (let j = -Rr; j <= Rr; j++) for (let i = -Rr; i <= Rr; i++) {
      const q = Math.hypot(i, j), a = Math.atan2(j, i), rib = Math.sin(a * 6 + z * 0.09) * Math.min(1.3, r * 0.16);
      if (q > r + rib || (r > 4 && q < r - 3.5)) continue;
      const rune = stage >= 4 && z > 8 && z < forkZ - 4 && Math.abs(Math.sin(a * 2 + z * 0.13)) < 0.07 && z % 7 < 5;
      m.set(C + i, C + j, z, rune ? MAT.glow(done ? 0xffe890 : 0x9ff5c4) : shade(mix(bark, 0xb98d62, (rib + 1) * 0.22), 0.9 + hash3(Math.round(a * 5), z >> 2, 1) * 0.18));
    }
  }
  // Wurzeln greifen in den Hain
  if (stage >= 2) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2, len = trunkR * 2.4 + hash3(i, 1, 1) * 6, w = Math.max(1, trunkR * 0.32);
    for (let q = trunkR; q < len + trunkR; q += 0.5) { const t = (q - trunkR) / len, bend = Math.sin(q * 0.35 + i) * 1.4; m.box(C + Math.cos(a) * q - Math.sin(a) * bend - w / 2, C + Math.sin(a) * q + Math.cos(a) * bend - w / 2, 0, Math.ceil(w * (1.2 - t)), Math.ceil(w * (1.2 - t)), Math.max(2, Math.round((1 - t) ** 1.6 * trunkR * 2.2) + 1), MAT.noisy(0x7f593c, 0.2)); }
  }
  // Äste
  const tall = [1, 1, 1.05, 1.12, 1.2, 1.3][stage]!, crownMid = h - crownR * 0.98 * tall, boughs = stage === 0 ? 0 : 7;
  for (let i = 0; i < boughs; i++) {
    const a = (i / boughs) * TAU + 0.5, reach = crownR * 0.66, w = Math.max(1, Math.round(trunkR * 0.42));
    for (let t = 0; t <= 1; t += 0.03) { const q = reach * t, z = forkZ - trunkR + (crownMid - forkZ + trunkR) * Math.sqrt(t); m.box(C + Math.cos(a) * q - w / 2, C + Math.sin(a) * q - w / 2, z, w, w, w, MAT.noisy(bark, 0.18)); }
  }
  // Krone aus vielen Wolkenballen
  const leaf = [0x7cc05a, 0x6cbb58, 0x5bb45c, 0x4bab62, 0x3fa56a, 0x3ba370][stage]!, warm = done ? 0xfff0a0 : 0xe8f07a;
  const bloom = done ? 0.945 : stage === 4 ? 0.98 : 2;
  const crownPaint = (z0: number, z1: number, lift: number): Paint => {
    const p = foliage(shade(leaf, lift), z0, z1, warm);
    return (x, y, z) => { const n = hash3(x >> 1, y >> 1, z >> 1); return n > bloom ? (MAT.glow(n > bloom + (1 - bloom) * 0.5 ? 0xffd0ee : 0xfff3b0) as RGB) : typeof p === 'function' ? p(x, y, z) : p; };
  };
  const puff = (x: number, y: number, z: number, r: number, seed: number, lift: number) => blob(m, x, y, z, r, r, r * 0.8, crownPaint(z - r * 0.8, z + r * 0.8, lift), 0.18, seed);
  if (stage === 0) { puff(C, C, 11, 4, 1, 1); puff(C + 2, C + 2, 9, 2.6, 2, 1.05); puff(C - 2, C + 1, 13, 2.4, 3, 1.05); }
  else {
    const k = crownR;
    blob(m, C, C, crownMid, k * 0.76, k * 0.76, k * 0.74 * tall, crownPaint(crownMid - k * 0.7 * tall, crownMid + k * 0.7 * tall, 0.76), 0.14, 1);
    // Vier Etagen von Ballen: unten breit und schattig, oben klein und sonnig
    const tiersOfLeaves: readonly (readonly [n: number, out: number, z: number, r: number, lift: number])[] = [[8, 0.62, -0.42, 0.34, 0.8], [9, 0.66, -0.02, 0.35, 0.89], [7, 0.5, 0.36, 0.35, 0.99], [4, 0.22, 0.66, 0.33, 1.1]];
    tiersOfLeaves.forEach(([n, out, z, r, lift], t) => {
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * 0.4 + hash3(i, t, 5) * 0.4, rr = k * (r + hash3(i, t, 6) * 0.05), o = Math.min(k * out, k - rr); puff(C + Math.cos(a) * o, C + Math.sin(a) * o, crownMid + k * tall * z + (hash3(i, t, 7) - 0.5) * k * 0.2, rr, i + t * 11, lift + hash3(i, t, 8) * 0.06); }
    });
  }
  if (stage < 2) { if (stage === 0) { m.box(27, 27, 1, 9, 9, 1, MAT.soil(0x7a5232)); m.box(C, C, 1, 1, 1, 6, MAT.flat(bark)); for (const [x, y] of [[27, 35], [35, 35], [35, 27], [27, 27]] as const) m.box(x, y, 1, 1, 1, 5, MAT.flat(0xc0905a)); m.box(27, 35, 5, 9, 1, 1, MAT.flat(0xc0905a)).box(35, 27, 5, 1, 9, 1, MAT.flat(0xc0905a)); } return m; }
  // Hängelaternen
  const lamps = [0, 0, 6, 12, 18, 26][stage]!;
  for (let i = 0; i < lamps; i++) {
    const a = i * 2.4 + 0.3, q = crownR * (0.45 + hash3(i, 7, 1) * 0.45), x = Math.round(C + Math.cos(a) * q), y = Math.round(C + Math.sin(a) * q);
    let z = Math.round(crownMid); while (z > 4 && m.get(x, y, z - 1)) z--; while (z < h && !m.get(x, y, z)) z++; // Unterkante der Krone
    if (z > crownMid + crownR * 0.3) continue;
    const drop = 3 + (i % 4) * 2;
    for (let k = 1; k <= drop; k++) m.set(x, y, z - k, 0x5f7a4a);
    m.box(x, y, z - drop - 2, 2, 2, 2, MAT.glow(i % 3 === 0 ? 0xffb0e0 : i % 3 === 1 ? 0xffe28a : 0xa8f6d8));
  }
  if (stage >= 3) {
    // Wendeltreppe um den Stamm
    for (let z = 3; z < forkZ - 2; z++) { const a = z * 0.24, r = trunkR * (1 - (z / h) * 0.55) + flare * Math.exp(-z / (trunkR * 1.4 + 0.5)) + 1.6; for (let q = 0; q < 2.6; q += 0.6) m.set(C + Math.cos(a) * (r + q), C + Math.sin(a) * (r + q), z, 0xd0a468).set(C + Math.cos(a + 0.12) * (r + q), C + Math.sin(a + 0.12) * (r + q), z, 0xc0925a); if (z % 6 === 0) m.set(C + Math.cos(a) * (r + 2.6), C + Math.sin(a) * (r + 2.6), z + 1, 0x8a5a32).set(C + Math.cos(a) * (r + 2.6), C + Math.sin(a) * (r + 2.6), z + 2, MAT.glow(0xffe28a)); }
  }
  if (stage >= 4) {
    // Baumhäuser auf Plattformen
    const houses = [[C + 12, C + 7, Math.round(forkZ * 0.52), 0xb5583a], [C - 1, C + 13, Math.round(forkZ * 0.8), 0x7a5ab0], [C + 13, C - 5, Math.round(forkZ * 0.86), 0x3f7fb0]] as const;
    houses.forEach(([x, y, z, c], i) => {
      if (!done && i === 2) return;
      m.line(C, C, z - 7, x, y, z - 1, bark).line(C + 1, C, z - 7, x + 1, y, z - 1, bark); m.cylinder(x, y, z, 5, 1, MAT.planks(0xc0905a));
      shell(m, body(x - 3, y - 3, 7, 7), z + 1, 6, MAT.plaster(0xf2e6cc)); for (const f of ALL_FACES) windowPane(m, f, wallAt(body(x - 3, y - 3, 7, 7), f), (f[1] === 'x' ? y : x) - 1, z + 3, { w: 2, h: 3 });
      m.hip(x - 5, y - 5, z + 7, 11, 11, MAT.shingles(c), 1.3); if (done) m.box(x, y, z + 14, 1, 1, 3, MAT.flat(COL.gold));
    });
  }
  if (done) {
    // Tor im Stamm, tanzende Funken
    for (let k = 0; k < 17; k++) for (let i = -6; i <= 6; i++) {
      const q = Math.hypot(i, Math.max(0, k - 9));
      if (q > 6.4) continue;
      const col: RGB = q > 5.2 ? 0x9a6d48 : q > 4 ? COL.gold : (MAT.glow(mix(0xffd05a, 0xfffbe0, 1 - q / 5)) as RGB);
      for (let o = 0; o <= 15; o++) { const c = o === 15 ? col : 0x7f593c; m.set(C + i, C + o, 1 + k, c).set(C + o, C + i, 1 + k, c); }
    }
    for (let i = 0; i < 26; i++) { const a = i * 2.399, q = 11 + hash3(i, 1, 9) * 18, z = 10 + Math.floor(hash3(i, 2, 9) * 50), x = Math.round(C + Math.cos(a) * q), y = Math.round(C + Math.sin(a) * q); if (!m.get(x, y, z)) m.set(x, y, z, MAT.glow(i % 2 ? 0xfff3b0 : 0xffc8ec)); }
    crystal(m, C, C, h - 4, 7, 2, 0xfff0a0);
  }
  return m;
}

/** Weltwunder auf 4×4 Kacheln je fertiggestellter Etappe (0 = Bauplatz … 5 = vollendet). */
export const WONDER_MODELS: Partial<Record<WonderId, (stage: number) => Voxels>> = {
  lighthouse: (stage) => lighthouse(clampStage(stage)),
  sky_cathedral: (stage) => skyCathedral(clampStage(stage)),
  world_tree: (stage) => worldTree(clampStage(stage)),
};
function clampStage(stage: number): number { return Math.max(0, Math.min(5, Math.floor(stage))); }
