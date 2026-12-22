import { COL, MAT, Voxels, hash3, mix, shade, type Paint, type RGB } from '../voxel';
import {
  ALL_FACES, adit, along, ashlar, barrel, battlements, blob, body, boulder, bush, chimney, column, cornice, crane, crate, crystal, dome, door, figure, flag,
  foliage, grass, ground, heightField, ladder, lanternPost, leafTree, logPile, mineCart, noise2, palm, paving, pine, put, quoins, rails, rock, roof, roundStone, sack,
  shell, ship, snow, spire, torch, tube, wallAt, wallBanner, windWheel, windowPane, type Body,
} from './parts-special';
import type { BuildingModel, ModelRegistry, Tier } from './types';

const by = <T,>(tier: Tier, values: readonly [T, T, T, T]): T => values[tier];
const S = 32;
const model = (h: number): Voxels => new Voxels(S, S, h);
type Peak = readonly [x: number, y: number, h: number, slope: number];
const paintAt = (p: Paint, x: number, y: number, z: number): RGB => (typeof p === 'function' ? p(x, y, z) : p);

/** Fels mit senkrechter Vorderwand bei y = front−1 für den Stollen. */
function hill(m: Voxels, b: Body, peaks: readonly Peak[], seed: number, paint: (x: number, y: number, z: number, top: number) => RGB, step = 1): void {
  heightField(m, b, (x, y) => {
    const rim = Math.min(x - b.x, y - b.y, b.x + b.w - 1 - x);
    let h = 0;
    for (const [px, py, ph, s] of peaks) {
      const dx = Math.abs(x - px), dy = Math.abs(y - py);
      h = Math.max(h, ph - (Math.max(dx, dy) * 0.7 + (dx + dy) * 0.3 + (noise2(x, y, 4, seed) - 0.5) * 4) * s);
    }
    h += (noise2(x, y, 3, seed + 3) - 0.5) * 3;
    if (rim < 2) h = Math.min(h, 3 + rim * 5 + noise2(x, y, 3, seed + 7) * 4);
    return Math.floor(h / step) * step;
  }, paint);
}
/** Ranken, die an einer Kante herabhängen. */
const vine = (m: Voxels, x: number, y: number, z1: number, len: number): void => { for (let k = 0; k < len; k++) if (hash3(x, y, k) > 0.18) m.set(x, y, z1 - k, k % 3 === 0 ? 0x7fae4a : 0x568a3c); };
/** Vergitterter Wetterschacht samt Lampe auf den Rückseiten eines Hügels, damit gedrehte Gebäude nicht kahl wirken. */
function vents(m: Voxels, u: number, frame: Paint, lamp: RGB = COL.window): void {
  for (const f of ['-x', '-y'] as const) {
    let at = 0;
    while (at < 16 && !(f === '-x' ? m.get(at, u + 3, 6) : m.get(u + 3, at, 6))) at++;
    for (let k = 0; k < 9; k++) for (let i = 0; i < 7; i++) {
      const edge = i === 0 || i === 6 || k >= 7;
      put(m, f, at, u + i, k, 1, edge ? frame : i % 2 === 0 ? MAT.flat(0x5a5560) : MAT.flat(0x1c1420));
      if (edge) put(m, f, at, u + i, k, 0, frame);
    }
    put(m, f, at, u + 3, 6, 1, MAT.glow(lamp)); put(m, f, at, u + 3, 5, 1, MAT.glow(lamp));
  }
}
/** Fördergerüst mit drehendem Seilrad. */
function headframe(m: Voxels, x: number, y: number, z: number, h: number, frame: number, wood: RGB, metal: RGB = COL.iron): void {
  const p = MAT.noisy(wood, 0.14);
  for (const [i, j] of [[-4, -3], [4, -3], [-4, 3], [4, 3]] as const) m.line(x + i, y + j, z, x + Math.sign(i) * 2, y + Math.sign(j), z + h, p).line(x + i + 1, y + j, z, x + Math.sign(i) * 2, y + Math.sign(j), z + h, p);
  for (let k = 6; k < h; k += 7) { const w = Math.round(4 - (k / h) * 2); m.box(x - w, y + 2, z + k, w * 2 + 1, 1, 1, p).box(x + w, y - 2, z + k, 1, 5, 1, p); }
  m.box(x - 3, y - 2, z + h, 7, 5, 1, p);
  const cz = z + h + 5;
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; m.set(x + Math.cos(a) * 4.2, y, cz + Math.sin(a) * 4.2, metal).set(x + Math.cos(a) * 3.3, y, cz + Math.sin(a) * 3.3, shade(metal, 0.8)); }
  for (let s = 0; s < 3; s++) { const a = (s * Math.PI) / 3 + (frame * Math.PI) / 12; m.line(x - Math.cos(a) * 4, y, cz - Math.sin(a) * 4, x + Math.cos(a) * 4, y, cz + Math.sin(a) * 4, shade(metal, 1.2)); }
  m.box(x - 1, y - 1, z + h, 1, 3, 6, p).box(x + 1, y - 1, z + h, 1, 3, 6, p).line(x + 4, y, cz, x + 5, y + 4, z, 0x3a3034);
}

// ═════════════════════════ Dunkler Wald ═════════════════════════

const deepwood: BuildingModel = {
  smoke: (t) => [[8, 8, by(t, [22, 23, 31, 32])]],
  build: ({ tier }) => {
    const m = model(72);
    ground(m, (x, y) => shade(mix(0x55652f, 0x6b4f30, noise2(x, y, 5, 2)), 0.92 + hash3(x, y, 1) * 0.16), 1, 0, 4, 1);
    pine(m, 26, 5, 0, by(tier, [36, 42, 48, 54]), 5, 0x24584a, 0, 1);
    if (tier < 2) pine(m, 4, 26, 0, by(tier, [22, 24, 0, 0]), 3.6, 0x2b6250, 0, 5);
    const b = body(4, 5, by(tier, [16, 17, 18, 18]), 13), h = by(tier, [9, 10, 18, 19]);
    const wood: Paint = (x, y, z) => shade(0x74492b, [0.66, 0.96, 1.14, 1][z % 4]! * (0.94 + hash3(Math.floor((x + y) / 6), z >> 2, 1) * 0.12));
    shell(m, b, 0, h, wood);
    // Überkreuzte Stammenden an den Ecken
    for (let z = 1; z < h; z += 4) for (const x of [b.x - 1, b.x + b.w]) for (const y of [b.y, b.y + b.d - 2]) m.box(x, y, z, 1, 2, 2, MAT.flat(0xc99a60));
    for (let z = 3; z < h; z += 4) for (const y of [b.y - 1, b.y + b.d]) for (const x of [b.x, b.x + b.w - 2]) m.box(x, y, z, 2, 1, 2, MAT.flat(0xc99a60));
    const moss: Paint = (x, y, z) => { const n = noise2(x, y + z, 4, 8); return n > 0.52 ? shade(0x5f8a3c, 0.88 + hash3(x, y, z) * 0.26) : paintAt(MAT.shingles(0x5a4636), x, y, z); };
    const top = roof(m, b, h, 'x', moss, { steep: 1.2, over: 2, wall: wood, trim: MAT.flat(0x8a5a32), ridge: MAT.flat(0x4a3324) });
    chimney(m, 7, 7, h, top - h + 2, 3, MAT.stone(0x7d7a78));
    door(m, '+y', 17, 9, 0, { w: 4, h: 7, frame: 0x3f2818 });
    windowPane(m, '+y', 17, 16, 3, { w: 2, h: 3, frame: 0x3f2818 }); windowPane(m, '+y', 17, 5, 3, { w: 2, h: 3, frame: 0x3f2818 });
    for (const f of ['+x', '-x'] as const) along(b, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 3, { frame: 0x3f2818 }));
    windowPane(m, '-y', 5, 10, 3, { w: 3, frame: 0x3f2818 });
    if (tier >= 2) { for (const f of ALL_FACES) along(b, [f], f[1] === 'y' ? 3 : 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 12, { frame: 0x3f2818 })); m.box(b.x, 18, 10, b.w, 3, 1, MAT.planks(0xa8753f)); for (let i = 0; i < b.w; i += 3) m.box(b.x + i, 20, 0, 1, 1, 13, MAT.flat(0x7a4a2a)); m.box(b.x, 20, 13, b.w, 1, 1, MAT.flat(0x9a6233)); }
    // Geweih über der Tür
    const az = tier >= 2 ? 15 : 9;
    if (tier >= 1) { for (const s of [-1, 1]) { m.line(11, 18, az, 11 + s * 3, 18, az + 3, 0xf0e2c4).set(11 + s * 2, 18, az + 4, 0xf0e2c4).set(11 + s * 4, 18, az + 4, 0xf0e2c4).set(11 + s * 3, 18, az + 5, 0xf0e2c4); } }
    // Urwüchsige Stämme und Riesenstumpf mit Axt
    logPile(m, 6, 22, 0, 13, by(tier, [1, 2, 2, 2]), 'x', 0x6e4629, 4);
    const sx = 26, sy = 20;
    m.cylinder(sx, sy, 0, 4.2, 4, MAT.noisy(0x5f3f28, 0.3)).cylinder(sx, sy, 4, 4.2, 1, (x, y) => (Math.round(Math.hypot(x - sx, y - sy)) % 2 ? 0xc58f52 : 0xe6be84));
    m.line(sx, sy, 5, sx + 3, sy + 1, 11, 0xc9985a).box(sx - 1, sy - 1, 5, 2, 3, 2, MAT.flat(0xc8d2da));
    for (const [x, y] of [[23, 27], [26, 28], [28, 14], [2, 29]] as const) { m.set(x, y, 0, 0xf0e4cc).set(x, y, 1, 0xf0e4cc).set(x - 1, y, 2, MAT.glow(0x4fb8a8)).set(x + 1, y, 2, MAT.glow(0x3f9a94)).set(x, y + 1, 2, MAT.glow(0x5fd0bc)).set(x, y - 1, 2, MAT.glow(0x4fb8a8)).set(x, y, 3, MAT.glow(0xa8f8e4)); }
    if (tier >= 2) {
      // Totempfahl
      const tx = 4, ty = 21, bands: readonly RGB[] = [0x8a5630, 0xb5483a, 0xe0b04a, 0x3f8a7a, 0x8a5630, 0xe8dcc0];
      for (let k = 0; k < 18; k++) m.box(tx - 1, ty - 1, k, 3, 3, 1, MAT.flat(bands[Math.floor(k / 3)]!));
      for (const z of [4, 10, 16]) { m.set(tx - 1, ty + 1, z, 0x1d1418).set(tx + 1, ty + 1, z, 0x1d1418).set(tx + 1, ty - 1, z, 0x1d1418); }
      m.box(tx - 4, ty, 12, 9, 1, 2, MAT.flat(0xb5483a)).box(tx, ty - 4, 12, 1, 9, 2, MAT.flat(0xb5483a));
    }
    if (tier === 3) {
      // Hochsitz im Riesenbaum
      m.box(22, 2, 22, 9, 8, 1, MAT.planks(0xa8753f)); shell(m, body(23, 3, 7, 6), 23, 7, MAT.planks(0x8a5a32));
      windowPane(m, '+y', 8, 25, 25, { w: 3, h: 3, frame: 0x3f2818 }); windowPane(m, '+x', 29, 5, 25, { w: 2, h: 3, frame: 0x3f2818 });
      roof(m, body(23, 3, 7, 6), 30, 'x', moss, { steep: 1, over: 1, wall: MAT.planks(0x8a5a32), trim: MAT.flat(0x8a5a32) });
      pine(m, 26, 5, 34, 26, 4.4, 0x24584a, 0, 3); ladder(m, '+y', 9, 27, 0, 23);
      lanternPost(m, 20, 29, 0, 8, 0x9ff0c0); wallBanner(m, '+y', 18, 15, 11, 4, 7, 0x2f6a4a);
    }
    return m;
  },
};

const herbGlade: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: (t) => [[22, 22, 8], [15, 24, 6], ...(t === 3 ? [[22, 5, 26] as [number, number, number]] : [])],
  build: ({ tier, frame }) => {
    const m = model(56);
    ground(m, grass(0x70a549), 1, 0, 7, 6);
    // Pilzhut-Hütte
    const cx = 10, cy = 10, r = by(tier, [5, 5.5, 6, 6.5]), h = by(tier, [8, 9, 11, 13]);
    tube(m, cx, cy, 0, r, h, MAT.plaster(0xeee0c0));
    m.cylinder(cx, cy, 0, r + 0.7, 2, roundStone(cx, cy, r, 0x9a958c, 2, 4));
    const cap = by(tier, [0x8a6fb0, 0x8558b4, 0x7a46bc, 0x7038c4]);
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, rr = (r + 4) * Math.sqrt(1 - t * t * 0.98);
      m.cylinder(cx, cy, h - 1 + k, rr, 1, (x, y, z) => (hash3(x >> 1, y >> 1, z >> 1) > 0.84 ? 0xf6e8ff : k === 0 ? shade(cap, 0.7) : shade(cap, 0.92 + t * 0.2 + hash3(x, y, z) * 0.1)));
    }
    m.cylinder(cx, cy, h - 2, r + 2, 1, MAT.flat(0xe6d2e8));
    door(m, '+y', cy + Math.floor(r), cx - 2, 0, { w: 3, h: 6, paint: MAT.planks(0x5f8a4a), frame: 0x4a3524 });
    for (const [f, at, u] of [['+x', cx + Math.floor(r), cy - 1], ['-x', cx - Math.floor(r), cy - 1], ['-y', cy - Math.floor(r), cx - 1]] as const) windowPane(m, f, at, u, 3, { w: 2, h: 3, frame: 0x4a3524 });
    m.box(cx + 3, cy - 3, h + 5, 2, 2, 8, MAT.stone(0x8a8580));
    // Kreis leuchtender Mondblüten
    const rx = 21, ry = 22, n = by(tier, [9, 11, 13, 15]);
    m.cylinder(rx, ry, 0, 7.4, 1, grass(0x5f9f52));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = Math.round(rx + Math.cos(a) * 6.5), y = Math.round(ry + Math.sin(a) * 6.5), k = 2 + (i % 2);
      const c = [0xa9d8ff, 0xd9b8ff, 0xffffff][i % 3]!;
      m.box(x, y, 1, 1, 1, k, MAT.flat(0x4c8a44)).set(x, y, k + 1, MAT.glow((i + frame) % 4 === 0 ? 0xffffff : c)).set(x + 1, y, k, MAT.glow(shade(c, 0.86))).set(x, y + 1, k, MAT.glow(shade(c, 0.92)));
    }
    if (tier === 0) m.box(rx - 1, ry - 1, 1, 3, 3, 4, rock(0x8f929c, 2)).set(rx, ry, 5, 0x9fb870);
    else { m.cylinder(rx, ry, 1, 3, 2, roundStone(rx, ry, 3, 0x9a9aa8, 2, 4)); crystal(m, rx, ry, 3, by(tier, [0, 7, 10, 13]), by(tier, [0, 1.6, 2, 2.4]), mix(0xa9c8ff, 0xffffff, frame % 2 ? 0.2 : 0)); }
    // Kräuterbeete
    const beds: readonly (readonly [number, number, RGB])[] = [[2, 20, 0x9b6fe0], [2, 25, 0x6fbf5a], [7, 25, 0xf0d85a], [7, 20, 0xe88ab0]];
    for (const [x, y, c] of beds.slice(0, tier + 2)) { m.box(x, y, 0, 4, 4, 2, MAT.flat(0x7a5232)); for (let i = 0; i < 16; i++) { const px = x + (i % 4), py = y + (i >> 2); m.set(px, py, 2, 0x4f8f3e); if ((px + py) % 2 === 0) m.set(px, py, 3, 0x5f9f48).set(px, py, 4, c); } }
    // Trockengestell mit Kräuterbündeln
    const dy = tier >= 2 ? 6 : 10;
    m.box(20, dy, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(29, dy, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(20, dy, 9, 10, 1, 1, MAT.flat(0xa8753f));
    for (let i = 0; i < 4; i++) m.box(21 + i * 2, dy, 5, 1, 1, 4, MAT.flat([0x7fae4a, 0xb58ae0, 0xd8c25a, 0x6f9a5a][i]!)).set(21 + i * 2, dy + 1, 6, 0x5f8a3a);
    if (tier >= 2) {
      // Gewächshaus
      const g = body(20, 8, 9, 7);
      m.box(g.x, g.y, 0, g.w, g.d, 2, MAT.stone(0xa8a29a)); m.box(g.x, g.y, 2, g.w, g.d, 6, (x, y) => ((x + y) % 3 === 0 ? 0xf2ead6 : hash3(x, y, 1) > 0.5 ? 0x9fdcc8 : 0xb9ecdc));
      m.hip(g.x - 1, g.y - 1, 8, g.w + 2, g.d + 2, (x, y) => ((x + y) % 3 === 0 ? 0xf2ead6 : MAT.glow(0xbff5d8) as RGB), 0.8);
      m.panel('+y', 14, 23, 0, 3, 6, MAT.flat(0x5f8a4a));
    }
    if (tier === 3) {
      // Mondtor
      for (const x of [16, 27]) m.box(x, 3, 0, 2, 2, 20, MAT.stone(0xb4b2c4));
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; for (const q of [5.6, 6.6]) m.box(Math.round(22 + Math.cos(a) * q), 3, Math.round(20 + Math.sin(a) * q), 1, 2, 1, MAT.flat(0xc6c4d4)); }
      for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) if (Math.hypot(i, k) < 4.2 && Math.hypot(i - 2, k - 1) > 3.2) m.set(22 + i, 4, 21 + k, MAT.glow(0xf4f0c8));
      lanternPost(m, 13, 29, 0, 7, 0xc9b8ff);
    }
    if (tier < 2) leafTree(m, 27, 4, 0, by(tier, [17, 20, 0, 0]), 4, 0x4a8f58, 4);
    bush(m, 4, 4, 0, 3, 0x4a8f58, 0xc8a8ff, 3);
    return m;
  },
};

// ═════════════════════════ Gebirge ═════════════════════════

const ironMine: BuildingModel = {
  frames: 4, fps: 6,
  smoke: (t) => (t >= 1 ? [[25, 25, by(t, [0, 19, 21, 23])]] : []),
  sparks: (t) => (t >= 1 ? [[25, 29, 4]] : []),
  build: ({ tier, frame }) => {
    const m = model(84);
    const stone = rock(0x86828a, 3);
    hill(m, body(1, 1, 29, 18), [[9, 6, by(tier, [22, 25, 28, 32]), 1.5], [22, 7, by(tier, [16, 18, 20, 22]), 1.4]], 2, (x, y, z, top) => {
      const vein = Math.abs(noise2(x + y, z * 1.6, 6, 4) - 0.5) < 0.055;
      if (vein) return hash3(x, y, z) > 0.7 ? 0xe08a5a : 0xb4553a;
      if (z === top && z < 16 && noise2(x, y, 4, 9) > 0.52) return shade(0x7a9450, 0.9 + hash3(x, y, 1) * 0.2);
      return paintAt(stone, x, y, z);
    });
    const beam = by(tier, [MAT.planks(0x9a6a3c), MAT.planks(0x8a5a32), MAT.stone(0xa9a4a0), MAT.stone(0xb9b2a8)]);
    adit(m, 11, 19, 7, 9, beam);
    if (tier >= 2) { m.box(5, 19, 11, 14, 2, 2, beam).box(9, 20, 9, 5, 1, 3, MAT.flat(0xb4553a)).box(10, 21, 10, 3, 1, 1, MAT.flat(COL.gold)); }
    vents(m, 7, MAT.planks(0x9a6a3c));
    rails(m, 8, 14, 30); mineCart(m, 9, 22, MAT.noisy(0xb4553a, 0.5));
    // Erzhaufen
    const heap = (x: number, y: number, r: number) => heightField(m, body(x - r, y - r, r * 2 + 1, r * 2 + 1), (i, j) => r * 1.3 - Math.hypot(i - x, j - y) * 1.2 + hash3(i, j, 2), (i, j, z) => (hash3(i, j, z) > 0.62 ? 0xc0603c : hash3(j, i, z) > 0.6 ? 0x6a6470 : 0x8f5a4a));
    heap(4, 25, 3); if (tier >= 1) heap(19, 28, 3);
    crate(m, 17, 21, 0, 3); lanternPost(m, 6, 29, 0, 8);
    m.line(16, 24, 0, 18, 25, 6, 0xb98a52).line(16, 25, 6, 20, 25, 6, 0xa9b4bf);
    if (tier >= 1) {
      // Schmelzofen
      tube(m, 25, 24, 0, 4, 9, roundStone(25, 24, 4, 0x77706e, 3, 4)); m.cone(25, 24, 9, 4.4, 6, roundStone(25, 24, 3, 0x6a6462, 3, 4));
      tube(m, 25, 24, 12, 1.6, by(tier, [0, 7, 9, 11]), MAT.bricks(0x8a5044));
      for (let k = 1; k < 5; k++) for (let i = -1; i <= 1; i++) if (k < 4 || i === 0) { put(m, '+y', 28, 25 + i, k, 0, MAT.glow(k < 2 ? 0xffe08a : (frame + i + k) % 2 ? 0xffa03c : COL.fire)); put(m, '+x', 29, 24 + i, k, 0, MAT.glow(k < 2 ? 0xffe08a : COL.fire)); }
    } else boulder(m, 25, 24, 0, 3, 3, 5, 0x86828a, 2);
    if (tier >= 2) headframe(m, 20, 8, by(tier, [0, 0, 14, 16]), by(tier, [0, 0, 20, 26]), frame, 0x8a5a32);
    if (tier === 3) {
      const b = body(23, 11, 7, 8); shell(m, b, 0, 14, MAT.stone(0x9a948e)); roof(m, b, 14, 'y', MAT.shingles(0x7d3f34), { steep: 1, over: 1, wall: MAT.stone(0x9a948e), trim: MAT.flat(0x5a2f28) });
      for (const f of ['+x', '+y'] as const) along(b, [f], 1, 2, (ff, at, u) => windowPane(m, ff, at, u, 9, { h: 4, arch: true }));
      wallBanner(m, '+y', 20, 4, 12, 3, 9, 0xb4553a); torch(m, '+y', 20, 18, 7); logPile(m, 28, 27, 0, 3, 1, 'y', 0x8a5a32, 3);
      for (let i = 0; i < 6; i++) m.box(14 + (i % 3) * 2, 29, Math.floor(i / 3), 2, 1, 1, MAT.flat(0x8f9aa6));
    }
    return m;
  },
};

const marbleQuarry: BuildingModel = {
  sparkle: (t) => [[8, 8, by(t, [22, 26, 30, 34])], [20, 26, 8]],
  build: ({ tier }) => {
    const m = model(70);
    const white: Paint = (x, y, z) => { const v = Math.abs(noise2(x - y + z * 0.7, z + x * 0.5, 6, 3) - 0.5); return v < 0.045 ? 0xb4bccb : shade(0xf3efe8, 0.95 + hash3(x >> 1, y >> 1, z >> 1) * 0.07); };
    ground(m, (x, y) => shade(0xded8cc, 0.9 + hash3(x, y, 1) * 0.16), 1, 0, 3, 2);
    // Abbauterrassen: zwei Wände umschließen den Boden des Bruchs
    const H = by(tier, [22, 26, 30, 34]);
    heightField(m, body(1, 1, 30, 30), (x, y) => {
      const jut = hash3(Math.floor((x - y) / 5), 3, 2) > 0.5 ? 1 : 0;
      const d = Math.min(x - 1 + jut + Math.max(0, y - 20) * 0.9, y - 1 + jut + Math.max(0, x - 20) * 0.9);
      const edge = Math.min(x, y) - 1, lv = d < 6 ? 3 : d < 9 ? 2 : d < 12 ? 1 : 0;
      if (Math.max(x, y) > 28 + noise2(x, y, 3, 1) * 3) return 1;
      return lv === 0 ? 1 : Math.round((H * lv) / 3) - (edge < 1 ? Math.round(H * 0.5 * Math.min(1, lv / 2)) + Math.floor(noise2(x, y, 4, 3) * 4) : edge < 3 ? Math.round(H * 0.24 * Math.min(1, lv / 2)) + Math.floor(noise2(x, y, 4, 8) * 3) : 0);
    }, (x, y, z, top) => (z === top ? (z > 4 && (Math.min(x, y) < 4 || noise2(x, y, 4, 5) > 0.7) ? shade(0x8db25c, 0.92 + hash3(x, y, 1) * 0.16) : 0xfbf8f2) : z % 4 === 3 ? 0xcfccd0 : (x + y) % 9 === 0 ? 0xd8d5d6 : paintAt(white, x, y, z)));
    // Zugeschnittene Blöcke
    const block = (x: number, y: number, z: number, w = 5, d = 4, h = 4) => m.box(x, y, z, w, d, h, (i, j, k) => (k === z + h - 1 ? 0xffffff : (i === x + w - 1 && j === y + d - 1) ? 0xd4d4d8 : paintAt(white, i, j, k)));
    block(5, 25, 1, 6, 5, 4); block(24, 28, 0, 4, 2, 3);
    if (tier >= 1) { block(6, 26, 5, 5, 4, 4); block(25, 22, 0, 5, 5, 5); }
    if (tier >= 2) block(26, 23, 5, 3, 3, 3);
    crane(m, 15, 14, 0, by(tier, [24, 28, 33, 37]), 11, 'y', MAT.flat(0xf6f3ee), 0xb07a42);
    ladder(m, '+y', 12, 20, 0, Math.round(H / 3)); ladder(m, '+x', 12, 17, 0, Math.round(H / 3));
    m.line(20, 24, 1, 23, 25, 6, 0xb98a52).box(20, 23, 0, 2, 2, 2, MAT.flat(COL.iron));
    if (tier >= 1) { for (let i = 0; i < 9; i++) m.box(14, 21 + i, 0, 6, 1, 2, MAT.flat(i % 2 ? 0x8a5a32 : 0xa8753f)); block(15, 22, 2, 4, 3, 3); }
    if (tier >= 2) { m.box(17, 15, 0, 9, 7, 3, white); figure(m, 21, 18, 3, 0xf4f0ea, tier === 3 ? COL.gold : null, tier === 3 ? COL.gold : 0xe4e0dc, tier === 3); }
    if (tier === 3) {
      for (const [x, y] of [[26, 5], [26, 11], [4, 26]] as const) column(m, x, y, Math.max(1, m.get(x, y, 9) ? 10 : 1), 14, 0xfbf8f2);
      m.box(25, 4, 24 - 9, 4, 11, 2, MAT.flat(0xfffdf8)).box(25, 4, 17, 4, 11, 1, MAT.flat(COL.gold)); wallBanner(m, '+x', 12, 21, 1, 3, 9, 0x5f7fa8);
    } else if (tier === 2) block(4, 20, 11, 4, 4, 4);
    bush(m, 29, 4, 0, 2.4, 0x5f9a44, undefined, 2); if (tier < 2) bush(m, 28, 11, 0, 2.6, 0x5f9a44, undefined, 5);
    return m;
  },
};

// ═════════════════════════ Fruchtbare Ebene ═════════════════════════

const grandFarm: BuildingModel = {
  frames: 8, fps: 6,
  smoke: (t) => (t >= 2 ? [[25, 5, 23]] : []),
  build: ({ tier, frame }) => {
    const m = model(64);
    const red = by(tier, [0xa8503c, 0xb0483a, 0xb8412f, 0xc23c2c]);
    // Reifes Korn in Reihen
    for (let y = 19; y < 31; y++) for (let x = 1; x < 31; x++) {
      if (tier >= 1 && x > 20 && y < 24) continue;
      const furrow = y % 4 === 3;
      m.set(x, y, 0, furrow ? 0x7a5232 : 0x8f6a3a);
      if (furrow) continue;
      const g = hash3(x, y, 3), k = 4 + Math.round(noise2(x, y, 5, 2) * 2 + g);
      m.box(x, y, 1, 1, 1, k, (_x, _y, z) => (z >= k - 1 ? (g > 0.6 ? 0xffe07a : 0xf0c04a) : 0xc49a3c));
    }
    // Die große Scheune mit Mansarddach
    const b = body(3, 3, 16, 13), h = by(tier, [9, 10, 11, 12]);
    const wood: Paint = (x, y, z) => shade(red, ((x + y) % 3 === 0 ? 0.8 : 1) * (0.95 + hash3((x + y) / 3 | 0, 1, z >> 3) * 0.1));
    shell(m, b, 0, h, wood);
    const white = MAT.flat(0xf6ecd8), tile = MAT.shingles(by(tier, [0x7a5a44, 0x6d5a58, 0x5f6474, 0x55637c]));
    for (let l = -1; l < b.d + 1; l++) for (let s = -2; s < b.w + 2; s++) {
      const t = Math.min(s + 2, b.w + 1 - s), z = t < 5 ? Math.floor(t * 1.7) : 7 + Math.floor((t - 4) * 0.5), end = l < 0 || l > b.d - 1;
      for (let k = end ? z - 1 : Math.max(0, z - 3); k <= z; k++) m.set(b.x + s, b.y + l, h - 2 + k, end ? white : tile);
      if (l === 0 || l === b.d - 1) for (let k = 2; k < z - 1; k++) m.set(b.x + s, b.y + l, h - 2 + k, wood);
    }
    quoins(m, b, 0, h, white);
    // Scheunentor mit weißem Kreuz
    const cross = (f: '+y' | '-y') => { for (let k = 0; k < 9; k++) for (let i = 0; i < 8; i++) { const e = i === 0 || i === 7 || k === 8 || k === 0 || i === k - 1 || i === 8 - k; put(m, f, wallAt(b, f), 7 + i, k, 0, e ? white : shade(red, 0.72)); } };
    cross('+y'); cross('-y'); windowPane(m, '+y', wallAt(b, '+y'), 10, h + 2, { w: 2, h: 3, frame: 0xf6ecd8 });
    for (const f of ['+x', '-x'] as const) along(b, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 3, { h: 3, frame: 0xf6ecd8 }));
    if (tier >= 1) {
      // Kornsilo
      const c = MAT.planks(0xc9b28a); tube(m, 25, 12, 0, 4.4, by(tier, [0, 18, 22, 25]), (x, y, z) => (z % 6 === 5 ? 0x8a8f98 : paintAt(c, x, y, z)));
      dome(m, 25, 12, by(tier, [0, 18, 22, 25]), 5, 5, MAT.metal(0x9fb0c0)); ladder(m, '+x', 29, 11, 0, 16);
      m.box(21, 20, 0, 9, 4, 1, MAT.flat(0x8f6a3a)); for (const x of [21, 25]) { m.box(x, 20, 1, 4, 3, 3, MAT.thatch(0xe0b84a)); m.box(x + 1, 20, 1, 1, 3, 3, MAT.flat(0x9a6a3c)); }
    } else { m.box(23, 9, 0, 6, 5, 5, MAT.thatch(0xe0b84a)).box(24, 10, 5, 4, 3, 2, MAT.thatch(0xe0b84a)); }
    if (tier >= 2) {
      // Windrad zum Schroten
      const x = by(tier, [0, 0, 11, 11]), y = 17, z = 29;
      m.box(x, 14, h + 8, 3, 3, z - h - 8, MAT.planks(0xa8753f)); m.hip(x - 1, 13, z, 5, 5, tile, 1); windWheel(m, x + 1, y + 1, z - 2, by(tier, [0, 0, 9, 11]), (frame * Math.PI) / 16, 0xf6ecd8);
      m.box(22, 2, 0, 7, 6, 11, MAT.timber(0xf0e4c8, 0x6b4226, 6, 0, 11)); roof(m, body(22, 2, 7, 6), 11, 'x', MAT.shingles(0xb5583a), { over: 1, steep: 1 }); chimney(m, 24, 4, 14, 8, 2); windowPane(m, '+x', 28, 4, 5);
    }
    // Vogelscheuche
    const vx = 8, vy = 26; m.box(vx, vy, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(vx - 3, vy, 7, 7, 1, 1, MAT.flat(0x4a6fb0)).box(vx - 1, vy, 5, 3, 1, 3, MAT.flat(0x4a6fb0)).box(vx - 1, vy - 1, 9, 3, 3, 2, MAT.flat(0xe8cf9a)).box(vx - 2, vy - 2, 11, 5, 5, 1, MAT.flat(0x8a5a32)).box(vx - 1, vy - 1, 12, 3, 3, 1, MAT.flat(0x9a6a3c));
    if (tier === 3) { flag(m, 4, 9, h + 4, 14, 0xe0a83c, frame >> 1, { len: 6, tall: 4 }); leafTree(m, 28, 28, 0, 14, 3.4, 0x6fae48, 3); m.box(20, 17, 0, 2, 2, 3, MAT.flat(0x8f9aa6)); for (const [x, y] of [[14, 29], [18, 27], [22, 29]] as const) { m.box(x, y, 0, 2, 2, 3, MAT.flat(0xef8f2f)).set(x, y, 3, 0x4f8f3a); } }
    return m;
  },
};

const vineyard: BuildingModel = {
  smoke: (t) => (t >= 1 ? [[6, 5, by(t, [0, 27, 30, 31])]] : []),
  build: ({ tier }) => {
    const m = model(70);
    // Hang in Stufen: hinten hoch, vorne flach
    const lvl = (y: number) => Math.max(1, 9 - Math.floor(Math.max(0, y - 13) / 6) * 3);
    heightField(m, body(1, 1, 30, 30), (_x, y) => lvl(y), (x, y, z, top) => (z === top ? (y > 13 && (y - 13) % 6 === 5 ? shade(0xcbb997, 0.96) : shade(0xa9713f, 0.9 + hash3(x, y, 1) * 0.18)) : paintAt(MAT.stone(0xcdbb98), x, y, z)));
    // Rebzeilen am Spalier
    for (let row = 0; row < 3; row++) {
      const y = 15 + row * 6, z = lvl(y), leaves = foliage(0x6a9f3a, z + 1, z + 7);
      for (let x = 3; x < 29; x++) {
        if (row === 1 && x > 14 && x < 18) continue;
        if (x % 5 === 3) m.box(x, y, z, 1, 1, 7, MAT.flat(0x8a5a32));
        for (let d = 0; d < 3; d++) for (let k = 2; k < 6; k++) {
          if (hash3(x, y + d, k) < 0.14 && k !== 3) continue;
          const fruit = d === 2 && k < 5 && hash3(x >> 1, y, k >> 1) > 0.52;
          m.set(x, y + d, z + k, fruit ? ((x + k) % 2 ? 0x7a3aa8 : 0x9a56c8) : paintAt(leaves, x, y + d, z + k));
        }
      }
    }
    for (let k = 0; k < 9; k++) m.box(15, 14 + k * 2, 0, 3, 2, Math.max(1, 10 - k), MAT.flat(shade(0xd8c8a6, k % 2 ? 1 : 0.93)));
    // Weingut
    const Z = 9, b = body(3, 3, by(tier, [13, 15, 16, 16]), 9), h = by(tier, [8, 9, 12, 13]), wall = by(tier, [0xe8d2a4, 0xf0dcae, 0xf4e2b8, 0xf8e8c4]);
    const terra = MAT.shingles(by(tier, [0xb8693f, 0xc06a3c, 0xcc6a38, 0xd66c36]));
    shell(m, b, Z, h, MAT.plaster(wall)); quoins(m, b, Z, h, MAT.stone(0xcdbb98));
    const top = roof(m, b, Z + h, 'x', terra, { steep: 0.75, over: 2, wall: MAT.plaster(wall), trim: MAT.flat(0x9a4f2c) });
    door(m, '+y', wallAt(b, '+y'), 8, Z, { w: 4, h: 6, paint: MAT.planks(0x5f7a3a), step: null });
    for (const f of ALL_FACES) along(b, [f], f[1] === 'y' ? 3 : 1, 2, (ff, at, u, i) => { if (!(ff === '+y' && i === 1)) windowPane(m, ff, at, u, Z + 3, { h: 3, frame: 0x5f7a3a }); });
    if (tier >= 2) for (const f of ALL_FACES) along(b, [f], f[1] === 'y' ? 4 : 2, 2, (ff, at, u) => windowPane(m, ff, at, u, Z + 8, { h: 2, frame: 0x5f7a3a }));
    if (tier >= 1) chimney(m, 5, 4, top - 3, 6, 2, MAT.stone(0xcdbb98));
    if (tier >= 1) for (const [x, z] of [[21, 0], [25, 0], [23, 4]] as const) { m.box(x, 5, Z + z, 4, 6, 4, (_i, j, k) => (j === 6 || j === 9 ? COL.iron : shade(0x9a5f34, k % 2 ? 1 : 0.9))); m.box(x + 1, 10, Z + z + 1, 2, 1, 2, MAT.flat(0xc99a60)); }
    else { barrel(m, 21, 6, Z); barrel(m, 25, 8, Z); }
    if (tier >= 2) {
      const t = body(23, tier === 3 ? 2 : 3, 7, 7), th = by(tier, [0, 0, 20, 26]);
      if (tier === 3) { m.carve(21, 2, Z, 10, 10, 12); shell(m, t, Z, th, MAT.plaster(wall)); quoins(m, t, Z, th, MAT.stone(0xcdbb98)); cornice(m, t, Z + th - 1, MAT.stone(0xcdbb98)); for (const f of ALL_FACES) for (const z of [4, 11, 18]) along(t, [f], 1, 3, (ff, at, u) => windowPane(m, ff, at, u, Z + z, { w: 3, h: 4, frame: 0x5f7a3a, arch: true })); m.hip(t.x - 2, t.y - 2, Z + th, 11, 11, terra, 0.8); m.box(26, 5, Z + th + 5, 1, 1, 4, MAT.flat(COL.gold)); barrel(m, 20, 9, Z); }
    }
    if (tier === 3) { // Laube mit Trauben
      for (const x of [20, 28]) for (const y of [10, 13]) m.box(x, y, Z, 1, 1, 7, MAT.flat(0xf0e4c8));
      m.box(19, 9, Z + 7, 11, 6, 1, (x, y) => (hash3(x, y, 2) > 0.7 ? 0x8a46b8 : hash3(x, y, 3) > 0.4 ? 0x6a9f3a : 0x86b84a)); lanternPost(m, 13, 13, Z, 6);
    }
    for (const [x, y] of [[27, 28], [3, 29]] as const) { m.cylinder(x, y, 1, 2, 2, MAT.flat(0xb98a52)).cylinder(x, y, 3, 1.6, 1, (i, j) => ((i + j) % 2 ? 0x7a3aa8 : 0x9a56c8)); }
    for (const y of [4, 5, 8, 11, 12, 13, 18, 19]) vine(m, 30, y, lvl(y) - 1, 3 + (y % 3));
    spire(m, body(17, 1, 5, 5), Z, by(tier, [16, 19, 22, 24]), foliage(0x3f7a44, Z, Z + 22), null); spire(m, body(1, 10, 4, 4), Z - 1, by(tier, [12, 14, 16, 18]), foliage(0x3f7a44, Z, Z + 16), null);
    return m;
  },
};

// ═════════════════════════ Küste ═════════════════════════

const sea = (frame: number): Paint => (x, y) => {
  const w = Math.sin((x * 0.9 + y * 0.5) + frame * 1.57) + Math.sin(y * 0.8 - x * 0.3 - frame * 1.57);
  return w > 1.45 ? 0xcdeffc : w > 0.7 ? 0x5fb6de : shade(0x3b92c8, 0.95 + hash3(x >> 1, y, 2) * 0.1);
};

const harbor: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: (t) => (t === 3 ? [[28, 4, 44]] : []),
  build: ({ tier, frame }) => {
    const m = model(72);
    m.box(1, 1, 0, 30, 30, 1, sea(frame));
    // Kai aus Quadern und Bohlen
    const quay = tier >= 2 ? MAT.stone(0xb4ab9a) : MAT.planks(0x9a7044), qd = 13;
    m.box(1, 1, 0, 30, qd, 4, quay).box(1, qd, 0, 9, 18, 4, quay).box(1, 1, 4, 30, qd, 1, tier >= 2 ? paving(0xcfc4ae, 4) : MAT.planks(0xb98a58)).box(1, qd, 4, 9, 18, 1, MAT.planks(0xb98a58));
    for (const [x, y] of [[9, 30], [9, 22], [18, 13], [28, 13]] as const) m.box(x, y, 0, 2, 2, 7, MAT.flat(0x6b4a30)).box(x, y, 7, 2, 2, 1, MAT.flat(0xe0d4bc));
    // Speicherhaus
    const b = body(3, 3, by(tier, [11, 13, 15, 16]), 8), h = by(tier, [8, 10, 14, 15]);
    const wall = tier >= 2 ? MAT.bricks(0xa8523c) : MAT.planks(by(tier, [0x8a6a4a, 0x4f7a96, 0, 0]));
    shell(m, b, 5, h, wall); if (tier >= 2) quoins(m, b, 5, h, MAT.flat(0xf0e4cc));
    roof(m, b, 5 + h, 'x', MAT.shingles(by(tier, [0x7d6a58, 0xb5583a, 0x3f6f9a, 0x2f6aa8])), { steep: 1.05, over: 1, wall, trim: MAT.flat(0xf0e4cc) });
    door(m, '+y', wallAt(b, '+y'), 5, 5, { w: 4, h: 6, step: null }); along(b, ['+y'], 3, 2, (ff, at, u, i) => { if (i > 0) windowPane(m, ff, at, u, 8, { h: 3, frame: 0xf0e4cc }); });
    for (const f of ['+x', '-x', '-y'] as const) along(b, [f], f === '-y' ? 3 : 1, 2, (ff, at, u) => windowPane(m, ff, at, u, 8, { h: 3, frame: 0xf0e4cc }));
    if (tier >= 2) along(b, ['+y', '-y'], 4, 2, (ff, at, u) => windowPane(m, ff, at, u, 14, { h: 3, frame: 0xf0e4cc }));
    // Fracht
    barrel(m, 3, 15, 5); barrel(m, 6, 14, 5); crate(m, 2, 20, 5, 4, 0xb98a52, MAT.noisy(0xc8d4e0, 0.3)); if (tier >= 1) { crate(m, 2, 25, 5, 5); crate(m, 3, 26, 10, 3); sack(m, 6, 18, 5); }
    // Schiffe am Kai
    const bob = frame === 1 || frame === 2 ? 1 : 0;
    if (tier === 0) ship(m, 20, 22, bob, 13, 6, 'x', { hull: 0x9a6233, stripe: 0x4f8ab0, masts: [{ at: 0, h: 19, w: 4 }], frame });
    if (tier === 1) ship(m, 20, 22, bob, 15, 7, 'x', { hull: 0x8a5230, stripe: 0xe0b04a, sail: 0xf6ecd8, emblem: 0xc2413b, masts: [{ at: 0, h: 25, w: 5 }], frame });
    if (tier === 2) ship(m, 20, 22, bob, 17, 8, 'x', { hull: 0x7d4a2c, stripe: 0xe0b04a, emblem: 0x2f6aa8, masts: [{ at: 2, h: 32, w: 6 }, { at: -5, h: 24, w: 4 }], frame });
    if (tier === 3) ship(m, 20, 22, bob, 18, 9, 'x', { hull: 0x74402a, stripe: COL.gold, sail: 0xfff6e2, emblem: 0xc2413b, masts: [{ at: 2, h: 37, w: 7 }, { at: -6, h: 28, w: 5 }], frame });
    if (tier === 1 || tier === 2) crane(m, 25, 8, 5, by(tier, [0, 16, 20, 0]), 8, 'y', MAT.planks(0xb98a52));
    if (tier === 3) {
      // Leuchtturm
      const lx = 26, ly = 6;
      for (let k = 0; k < 30; k++) m.cylinder(lx, ly, 5 + k, 4 - k * 0.055, 1, MAT.flat(shade(Math.floor(k / 6) % 2 ? 0xd2473c : 0xf6eee0, 0.95 + hash3(k, 1, 1) * 0.06)));
      m.cylinder(lx, ly, 35, 3.8, 1, MAT.flat(0x4a4650)).cylinder(lx, ly, 36, 2, 5, MAT.glow(0xffe68a)); for (const [i, j] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) m.box(lx + i, ly + j, 36, 1, 1, 5, MAT.flat(0x4a4650));
      m.cone(lx, ly, 41, 3.8, 4, MAT.flat(0xb8362e)).box(lx, ly, 45, 1, 1, 2, MAT.flat(COL.gold)); windowPane(m, '+y', ly + 4, lx - 1, 12, { h: 3, frame: null, sill: false }); door(m, '+x', lx + 4, ly - 1, 5, { w: 3, h: 6, step: null });
      flag(m, 4, 5, 22, 14, 0x2f6aa8, frame, { len: 7, tall: 4, accent: 0xffffff });
    }
    return m;
  },
};

const saltworks: BuildingModel = {
  frames: 8, fps: 5,
  smoke: (t) => [[8, 7, by(t, [18, 19, 23, 24])], ...(t >= 1 ? [[14, 7, by(t, [0, 19, 23, 24])] as [number, number, number]] : [])],
  sparkle: () => [[25, 10, 8]],
  build: ({ tier, frame }) => {
    const m = model(56);
    ground(m, (x, y) => shade(0xe2d3ac, 0.92 + hash3(x, y, 1) * 0.12), 1, 0, 3, 3);
    // Verdunstungsbecken, je eines heller eingedickt
    const pans: readonly (readonly [number, number])[] = [[2, 18], [12, 18], [22, 18], [2, 25], [12, 25], [22, 25]];
    pans.forEach(([x, y], i) => {
      if (tier === 0 && i === 2) return;
      m.box(x, y, 0, 9, 6, 2, MAT.planks(0xa07848));
      const c = [0x6fc4d0, 0xa8dcd8, 0xf0f6f6, 0xd4eeec, 0x8ad0d4, 0xf6b8b0][i]!;
      m.box(x + 1, y + 1, 1, 7, 4, 1, (a, b) => (hash3(a, b, i) > 0.82 ? 0xffffff : (a + b * 2 + frame) % 9 === 0 ? mix(c, 0xffffff, 0.6) : c));
    });
    const heap = (x: number, y: number, r: number) => heightField(m, body(x - r, y - r, r * 2 + 1, r * 2 + 1), (i, j) => r * 1.7 - Math.hypot(i - x, j - y) * 1.55 + hash3(i, j, 1) * 0.6, (i, j, z) => mix(0xffffff, 0xd4e2f0, hash3(i >> 1, j >> 1, z) * 0.6));
    heap(25, 11, by(tier, [3, 4, 4, 5])); if (tier >= 1) heap(20, 13, 3); if (tier >= 2) heap(28, 5, 3);
    m.line(20, 15, 1, 23, 12, 7, 0xb98a52);
    // Siedehaus
    const b = body(3, 3, by(tier, [13, 14, 15, 15]), 11), h = by(tier, [7, 8, 12, 13]);
    const wall = tier >= 2 ? MAT.timber(0xf2ead8, 0x5f6f7a, 7, 0, by(tier, [8, 8, 12, 13])) : MAT.planks(by(tier, [0x9a8468, 0x8fa0a4, 0, 0]));
    shell(m, b, 0, h, wall); m.box(b.x, b.y, 0, b.w, b.d, 2, MAT.stone(0xa8a29a));
    const top = roof(m, b, h, 'x', by(tier, [MAT.thatch(0xc9b070), MAT.shingles(0x8a9aa0), MAT.shingles(0x5f8a9a), MAT.shingles(0x4a8aa4)]), { steep: 0.95, over: 2, wall, trim: MAT.flat(0xe8e0cc) });
    for (const x of tier >= 1 ? [6, 13] : [7]) { chimney(m, x, 6, top - 5, 8, 3, MAT.bricks(0x9c5a44)); }
    // Offenes Tor mit dampfender Pfanne
    m.carve(6, 12, 2, 6, 2, 5).box(6, 11, 2, 6, 1, 5, MAT.flat(0x4a3440)).box(6, 12, 2, 6, 1, 1, MAT.glow(0xffa64d)).box(6, 12, 3, 6, 1, 2, MAT.flat(0x55585f)).box(6, 12, 5, 6, 1, 1, MAT.flat(0xffffff)); m.box(5, 13, 0, 1, 1, 8, MAT.flat(0x6b4a30)).box(12, 13, 0, 1, 1, 8, MAT.flat(0x6b4a30)).box(5, 13, 7, 8, 1, 1, MAT.flat(0x6b4a30));
    for (const f of ['+x', '-x', '-y'] as const) along(b, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 3, { h: 3 }));
    if (tier >= 2) along(b, ['+y', '-y'], 3, 2, (ff, at, u) => windowPane(m, ff, at, u, 8, { h: 3 }));
    sack(m, 14, 15, 0, 0xf0ead8); if (tier >= 1) { sack(m, 10, 15, 0, 0xf0ead8); crate(m, 18, 6, 0, 4, 0xb98a52, MAT.flat(0xffffff)); }
    if (tier >= 2) { // Schöpfrad treibt die Sole
      m.box(21, 3, 0, 4, 4, 18, MAT.planks(0xa8753f)); m.hip(20, 2, 18, 6, 6, MAT.shingles(0x4a8aa4), 1); windWheel(m, 23, 8, 16, by(tier, [0, 0, 8, 9]), (frame * Math.PI) / 16, 0xf6f0e0);
    }
    if (tier === 3) { m.box(4, 7, top + 1, 14, 1, 1, MAT.flat(COL.gold)); flag(m, 4, 9, top - 4, 14, 0x3f86a8, frame >> 1, { len: 6, tall: 4, accent: 0xffffff }); heap(17, 15, 2); wallBanner(m, '+x', 17, 7, 4, 3, 8, 0x3f86a8, 0xffffff); }
    return m;
  },
};

// ═════════════════════════ Wüste ═════════════════════════

const DUNE = 0xe6c582;
const sand = (seed: number) => (x: number, y: number): RGB => shade(DUNE, 0.94 + Math.sin((x + y * 1.6) * 0.7 + noise2(x, y, 6, seed) * 5) * 0.05 + hash3(x, y, 1) * 0.05);

const glassKiln: BuildingModel = {
  frames: 4, fps: 6,
  smoke: (t) => [[10, 10, by(t, [19, 22, 26, 29])]],
  sparks: () => [[10, 20, 5]],
  sparkle: () => [[25, 24, 8]],
  build: ({ tier, frame }) => {
    const m = model(64);
    ground(m, sand(2), 1, 0, 4, 9);
    const clay = by(tier, [0xc98f5a, 0xd09a62, 0xdca86c, 0xe6b678]), adobe = roundStone(10, 10, 8, clay, 4, 6), r = by(tier, [7, 8, 8, 8]), h = by(tier, [5, 6, 9, 11]);
    // Hauptofen
    m.cylinder(10, 10, 0, r + 1, 2, roundStone(10, 10, r, shade(clay, 0.8), 2, 5)); tube(m, 10, 10, 0, r, h, adobe);
    const domed: Paint = tier >= 2 ? (x, y, z) => ((x * 2 + y + z * 2) % 5 === 0 ? 0xf3e2b4 : shade(0x2f93b8, 0.92 + hash3(x, y, z) * 0.14)) : adobe;
    dome(m, 10, 10, h, r, r, domed, tier === 3 ? COL.gold : undefined, 8);
    if (tier >= 1) m.cylinder(10, 10, h, r + 0.7, 1, MAT.flat(tier >= 2 ? COL.gold : 0xf0d8a4));
    tube(m, 10, 10, h + r - 2, 2.6, by(tier, [9, 10, 11, 12]), roundStone(10, 10, 2.6, shade(clay, 0.88), 3, 4));
    // Glühender Schlund nach beiden Seiten
    const fire = (i: number, k: number): Paint => MAT.glow(k < 2 ? 0xfff0a8 : (i + k + frame) % 3 === 0 ? 0xffc04d : k > 3 ? 0xff6a2c : 0xff9238);
    for (const f of ['+y', '+x'] as const) {
      const at = 10 + Math.floor(r);
      for (let k = 0; k < 8; k++) for (let i = -4; i <= 4; i++) { const q = Math.hypot(i, Math.max(0, k - 3)); if (q < 3.4) put(m, f, at, 10 + i, k, 0, fire(i, k)); else if (q < 4.6) { put(m, f, at, 10 + i, k, 0, MAT.flat(shade(clay, 0.62))); put(m, f, at, 10 + i, k, 1, MAT.flat(shade(clay, 0.7))); } }
    }
    // Glaswaren auf dem Brettertisch
    const hues: readonly RGB[] = [0x6fd8e8, 0xff8a7a, 0x8fe08a, 0xffd45a, 0xb98aff];
    m.box(20, 22, 0, 10, 4, 3, MAT.planks(0x9a6a3c)); if (tier >= 1) m.box(20, 21, 3, 10, 1, 6, MAT.planks(0x8a5a32)).box(20, 22, 6, 10, 2, 1, MAT.planks(0xa8753f));
    for (let i = 0; i < 5; i++) { const x = 20 + i * 2; m.box(x, 24, 3, 1, 1, 2 + (i % 2), MAT.glow(hues[i]!)).set(x, 25, 3, MAT.glow(hues[(i + 1) % 5]!)); if (tier >= 1) m.box(x, 22, 7, 1, 1, 2, MAT.glow(hues[(i + 2) % 5]!)); }
    heightField(m, body(3, 22, 9, 8), (x, y) => 5 - Math.hypot(x - 7, y - 26) * 1.15, (x, y, z) => shade(0xf2d894, 0.92 + hash3(x, y, z) * 0.14));
    m.line(8, 27, 2, 11, 28, 7, 0x9a6a3c);
    palm(m, tier >= 2 ? 23 : 27, tier >= 2 ? 3 : 6, 0, by(tier, [17, 19, 29, 33]), 6, 2);
    if (tier >= 2) {
      const b = body(20, 4, 9, 10), wall = ashlar(0xe8cc94, 4, 6), bh = by(tier, [0, 0, 13, 15]);
      shell(m, b, 0, bh, wall); battlements(m, b, bh, MAT.flat(0xf3dfae), 2, 4); cornice(m, b, bh - 1, MAT.flat(0x2f93b8));
      dome(m, 24, 8, bh, 3.6, 4, tier === 3 ? MAT.glow(0x8fe6f0) : MAT.flat(0x2f93b8), 0xf3dfae, 6); m.box(24, 8, bh + 4, 1, 1, 3, MAT.flat(COL.gold));
      for (const f of ALL_FACES) along(b, [f], 1, 3, (ff, at, u) => { for (let k = 0; k < 7; k++) for (let i = 0; i < 3; i++) if (k < 6 || i === 1) put(m, ff, at, u + i, 4 + k, 0, MAT.glow(hues[(i + k) % 5]!)); });
      m.box(19, 15, 9, 11, 4, 1, MAT.cloth(0xc2413b, 0xf6ecd8, 2)); m.box(19, 18, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(29, 18, 0, 1, 1, 9, MAT.flat(0x8a5a32));
    } else { boulder(m, 21, 12, 0, 2, 2, 3, 0xd8a868, 3); bush(m, 28, 14, 0, 2, 0x7f9f4a, undefined, 3); }
    if (tier === 3) { // gläserne Weltkugel
      m.box(12, 23, 0, 6, 6, 3, ashlar(0xe8cc94)).box(13, 24, 3, 4, 4, 1, MAT.flat(COL.gold)); for (let k = -4; k <= 4; k++) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (Math.hypot(i, j, k) < 4.3) m.set(15 + i, 26 + j, 8 + k, MAT.glow(i > 0 && j > 0 && k > 1 && i + j < 5 ? 0xffffff : Math.sin(Math.atan2(j, i) * 2 + k * 0.9) > 0.45 ? 0xc8f6ff : Math.sin(Math.atan2(j, i) * 2 + k * 0.9) > -0.3 ? 0x5fc4ee : 0x3f7fe0)); m.box(15, 26, 12, 1, 1, 3, MAT.flat(COL.gold)); wallBanner(m, '+y', 13, 21, 3, 2, 8, 0xc2413b); }
    return m;
  },
};

const cactus = (m: Voxels, x: number, y: number, h: number): void => {
  const g = MAT.noisy(0x5a9a52, 0.2); m.box(x, y, 0, 2, 2, h, g).box(x - 2, y, h - 6, 2, 1, 1, g).box(x - 2, y, h - 6, 1, 1, 3, g).box(x + 2, y, h - 4, 2, 1, 1, g).box(x + 3, y, h - 4, 1, 1, 3, g).set(x, y, h, 0xff7aa0);
};
const gemMine: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: (t) => [[9, 20, 14], [22, 14, by(t, [10, 12, 14, 16])], [24, 26, 5]],
  build: ({ tier, frame }) => {
    const m = model(72);
    ground(m, sand(5), 1, 0, 4, 4);
    // Tafelberg mit Schichtbändern
    const bands: readonly RGB[] = [0xb0583a, 0xc46a40, 0xd98a52, 0xb8603c, 0xe0a066, 0xa8502f], H = by(tier, [20, 24, 28, 33]);
    hill(m, body(1, 1, 29, 18), [[9, 7, H, 0.55], [22, 8, H * 0.55, 0.5]], 7, (x, y, z, top) => {
      const c = bands[Math.floor((z + noise2(x, y, 6, 1) * 3) / 3) % 6]!;
      return shade(z === top ? mix(c, 0xf2cf94, 0.4) : c, 0.92 + hash3(x >> 1, y >> 1, z) * 0.14);
    }, 4);
    adit(m, 12, 19, 7, 9, by(tier, [MAT.planks(0x9a6a3c), MAT.planks(0x9a6a3c), ashlar(0xe8cc94), ashlar(0xf0d8a0)]), 0xffcf6b);
    vents(m, 7, MAT.planks(0xa8753f));
    rails(m, 9, 14, 30);
    // Edelsteinadern in der Wand
    const gems: readonly RGB[] = [0xff4d6a, 0x4d9aff, 0xff4d6a, 0x5fe0a0, 0xffb84d, 0xb46aff];
    const n = by(tier, [5, 8, 11, 15]);
    for (let i = 0; i < n; i++) {
      const wallY = i % 3 !== 2, u = wallY ? 3 + Math.floor(hash3(i, 1, 4) * 24) : 3 + Math.floor(hash3(i, 2, 4) * 13), z = 3 + Math.floor(hash3(i, 3, 4) * (H * 0.62));
      for (let q = 30; q > 0; q--) { const x = wallY ? u : q, y = wallY ? q : u; if (y > 18 || !m.get(x, y, z)) continue; const c = MAT.glow((i + frame) % 4 === 0 ? mix(gems[i % 6]!, 0xffffff, 0.45) : gems[i % 6]!); m.set(x, y, z, c).set(x, y, z + 1, MAT.glow(mix(gems[i % 6]!, 0xffffff, 0.4))); if (wallY) m.set(x + 1, y, z, c).set(x, y + 1, z, c); else m.set(x, y + 1, z, c).set(x + 1, y, z, c); break; }
    }
    for (let i = 0; i < n; i++) { const u = 4 + Math.floor(hash3(i, 5, 4) * 12), z = 9 + Math.floor(hash3(i, 6, 4) * (H * 0.5)), c = MAT.glow(gems[i % 6]!); for (let q = 0; q < 14; q++) { const x = i % 2 ? q : u, y = i % 2 ? u : q; if (m.get(x, y, z)) { m.set(x, y, z, c).set(x, y, z + 1, MAT.glow(mix(gems[i % 6]!, 0xffffff, 0.4))); break; } } }
    mineCart(m, 10, 23, (x, y) => MAT.glow(gems[(x + y * 2) % 6]!) as RGB);
    if (tier >= 1) { crate(m, 3, 22, 0, 5, 0xb98a52, (x, y) => MAT.glow(gems[(x * 2 + y) % 6]!) as RGB); m.box(18, 19, 12, 12, 6, 1, MAT.cloth(0x3a7ab0, 0xf6ecd8, 2)); for (const x of [18, 29]) m.box(x, 24, 0, 1, 1, 12, MAT.flat(0x8a5a32)); m.box(20, 21, 0, 8, 3, 3, MAT.planks(0x9a6a3c)); for (let i = 0; i < 4; i++) m.set(21 + i * 2, 22, 3, MAT.glow(gems[i]!)); }
    crystal(m, 22, 28, 0, by(tier, [5, 6, 8, 10]), by(tier, [1.3, 1.6, 2, 2.2]), 0xff4d6a); crystal(m, 26, 28, 0, by(tier, [4, 5, 6, 8]), by(tier, [1, 1.2, 1.5, 1.8]), 0x4d9aff);
    if (tier === 0) cactus(m, 25, 21, 9); else cactus(m, 4, 28, 9);
    if (tier >= 2) { ladder(m, '+y', 19, 21, 0, 11); headframe(m, 22, 7, Math.floor(H * 0.42), 18, frame, 0xa8753f, 0xd9a63c); }
    if (tier === 3) { for (const x of [5, 17]) { m.box(x, 19, 0, 3, 4, 14, ashlar(0xf0d8a0)).box(x, 19, 14, 3, 4, 1, MAT.flat(COL.gold)); crystal(m, x + 1, 21, 15, 7, 1.5, x === 5 ? 0xff4d6a : 0x4d9aff); } }
    return m;
  },
};

// ═════════════════════════ Alte Ruinen ═════════════════════════


const excavation: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: () => [[14, 15, 12]],
  build: ({ tier, frame }) => {
    const m = model(56);
    const dirt = (x: number, y: number, z: number): RGB => shade([0x8a6238, 0xa07444, 0x7a5430][Math.floor(z / 2) % 3]!, 0.93 + hash3(x, y, z) * 0.14);
    // Grube mit abgetreppten Wänden, vorne offen
    const px = 16, py = 17;
    heightField(m, body(1, 1, 30, 30), (x, y) => {
      const q = Math.max(Math.abs(x - px) / 12, Math.abs(y - py) / 12), open = x + y > 37 ? 1 : 7, e = Math.min(x, y, 31 - x, 31 - y);
      const h = q < 0.62 ? 1 : q < 0.8 ? Math.min(3, open) : q < 0.96 ? Math.min(5, open) : open;
      return e < 1 + noise2(x, y, 3, 2) * 1.6 ? Math.min(h, 2) : h;
    }, (x, y, z, top) => (z === top && top >= 5 ? shade(noise2(x, y, 4, 7) > 0.6 ? 0x9aa857 : 0xc2a468, 0.92 + hash3(x, y, 1) * 0.14) : z === 0 ? (paving(0xcbb98e, 4) as (x: number, y: number, z: number) => RGB)(x, y, z) : dirt(x, y, z)));
    // Mosaikboden und Säulen
    for (let y = 12; y < 22; y++) for (let x = 11; x < 21; x++) { const q = Math.max(Math.abs(x - 15.5), Math.abs(y - 16.5)); if (hash3(x, y, 8) > 0.12) m.set(x, y, 0, q > 4 ? 0x3f7f9a : (x + y) % 3 === 0 ? 0xd9a63c : q < 2 ? 0xc2553b : 0xe8dcc0); }
    column(m, 9, 9, 1, by(tier, [10, 14, 19, 23]), 0xdccfae, tier >= 1); column(m, 21, 9, 1, by(tier, [5, 9, 19, 23]), 0xdccfae, tier >= 2); column(m, 9, 21, 1, by(tier, [4, 6, 11, 23]), 0xdccfae, tier >= 3);
    if (tier >= 2) { m.box(8, 8, by(tier, [0, 0, 20, 24]), 16, 4, 2, ashlar(0xdccfae, 4, 6)); vine(m, 12, 12, by(tier, [0, 0, 21, 25]), 6); vine(m, 18, 12, by(tier, [0, 0, 21, 25]), 4); }
    m.box(12, 25, 1, 7, 2, 2, (x, _y, z) => shade(0xdccfae, (x + z) % 3 ? 1 : 0.86));
    // Das Heiligtum in der Mitte: vom Trümmerstück zum strahlenden Schrein
    if (tier === 0) m.box(14, 15, 1, 4, 3, 2, MAT.noisy(0xcfc4a4, 0.14)).box(15, 15, 3, 2, 2, 1, MAT.noisy(0xb9ad8c, 0.14));
    else {
      m.box(12, 13, 1, 8, 8, 1, ashlar(0xd8cca8, 2, 4)).box(13, 14, 2, 6, 6, 2, ashlar(0xe4d9b6, 2, 4));
      if (tier === 1) { m.box(15, 16, 4, 2, 2, 3, MAT.flat(0xc2703c)).box(14, 15, 5, 4, 4, 2, MAT.flat(0xd58a4c)).box(15, 16, 7, 2, 2, 1, MAT.flat(0x8a4a2a)).box(14, 18, 5, 4, 1, 1, MAT.flat(0xf0e4cc)); }
      else {
        // Schwebender Sternenkristall über goldenem Sockel
        const gold = MAT.flat(COL.gold), core = frame % 2 ? 0xa8f6fb : 0x7fe3ea;
        m.box(14, 15, 4, 4, 4, 1, gold).box(15, 16, 5, 2, 2, 1, gold); crystal(m, 15, 16, 7 + (frame === 1 || frame === 2 ? 1 : 0), tier === 3 ? 13 : 9, tier === 3 ? 3.2 : 2.3, core);
        if (tier === 3) { for (const [x, y] of [[12, 13], [18, 13], [12, 19], [18, 19]] as const) m.box(x, y, 2, 2, 2, 3, MAT.flat(0xf0e6c8)).box(x, y, 5, 2, 2, 2, MAT.glow(0xffb84d)); }
      }
    }
    // Absteckschnüre
    for (const [x, y] of [[7, 8], [24, 8], [7, 25]] as const) m.box(x, y, 1, 1, 1, 9, MAT.flat(0xe8dcc0)); m.box(7, 8, 9, 18, 1, 1, MAT.flat(0xc2413b)).box(7, 8, 9, 1, 18, 1, MAT.flat(0xc2413b));
    // Forscherzelt
    const tx = 3, ty = 25; for (let k = 0; k < 5; k++) m.box(tx, ty + k * 0.5, 7 + k, 7, Math.max(1, 5 - k), 1, (x, _y, z) => (x === tx || x === tx + 6 ? 0xe0d2b0 : z % 2 ? 0xf2e6c8 : 0xe6d8b6)); put(m, '+x', 9, 27, 7, 0, 0x5a4634); put(m, '+x', 9, 27, 8, 0, 0x5a4634);
    ladder(m, '+x', 5, 15, 1, 8); m.box(24, 24, 1, 5, 3, 3, MAT.planks(0x9a6a3c)).box(25, 24, 4, 2, 2, 1, MAT.flat(0xf6ecd0)); m.set(28, 25, 4, 0xc9803c); m.line(18, 28, 1, 20, 29, 7, 0xb98a52); crate(m, 13, 27, 1, 3, 0xb98a52, MAT.flat(0xd58a4c));
    crane(m, 27, 13, by(tier, [6, 6, 6, 6]), by(tier, [14, 16, 20, 24]), -8, 'x', MAT.noisy(0xb9b49c, 0.12));
    lanternPost(m, 29, 19, 6, 5); if (tier >= 2) { lanternPost(m, 5, 5, 7, 6); flag(m, 27, 4, 7, 16, 0x7a5ab0, frame, { len: 3, tall: 4 }); }
    if (tier === 3) { shell(m, body(3, 2, 10, 6), 7, 8, MAT.planks(0xb98a58)); roof(m, body(3, 2, 10, 6), 15, 'x', MAT.cloth(0xf0e4c8, 0x7a5ab0, 3), { steep: 0.8, over: 1, wall: MAT.planks(0xb98a58) }); windowPane(m, '+y', 7, 5, 10); windowPane(m, '+y', 7, 9, 10);  }
    return m;
  },
};

const relicVault: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: (t) => [[15, 26, 10], [15, 15, by(t, [22, 28, 36, 44])]],
  build: ({ tier, frame }) => {
    const m = model(72);
    const stone = ashlar(by(tier, [0xa8a084, 0xb4ab8c, 0xc4b996, 0xd4c8a2]), 4, 6), rune = [0x5fe0d8, 0x7ff0e6, 0xa8fff6, 0x7ff0e6][frame % 4]!;
    const mossy: Paint = (x, y, z) => (noise2(x + z, y, 4, 6) > by(tier, [0.6, 0.66, 0.74, 0.82]) ? shade(0x6f9a48, 0.9 + hash3(x, y, z) * 0.2) : paintAt(stone, x, y, z));
    // Stufensockel
    const steps = by(tier, [2, 2, 3, 3]);
    for (let i = 0; i < steps; i++) { const o = 2 + i * 2, w = 28 - i * 4; m.box(o, o - 1, i * 3, w, w, 3, mossy); cornice(m, body(o, o - 1, w, w), i * 3 + 2, MAT.flat(tier === 3 ? 0xe0cf9c : 0xbdb290), 0, 1); }
    const z0 = steps * 3, o = 2 + steps * 2 - 1, w = 28 - steps * 4 + 2, c = body(o + 1, o, w - 2, w - 2);
    const ch = by(tier, [10, 12, 15, 18]);
    shell(m, c, z0, ch, mossy); cornice(m, c, z0 + ch - 1, stone, 1, 2);
    // Freitreppe nach vorn
    for (let i = 0; i < steps * 3; i++) m.box(12, 28 - Math.floor(i * 0.62) - 1, 0, 8, 2, i + 1, MAT.flat(shade(0xd8cca8, i % 2 ? 1 : 0.9))); m.box(12, c.y + c.d, 0, 8, Math.max(1, 28 - c.y - c.d - Math.floor(steps * 1.86)), z0, stone);
    // Runentor
    const gate = (f: '+y' | '+x' | '-x' | '-y') => { const at = wallAt(c, f), mid = Math.round((f[1] === 'x' ? c.y + c.d / 2 : c.x + c.w / 2)) - 3; for (let k = 0; k < 9; k++) for (let i = 0; i < 6; i++) { if (k === 8 && (i === 0 || i === 5)) continue; const edge = i === 0 || i === 5 || k >= 7; const glyph = (i === 2 || i === 3) && k > 0 && (k * 3 + i) % 4 !== 0; put(m, f, at, mid + i, z0 + k, 0, edge ? MAT.flat(tier >= 2 ? COL.gold : 0x8a8068) : glyph ? MAT.glow(rune) : MAT.flat(0x3a3448)); } };
    for (const f of ALL_FACES) gate(f);
    if (tier === 0) { // eingestürzte Ecke
      m.carve(c.x + c.w - 5, c.y, z0 + 6, 7, 6, 12); m.box(26, 22, 0, 4, 3, 3, mossy).box(27, 26, 0, 3, 3, 2, mossy); m.box(c.x, c.y, z0 + ch, c.w - 6, c.d, 1, mossy);
    } else {
      dome(m, c.x + (c.w >> 1), c.y + (c.d >> 1), z0 + ch + 1, c.w / 2 - 0.5, by(tier, [0, 6, 8, 10]), tier === 3 ? MAT.metal(0x3f9a94) : mossy, tier >= 2 ? COL.gold : undefined, 8);
      const tx = c.x + (c.w >> 1), ty = c.y + (c.d >> 1), tz = z0 + ch + by(tier, [0, 7, 9, 12]);
      if (tier >= 2) { m.box(tx - 1, ty - 1, tz, 3, 3, 1, MAT.flat(COL.gold)); crystal(m, tx, ty, tz + 1 + (frame % 2), 8, 1.7, rune); } else m.box(tx - 1, ty - 1, tz, 3, 3, 2, stone);
    }
    // Säulen und Wächter
    for (const [i, [x, y]] of (tier === 3 ? [[28, 4], [28, 13], [28, 22]] : [[4, 28], [26, 28], [28, 8], [28, 18]]).entries() as Iterable<[number, [number, number]]>) { const full = tier >= 2 || i === 0; column(m, x, y, 0, full ? by(tier, [10, 12, 15, 18]) : 5 + i, 0xd8cca8, full); if (tier >= 2) m.box(x, y, by(tier, [0, 0, 15, 18]), 2, 2, 2, MAT.glow(tier === 3 ? rune : 0xffb84d)); }
    if (tier >= 1) { vine(m, c.x + 1, c.y + c.d, z0 + ch, 8); vine(m, c.x + 2, c.y + c.d, z0 + ch, 5); vine(m, c.x + c.w, c.y + 2, z0 + ch, 9); }
    if (tier === 3) { for (const x of [4, 22]) { m.box(x - 1, 25, 0, 5, 5, 3, stone).box(x, 26, 3, 3, 3, 13, stone).box(x - 1, 25, 16, 5, 5, 1, MAT.flat(COL.gold)); for (let k = 5; k < 15; k += 2) m.set(x + 1, 28, k, MAT.glow(rune)).set(x + 2, 27, k + 1, MAT.glow(rune)); crystal(m, x + 1, 27, 17, 6, 1.4, rune); } }
    if (tier < 3) leafTree(m, 4, 5, 0, by(tier, [18, 17, 16, 0]), 3.8, 0x5a9444, 3); bush(m, 9, 30, 0, 1.8, 0x5a9444, undefined, 6);
    return m;
  },
};

// ═════════════════════════ Nordlande ═════════════════════════

const snowGround = (m: Voxels, seed: number): void => ground(m, snow, 1, 0, 4, seed);

const furPost: BuildingModel = {
  smoke: (t) => [[11, 10, by(t, [22, 23, 25, 26])]],
  build: ({ tier }) => {
    const m = model(64);
    snowGround(m, 4);
    const b = body(4, 4, by(tier, [16, 18, 20, 20]), 13), h = by(tier, [6, 7, 9, 10]);
    const logs = MAT.logs(by(tier, [0x7a5236, 0x84563a, 0x8a5434, 0x92552f]));
    shell(m, b, 0, h, logs); m.box(b.x, b.y, 0, b.w, b.d, 1, MAT.stone(0x8a8f98));
    // Langhausdach, dick verschneit
    const shingle = MAT.shingles(by(tier, [0x6a5a50, 0x5f5560, 0x54586e, 0x4a5678]));
    const top = roof(m, b, h, 'x', (x, y, z) => (noise2(x, y * 1.4 + z, 6, 3) + (z - h) * 0.03 > 0.5 ? mix(0xffffff, 0xcfe0f2, hash3(x >> 1, y >> 1, z) * 0.6) : paintAt(shingle, x, y, z)), { steep: 1.3, over: 2, wall: logs, trim: MAT.flat(tier >= 2 ? 0xc2553b : 0x9a6a3c), ridge: MAT.flat(0xf6faff) });
    // Drachenköpfe an den Giebeln
    const my = b.y + 6;
    for (const [x, s] of [[b.x - 2, -1], [b.x + b.w + 1, 1]] as const) { const c = MAT.flat(tier >= 3 ? COL.gold : 0xa8703c); m.box(x, my, top - 1, 1, 1, 4, c).box(x + s, my, top + 2, 1, 1, 3, c).box(x + s * 2, my, top + 4, 1, 1, 2, c).set(x + s * 3, my, top + 4, c).set(x + s, my, top + 5, 0xc2413b); }
    m.box(10, 9, top - 3, 3, 3, 7, MAT.stone(0x7d828c)).box(10, 9, top + 4, 3, 3, 1, MAT.flat(0xf6faff));
    door(m, '+y', 16, 10, 0, { w: 4, h: 6, paint: MAT.planks(tier >= 2 ? 0xb5483a : 0x6a4428), frame: tier >= 3 ? COL.gold : 0xc99a60 });
    for (const u of [6, 17]) windowPane(m, '+y', 16, u, 3, { w: 2, h: 2, frame: 0xc99a60 }); for (const f of ['+x', '-x', '-y'] as const) along(b, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 3, { h: 2, frame: 0xc99a60 }));
    windowPane(m, '+x', wallAt(b, '+x'), 9, h + 3, { w: 3, h: 3, frame: 0xc99a60 });
    for (let i = 0; i < b.w; i += 2) for (let k = 0; k < 1 + (hash3(i, 1, 1) > 0.5 ? 2 : 0); k++) m.set(b.x + i, 18, h - 2 - k, 0xcdeeff);
    // Spannrahmen mit Fellen
    const pelts: readonly RGB[] = [0xa8683c, 0xd8c2a0, 0x6a4a36, 0x8f8f98, 0xf0ece4];
    const rack = (x: number, y: number, c: RGB) => { m.box(x, y, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(x + 6, y, 0, 1, 1, 9, MAT.flat(0x8a5a32)).box(x, y, 8, 7, 1, 1, MAT.flat(0x8a5a32)).box(x, y, 1, 7, 1, 1, MAT.flat(0x8a5a32)); for (let k = 2; k < 8; k++) for (let i = 1; i < 6; i++) if (!((k === 5 || k === 4) && (i === 1 || i === 5))) m.set(x + i, y, k, shade(c, i === 3 ? 0.8 : 0.95 + hash3(i, k, 2) * 0.14)); };
    rack(3, 28, pelts[0]!); rack(11, 29, pelts[1]!); if (tier >= 2) rack(19, 30, pelts[3]!);
    // Fellballen und Schlitten
    for (let i = 0; i < tier + 2; i++) m.box(25 + (i % 2) * 3, 17, Math.floor(i / 2) * 3, 3, 3, 3, MAT.noisy(pelts[i % 5]!, 0.2)).box(26 + (i % 2) * 3, 17, Math.floor(i / 2) * 3, 1, 3, 3, MAT.flat(0xe0b04a));
    if (tier >= 1) { m.box(20, 26, 1, 9, 1, 1, MAT.flat(0x9a6a3c)).box(20, 23, 1, 9, 1, 1, MAT.flat(0x9a6a3c)).set(29, 26, 2, 0x9a6a3c).set(29, 23, 2, 0x9a6a3c).box(21, 23, 2, 7, 4, 1, MAT.planks(0xb98a52)).box(22, 24, 3, 4, 3, 3, MAT.noisy(pelts[2]!, 0.2)); }
    pine(m, 28, 6, 0, by(tier, [24, 26, 30, 32]), 3.6, 0x2f6a58, 0.7, 2);
    if (tier === 3) { for (const x of [8, 15]) { m.box(x, 19, 0, 1, 1, 8, MAT.flat(0x8a5430)); torch(m, '+y', 18, x, 8); } wallBanner(m, '+x', wallAt(b, '+x'), 5, 1, 3, 7, 0x3a62b0); lanternPost(m, 20, 20, 0, 8); }
    return m;
  },
};

const silverMine: BuildingModel = {
  frames: 4, fps: 6,
  sparkle: (t) => [[8, 12, by(t, [18, 20, 24, 28])], [20, 18, 12], [23, 27, 5]],
  smoke: (t) => (t >= 1 ? [[26, 20, 18]] : []),
  build: ({ tier, frame }) => {
    const m = model(84);
    snowGround(m, 8);
    const base = rock(0x7f8ba4, 6);
    hill(m, body(1, 1, 29, 18), [[10, 6, by(tier, [26, 30, 35, 40]), 1.9], [22, 8, by(tier, [17, 19, 21, 24]), 1.5]], 11, (x, y, z, top) => {
      const v = noise2(x + y, z * 1.4, 5, 2);
      if (Math.abs(v - 0.5) < 0.05) return hash3(x, y, z) > 0.55 ? 0xf6fbff : 0xc4d2e2;
      if (z >= top - (z > 20 ? 5 : 1)) return mix(0xffffff, 0xd4e6f8, noise2(x + y, z, 6, 1) * 0.7);
      return paintAt(base, x, y, z);
    }, 4);
    adit(m, 11, 19, 7, 9, by(tier, [MAT.planks(0x8a6a50), MAT.planks(0x7a5a48), MAT.stone(0xb4c0d0), MAT.stone(0xc6d2e2)]), 0x9fe0ff);
    m.box(6, 19, by(tier, [11, 11, 11, 11]), 12, 2, 1, snow); for (let i = 0; i < 8; i++) if (hash3(i, 3, 3) > 0.3) m.box(8 + i, 20, 8 - (i % 3), 1, 1, 1 + (i % 3), MAT.flat(0xbfeaff));
    // Eiszapfen und Eisblöcke
    crystal(m, 4, 22, 0, by(tier, [7, 9, 11, 13]), 1.8, 0xa9e2ff, [0, 0], false); crystal(m, 6, 24, 0, by(tier, [4, 5, 7, 8]), 1.3, 0xc6eeff, [0, 0], false); crystal(m, 21, 20, 0, by(tier, [5, 7, 9, 10]), 1.6, 0xa9e2ff, [0, 0], false);
    vents(m, 7, MAT.planks(0x7a5a48), 0x9fe0ff);
    rails(m, 8, 14, 30); mineCart(m, 9, 24, (x, y) => (hash3(x, y, 1) > 0.4 ? 0xeef6ff : 0xb4c4d6));
    heightField(m, body(18, 23, 9, 8), (x, y) => 4.6 - Math.hypot(x - 22, y - 27) * 1.15 + hash3(x, y, 2) * 0.6, (x, y, z) => (hash3(x, y, z) > 0.55 ? 0xf0f6ff : hash3(y, x, z) > 0.6 ? 0x8f9cb4 : 0xc0cede)); m.set(22, 27, 5, MAT.glow(0xffffff));
    if (tier >= 1) { const b = body(24, 17, 6, 6); shell(m, b, 0, 7, MAT.logs(0x7a5236)); roof(m, b, 7, 'y', snow, { steep: 1, over: 1, wall: MAT.logs(0x7a5236), trim: MAT.flat(0x9a6a3c) }); windowPane(m, '+x', 29, 19, 3); door(m, '+y', 22, 25, 0, { w: 3, h: 5, step: null }); chimney(m, 26, 19, 11, 6, 2, MAT.stone(0x7d828c)); }
    else pine(m, 26, 21, 0, 20, 3.4, 0x2f6a58, 0.7, 4);
    pine(m, 3, 28, 0, by(tier, [12, 13, 14, 14]), 2.4, 0x2f6a58, 0.8, 7);
    if (tier >= 2) headframe(m, 21, 8, by(tier, [0, 0, 16, 18]), by(tier, [0, 0, 20, 25]), frame, 0x6f5a58, 0xd6e4f2);
    if (tier === 3) { for (const x of [4, 16]) { m.box(x, 19, 0, 3, 3, 15, MAT.stone(0xc6d2e2)).box(x, 19, 15, 3, 3, 1, MAT.flat(0xf6faff)).box(x + 1, 20, 16, 1, 1, 3, MAT.glow(0x9fe0ff)); } wallBanner(m, '+y', 21, 16, 5, 3, 8, 0x3f6fb8, 0xf6faff); wallBanner(m, '+y', 21, 4, 5, 3, 8, 0x3f6fb8, 0xf6faff); lanternPost(m, 28, 28, 0, 7, 0x9fe0ff); }
    return m;
  },
};

// ═════════════════════════ Magisches Hochland ═════════════════════════

const MYSTIC = 0x6a5f94;
const heather = (m: Voxels, seed: number): void => { ground(m, (x, y) => shade(mix(0x6f9a70, 0x9a78b8, noise2(x, y, 5, seed) * 0.9), 0.93 + hash3(x, y, 1) * 0.14), 1, 0, 4, seed); };

const crystalGrotto: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: (t) => [[8, 6, by(t, [28, 34, 42, 50])], [14, 18, 10], [25, 23, 12]],
  build: ({ tier, frame }) => {
    const m = model(84);
    const pulse = (c: RGB, i: number): RGB => mix(c, 0xffffff, [0, 0.14, 0.28, 0.14][(frame + i) % 4]!);
    heather(m, 3);
    const stone = rock(MYSTIC, 5);
    hill(m, body(1, 1, 29, 19), [[8, 7, by(tier, [17, 20, 23, 26]), 1], [23, 8, by(tier, [13, 15, 17, 20]), 1]], 5, (x, y, z, top) => (z === top && noise2(x, y, 4, 7) > 0.45 ? shade(0x8f6fc0, 0.9 + hash3(x, y, 1) * 0.2) : paintAt(stone, x, y, z)));
    // Grottenbogen mit leuchtendem Inneren
    const cx = 14, front = 19;
    for (let k = 0; k < 12; k++) for (let i = -6; i <= 6; i++) { const q = Math.hypot(i, Math.max(0, k - 5) * 1.05); if (q < 5.4) { m.carve(cx + i, front - 7, k, 1, 9, 1); m.set(cx + i, front - 7, k, MAT.glow(mix(0x3a2f7a, 0x8fe6ff, Math.max(0, 1 - q / 6)))); if (k === 0) m.box(cx + i, front - 7, 0, 1, 8, 1, (_x, y) => MAT.glow(mix(0x4a3a90, 0x7fd8f0, (y - 12) / 14 + (frame % 2) * 0.1)) as RGB); } else if (q < 6.8) m.box(cx + i, front - 1, k, 1, 2, 1, MAT.flat(shade(0x8d82b8, 0.9 + hash3(i, k, 1) * 0.24))); }
    for (const [i, [x, y, h]] of ([[10, 15, 5], [18, 16, 6], [12, 13, 4]] as const).entries()) crystal(m, x, y, 1, h, 1.2, pulse([0xff8bd8, 0x7fe3ea, 0xffffff][i]!, i));
    // Gewaltige Kristalle brechen aus dem Fels
    const big: readonly (readonly [number, number, number, number, number, RGB, [number, number]])[] = [
      [8, 6, 12, by(tier, [16, 19, 24, 30]), by(tier, [2.6, 3, 3.6, 4.2]), 0xa87bff, [0, 0]], [13, 5, 12, by(tier, [10, 13, 16, 20]), 2.2, 0x7fe3ea, [0.16, 0]], [4, 10, 10, by(tier, [9, 11, 13, 16]), 2, 0xff8bd8, [-0.1, 0.12]],
      [23, 8, 9, by(tier, [10, 13, 17, 22]), by(tier, [2, 2.4, 2.8, 3.2]), 0x6fd8f8, [0, 0]], [27, 11, 6, by(tier, [6, 8, 11, 13]), 1.8, 0xc58bff, [0.1, 0.06]],
    ];
    big.forEach(([x, y, z, h, r, c, lean], i) => { if (i < tier + 3) crystal(m, x, y, z, h, r, pulse(c, i), lean); });
    crystal(m, 25, 24, 0, by(tier, [8, 10, 12, 14]), by(tier, [1.8, 2, 2.4, 2.8]), pulse(0xff8bd8, 2)); crystal(m, 28, 27, 0, by(tier, [4, 5, 6, 8]), 1.4, pulse(0x7fe3ea, 1)); crystal(m, 4, 23, 0, by(tier, [6, 8, 9, 11]), 1.8, pulse(0x7fe3ea, 3));
    for (let i = 0; i < 9; i++) m.box(12 + (i % 2), 21 + i, 0, 5, 1, 1, MAT.flat(shade(0xb8b0d0, 0.92 + (i % 3) * 0.06)));
    if (tier >= 1) { m.box(18, 24, 0, 1, 1, 7, MAT.flat(0x7a5a8a)).box(9, 24, 0, 1, 1, 7, MAT.flat(0x7a5a8a)).box(18, 24, 7, 1, 1, 2, MAT.glow(0xffe08a)).box(9, 24, 7, 1, 1, 2, MAT.glow(0xffe08a)); crate(m, 20, 27, 0, 4, 0x9a7a5a, (x, y) => MAT.glow([0xff8bd8, 0x7fe3ea, 0xa87bff][(x + y) % 3]!) as RGB); }
    if (tier >= 2) for (const x of [6, 21]) { m.box(x, 19, 0, 3, 3, 13, MAT.stone(0x9a90c0)).box(x - 1, 18, 13, 5, 5, 1, MAT.flat(tier === 3 ? COL.gold : 0xb8b0d8)); crystal(m, x + 1, 20, 14, 6, 1.4, pulse(0xffe08a, x)); }
    if (tier === 3) for (let i = 0; i < 6; i++) { const a = ((i + frame / 4) / 6) * Math.PI * 2; const x = Math.round(8 + Math.cos(a) * 6.4), y = Math.round(7 + Math.sin(a) * 5.4); m.set(x, y, 34 + (i % 2) * 2, MAT.glow(0xffffff)).set(x, y, 33 + (i % 2) * 2, MAT.glow(0xd8b8ff)).set(x, y, 35 + (i % 2) * 2, MAT.glow(0xa8f0ff)); }
    return m;
  },
};

const essenceSpring: BuildingModel = {
  frames: 8, fps: 6,
  sparkle: (t) => [[15, 15, by(t, [18, 24, 30, 36])], [22, 22, 6], [8, 20, 6]],
  build: ({ tier, frame }) => {
    const m = model(72);
    heather(m, 9);
    const cx = 15, cy = 15, r = by(tier, [9, 10, 11, 11.5]), marble = by(tier, [0x8a86a4, 0x9a94b8, 0xb4aed0, 0xd4cee8]);
    const flow: Paint = (x, y) => {
      const dx = x - cx, dy = y - cy, a = Math.atan2(dy, dx), q = Math.hypot(dx, dy), s = Math.sin(a * 3 + q * 0.75 - (frame * Math.PI) / 4);
      return MAT.glow(s > 0.72 ? 0xe4fbff : s > 0.1 ? 0x86dcf6 : s > -0.6 ? 0x6aa4f0 : 0x9a7af0) as RGB;
    };
    // Stufenbecken
    m.cylinder(cx, cy, 0, r + 2.4, 1, roundStone(cx, cy, r + 2, shade(marble, 0.84), 2, 6)).cylinder(cx, cy, 0, r + 0.6, 4, roundStone(cx, cy, r, marble, 4, 5));
    const R = Math.ceil(r); for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) if (Math.hypot(x - cx, y - cy) < r - 0.8) { m.clear(x, y, 3); m.set(x, y, 2, flow); }
    if (tier >= 1) for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; if (i % 5 === 0) m.set(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 4, tier === 3 ? COL.gold : 0xe8e4f4); }
    // Quellstein und aufsteigende Essenz
    if (tier === 0) boulder(m, cx, cy, 0, 3.4, 3.4, 8, MYSTIC, 4);
    else { m.cylinder(cx, cy, 2, 3.4, 5, roundStone(cx, cy, 3, marble, 3, 4)).cylinder(cx, cy, 7, 4.6, 1, MAT.flat(shade(marble, 1.1))).cylinder(cx, cy, 8, 3.6, 1, flow); if (tier >= 2) m.cylinder(cx, cy, 9, 1.6, 6, roundStone(cx, cy, 2, marble, 3, 4)).cylinder(cx, cy, 15, 2.8, 1, MAT.flat(COL.gold)).cylinder(cx, cy, 16, 2, 1, flow); }
    const z0 = by(tier, [7, 9, 17, 17]), top = by(tier, [18, 24, 32, 40]);
    for (let k = z0; k < top; k++) { const t = (k - z0) / (top - z0), a = k * 0.62 - (frame * Math.PI) / 4, q = 0.6 + t * by(tier, [2, 2.4, 2.8, 3.2]); for (const o of [0, Math.PI]) { m.set(Math.round(cx + Math.cos(a + o) * q), Math.round(cy + Math.sin(a + o) * q), k, MAT.glow(o ? 0xb89aff : 0x9ff3ff)); } if (t < 0.55) m.set(cx, cy, k, MAT.glow(0xe4fbff)); }
    if (tier >= 1) for (let a = 0; a < 4; a++) { const c = Math.round(Math.cos((a * Math.PI) / 2)), s = Math.round(Math.sin((a * Math.PI) / 2)); for (let k = 0; k < 6; k++) m.set(cx + c * 5, cy + s * 5, 2 + k, MAT.glow((k + frame) % 3 ? 0x86dcf6 : 0xffffff)); }
    // Menhire im Kreis
    const n = by(tier, [4, 5, 6, 8]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.785, x = Math.round(cx + Math.cos(a) * 13), y = Math.round(cy + Math.sin(a) * 13), front = Math.cos(a) + Math.sin(a) > 0.6, h = (front ? 6 : by(tier, [11, 14, 18, 22])) + (i % 2) * 2;
      m.box(x - 1, y - 1, 0, 3, 3, h, rock(shade(MYSTIC, 1.16), i)).box(x - 1, y - 1, h, 2, 2, 1, MAT.flat(tier === 3 ? COL.gold : 0x8a7fb4));
      for (let k = 3; k < h - 1; k += 3) { m.set(x, y + 1, k, MAT.glow(0x8fe6ff)).set(x + 1, y, k, MAT.glow(0xc9a8ff)); if (tier >= 2) m.set(x + 1, y, k + 1, MAT.glow(0xc9a8ff)); }
    }
    // Schwebende Tropfen
    for (let i = 0; i < by(tier, [3, 5, 7, 9]); i++) { const a = i * 2.4, q = 4 + (i % 3) * 2, z = 6 + ((i * 5 + frame * 2) % 16); m.set(Math.round(cx + Math.cos(a) * q), Math.round(cy + Math.sin(a) * q), z, MAT.glow(i % 2 ? 0xd8c0ff : 0xb0f4ff)).set(Math.round(cx + Math.cos(a) * q), Math.round(cy + Math.sin(a) * q), z + 1, MAT.glow(0xffffff)); }
    for (let i = 0; i < 8; i++) { const x = 2 + Math.floor(hash3(i, 7, 1) * 28), y = 2 + Math.floor(hash3(i, 7, 2) * 28); if (Math.hypot(x - cx, y - cy) > r + 3) m.set(x, y, 1, 0x5f9a68).set(x, y, 2, MAT.glow(i % 2 ? 0xff9ae0 : 0xa8f0ff)); }
    if (tier >= 2) { crystal(m, 28, 28, 0, 9, 1.8, 0xb58bff); crystal(m, 3, 28, 0, 7, 1.4, 0x7fe3ea); }
    if (tier === 3) for (const [x, y] of [[3, 3], [28, 3]] as const) { blob(m, x, y, 10, 2.8, 2.8, 4, foliage(0xb07ad8, 6, 14, 0xffd0f0), 0.3, x); m.box(x, y, 0, 1, 1, 8, MAT.flat(0x6a4a6a)); }
    return m;
  },
};

export const REGIONAL_MODELS: ModelRegistry = {
  r_deepwood_lodge: deepwood, r_herb_glade: herbGlade, r_iron_mine: ironMine, r_marble_quarry: marbleQuarry, r_grand_farm: grandFarm, r_vineyard: vineyard,
  r_harbor: harbor, r_saltworks: saltworks, r_glass_kiln: glassKiln, r_gem_mine: gemMine, r_excavation: excavation, r_relic_vault: relicVault,
  r_fur_post: furPost, r_silver_mine: silverMine, r_crystal_grotto: crystalGrotto, r_essence_spring: essenceSpring,
};
