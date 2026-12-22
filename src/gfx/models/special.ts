import { COL, MAT, Voxels, hash3, mix, shade, type Face, type Paint, type RGB } from '../voxel';
import {
  ALL_FACES, along, ashlar, barrel, battlements, body, boulder, bush, chimney, column, cornice, crane, crate, crystal, dome, door, fence, figure, flag, ground,
  ladder, lanternPost, leafTree, paving, put, quoins, roof, rosette, roundStone, scaffold, shell, spire, tube, wallAt, wallBanner, windowPane, type Body,
} from './parts-special';
import type { BuildingModel, ModelRegistry, Tier } from './types';

const by = <T,>(tier: Tier, values: readonly [T, T, T, T]): T => values[tier];

// ═════════════════════════ Alchemielabor ═════════════════════════

const POTION = 0x6df28a;
/** Gläserner Rundkolben mit leuchtender Flüssigkeit; Blasen steigen mit `frame`. */
function flask(m: Voxels, x: number, y: number, z: number, r: number, neck: number, liquid: RGB, frame: number): void {
  for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const q = Math.hypot(i, j, k);
    if (q > r + 0.35) continue;
    const full = k <= r * 0.35;
    const bubble = full && hash3(i, j, k - frame) > 0.88;
    const spark = i === Math.round(r * 0.5) && j === Math.round(r * 0.5) && k > 0;
    m.set(x + i, y + j, z + r + k, spark ? MAT.glow(0xffffff) : full ? MAT.glow(bubble ? mix(liquid, 0xffffff, 0.65) : k === Math.floor(r * 0.35) ? mix(liquid, 0xffffff, 0.35) : liquid) : 0xc4e8ee);
  }
  const w = r > 3 ? 2 : 1;
  m.box(x - (w >> 1), y - (w >> 1), z + r * 2, w, w, neck, MAT.flat(0xd6f0f2)).box(x - 1, y - 1, z + r * 2 + neck, 3, 3, 1, MAT.flat(0xeaf8f8));
}

const alchemylab: BuildingModel = {
  frames: 4, fps: 4,
  smoke: (t) => [[7, 7, by(t, [33, 35, 37, 39])]],
  sparkle: (t) => (t >= 2 ? [[24, 9, by(t, [0, 0, 44, 58])], [26, 26, 12]] : [[26, 26, 10]]),
  build: ({ tier, frame }) => {
    const m = new Voxels(32, 32, 84);
    ground(m, paving(0xa9a2a0, 4), 1, 0, 2, 3);
    const h1 = by(tier, [9, 10, 11, 12]), h2 = by(tier, [7, 8, 9, 10]);
    const teal = by(tier, [0x4f7d6d, 0x3f8078, 0x2f8a86, 0x25959a]);
    const base = body(4, 5, tier === 0 ? 17 : 19, 15);
    shell(m, base, 0, h1, MAT.stone(0x8f8a94));
    if (tier >= 1) quoins(m, base, 0, h1, MAT.flat(0xc4bccb));
    // Obergeschoss kragt aus
    const up = body(base.x - 1, base.y - 1, base.w + 2, base.d + 2);
    shell(m, up, h1, 1, MAT.flat(COL.darkWood)).box(up.x, up.y, h1 + 1, up.w, up.d, h2, MAT.timber(tier >= 2 ? 0xe9dfd4 : 0xd9ccb0, 0x57405e, 7, h1 + 1, h2));
    const top = roof(m, up, h1 + h2 + 1, 'x', MAT.shingles(teal), { steep: 1.15, over: 2, wall: MAT.timber(0xd9ccb0, 0x57405e, 6, h1, 9), trim: MAT.flat(shade(teal, 0.62)), ridge: MAT.flat(tier >= 2 ? COL.gold : shade(teal, 0.6)) });
    if (tier >= 1) {
      // Leuchtende Dachgaube, dazu ein kupferner Abzug, bis der Turm seinen Platz einnimmt
      const dz = h1 + h2 + 1;
      m.box(12, 12, dz, 6, 8, 8, MAT.plaster(0xe9dfd4)).gable(11, 11, dz + 7, 8, 10, 'y', MAT.shingles(0x6d3fb0), MAT.plaster(0xe9dfd4), 1, 1);
      windowPane(m, '+y', 19, 14, dz + 3, { w: 2, h: 4, glass: 0xd79bff, frame: 0x3f3040 });
      if (tier === 1) m.cylinder(20, 8, dz + 4, 1.5, 13, MAT.metal(0xc8743c)).cylinder(20, 8, dz + 17, 2.4, 1, MAT.metal(0xe08c4c));
    }
    chimney(m, 6, 6, h1 + h2, top - h1 - h2 + 3, 4, MAT.bricks(0x86546a));
    // Tür, bunte Fenster
    door(m, '+y', wallAt(base, '+y'), 6, 0, { w: 4, h: 7, paint: MAT.planks(0x6d3f63), frame: 0x3f3040 });
    windowPane(m, '+y', wallAt(base, '+y'), 14, 3, { w: 3, h: 4, glass: 0x8df0a0, frame: 0x3f3040, arch: true });
    for (const f of ['+x', '-x', '-y'] as const) along(base, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 3, { w: 2, h: 3, glass: 0x8df0a0, frame: 0x3f3040 }));
    for (const f of ALL_FACES) along(up, [f], f[1] === 'y' ? 3 : 2, 2, (ff, at, u, i) => windowPane(m, ff, at, u, h1 + 3, { w: 2, h: 4, glass: [0xffcf6b, 0xd79bff, 0x8df0a0][(i + tier) % 3]!, frame: 0x3f3040 }));
    // Hängendes Kolbenschild
    m.box(12, 20, h1 + 0, 1, 6, 1, MAT.flat(0x3f3a45)).box(12, 24, h1 - 1, 1, 1, 1, MAT.flat(0x3f3a45));
    m.box(11, 23, h1 - 5, 3, 3, 3, MAT.glow(0xb879ff)).box(12, 24, h1 - 2, 1, 1, 1, MAT.flat(0xd6f0f2));
    // Der große Kolben auf dem Dreibein über der Glut
    const fx = 25, fy = 25, fr = by(tier, [3, 3, 4, 4]);
    m.cylinder(fx, fy, 0, fr + 1, 1, MAT.stone(0x77717c)).box(fx - 1, fy - 1, 1, 3, 3, 1, MAT.glow(frame % 2 ? COL.fire : 0xffa64d)).set(fx, fy, 2, MAT.glow(0xffe08a));
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.box(fx + i * fr, fy + j * fr, 0, 1, 1, 5, MAT.flat(0x3d3a45));
    flask(m, fx, fy, 3, fr, 3, POTION, frame);
    if (tier === 0) { barrel(m, 25, 5); crate(m, 24, 10, 0, 4, 0xb98a52, MAT.glow(0xd79bff)); }
    if (tier >= 1) {
      // Kupferne Destille mit geschwungenem Rohr
      const copper = MAT.metal(0xc8743c);
      m.cylinder(26, 15, 0, 3, 2, MAT.stone(0x77717c)).cylinder(26, 15, 2, 3.2, 5, copper);
      dome(m, 26, 15, 7, 3.2, 3, copper);
      m.box(26, 15, 10, 1, 1, 4, copper).line(26, 15, 13, 26, 21, 13, 0xe08c4c).line(26, 21, 13, 26, 23, 10, 0xc8743c);
      m.box(29, 15, 2, 1, 1, 2, MAT.glow(COL.fire));
      barrel(m, 26, 6); barrel(m, 23, 28);
    }
    if (tier >= 2) {
      // Rundturm mit gläsernem Kolbenhelm
      const tx = 23, ty = 8, th = by(tier, [0, 0, 32, 40]);
      tube(m, tx, ty, 0, 5, th, roundStone(tx, ty, 5, 0x9a93a4, 4, 4)).cylinder(tx, ty, th, 6.2, 1, MAT.flat(0xc4bccb)).cylinder(tx, ty, th - 1, 5.6, 1, MAT.flat(0x57405e));
      for (const [f, at, u] of [['+x', tx + 5, ty - 1], ['+y', ty + 5, tx - 1]] as const) for (let z = 14; z < th - 6; z += 10) windowPane(m, f, at, u, z, { w: 2, h: 4, glass: 0xd79bff, frame: null });
      const gr = tier === 3 ? 6 : 5;
      flask(m, tx, ty, th + 1, gr, 4, tier === 3 ? 0xb06bff : 0x72e6d8, frame);
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let k = 0; k < gr; k++) m.set(tx + i * Math.round(2.5 + k * 0.45), ty + j * Math.round(2.5 + k * 0.45), th + 1 + k, COL.gold);
      m.line(21, 14, h1 + h2 + 8, 23, 12, th - 3, 0xc8743c);
    }
    if (tier === 3) {
      wallBanner(m, '+y', wallAt(up, '+y'), 19, h1 + 1, 3, 8, 0x6d3fb0);
      lanternPost(m, 3, 26, 0, 8, 0xb9ffcb); lanternPost(m, 14, 28, 0, 8, 0xd79bff);
      bush(m, 4, 22, 0, 2, 0x4f9440, 0xd79bff, 2); bush(m, 8, 29, 0, 2, 0x4f9440, 0x8df0a0, 5);
      cornice(m, base, h1 - 1, MAT.flat(COL.gold), 1, 1);
    } else if (tier >= 1) bush(m, 4, 24, 0, 2.4, 0x4f9440, 0xd79bff, 2);
    return m;
  },
};

// ═════════════════════════ Magierturm ═════════════════════════

const magetower: BuildingModel = {
  frames: 8, fps: 5,
  sparkle: (t) => [[15, 15, by(t, [58, 70, 84, 100])], [15, 15, by(t, [36, 44, 54, 62])]],
  build: ({ tier, frame }) => {
    const m = new Voxels(32, 32, 116);
    const cx = 15, cy = 15;
    const hues: readonly RGB[] = [0x7fe3ea, 0xc58bff, 0xff8bd8, 0x8dffb0];
    const wall = by(tier, [0x8d88a0, 0x8f8aa8, 0x9692b4, 0xa39fc4]);
    const shaft = by(tier, [28, 36, 46, 54]), r = by(tier, [6, 6.5, 7, 7]);
    // Felssockel
    for (let i = 0; i < 9; i++) { const a = i * 0.7; boulder(m, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 0, 3.2, 3.2, 4 + hash3(i, 1, 1) * 4, 0x7d7a8c, i); }
    m.cylinder(cx, cy, 0, 10, 3, MAT.noisy(0x7d7a8c, 0.2)).cylinder(cx, cy, 3, r + 2, 2, roundStone(cx, cy, r + 2, shade(wall, 0.86)));
    for (let z = 3; z < shaft; z++) m.cylinder(cx, cy, z, r + (z < 12 ? (12 - z) * 0.14 : 0), 1, roundStone(cx, cy, r, wall, 4, 5));
    // Auskragende Kammer
    const room = by(tier, [10, 11, 12, 13]), R = r + 2.2;
    for (let k = 0; k < 4; k++) m.cylinder(cx, cy, shaft - 4 + k, r + k * 0.6, 1, MAT.flat(shade(0x5a4a78, 0.86 + k * 0.08)));
    tube(m, cx, cy, shaft, R, room, roundStone(cx, cy, R, mix(wall, 0xffffff, 0.12), 4, 6)).cylinder(cx, cy, shaft, R + 0.7, 1, MAT.flat(tier >= 2 ? COL.gold : 0x5a4a78)).cylinder(cx, cy, shaft + room, R + 1, 1, MAT.flat(tier >= 2 ? COL.gold : 0x5a4a78));
    // Fenster in Farben ohne Namen
    for (let a = 0; a < 8; a++) {
      const c = Math.cos((a * Math.PI) / 4), s = Math.sin((a * Math.PI) / 4);
      for (let k = 0; k < 6; k++) for (const w of a % 2 === 0 && k < 5 ? [-1, 0, 1] : [0]) {
        for (let q = R + 1; q > R - 2; q -= 0.5) { const x = Math.round(cx + c * q - s * w), y = Math.round(cy + s * q + c * w); if (m.get(x, y, shaft + 3 + k)) { m.set(x, y, shaft + 3 + k, MAT.glow(hues[(a + (k >> 1)) % 4]!)); break; } }
      }
    }
    for (let i = 0, z = 9; z < shaft - 8; z += 7, i++) {
      const f = (['+y', '+x', '-y', '-x'] as const)[i % 4]!;
      const at = (f[1] === 'x' ? cx : cy) + (f[0] === '+' ? 1 : -1) * Math.floor(r);
      windowPane(m, f, at, cx - 1, z, { w: 2, h: 4, glass: hues[i % 4]!, frame: null });
      const g = (['+x', '+y', '-x', '-y'] as const)[i % 4]!;
      windowPane(m, g, (g[1] === 'x' ? cx : cy) + (g[0] === '+' ? 1 : -1) * Math.floor(r), cx - 1, z + 3, { w: 2, h: 3, glass: hues[(i + 2) % 4]!, frame: null });
    }
    door(m, '+y', cy + Math.floor(r) + 2, cx - 2, 0, { w: 4, h: 9, paint: MAT.planks(0x5b3a7a), frame: tier >= 2 ? COL.gold : 0x4a3d62, step: MAT.flat(0xb7b2c8) });
    m.box(cx - 2, cy + Math.floor(r) + 3, 0, 4, 4, 2, MAT.flat(0xa8a3ba)).box(cx - 2, cy + Math.floor(r) + 6, 0, 4, 2, 1, MAT.flat(0xb7b2c8));
    // Geknickter Spitzhut
    const hat = by(tier, [22, 26, 30, 36]), z0 = shaft + room + 1, violet = by(tier, [0x5b4a86, 0x6447a0, 0x6a3fb4, 0x6f3ac8]);
    const hatPaint: Paint = (x, y, z) => {
      const k = z - z0;
      if (tier >= 1 && hash3(x >> 1, y >> 1, z >> 1) > 0.955) return MAT.glow(0xffe28a) as RGB;
      return shade(violet, (k % 3 === 0 ? 0.8 : 1) * (0.94 + hash3(x, y, z) * 0.12) + k * 0.006);
    };
    for (let k = 0; k < hat; k++) {
      const t = k / hat;
      const bend = t > 0.55 ? (t - 0.55) ** 1.5 * 22 : 0;
      const rr = (R + 2.6) * (1 - t) ** 1.12 + (k === 0 ? 0.6 : 0);
      m.cylinder(Math.round(cx + bend), Math.round(cy - bend * 0.35), z0 + k, Math.max(0.4, rr), 1, k === 2 && tier >= 1 ? MAT.flat(COL.gold) : hatPaint);
    }
    const tip = Math.round(0.45 ** 1.5 * 22);
    m.box(cx + tip - 1, cy - Math.round(tip * 0.35) - 1, z0 + hat - 1, 3, 3, 3, MAT.glow(frame % 4 < 2 ? 0xfff0a0 : 0xffd75e)).set(cx + tip, cy - Math.round(tip * 0.35), z0 + hat + 2, MAT.glow(0xffffff));
    // Seitentürmchen
    if (tier >= 2) {
      const sx = cx + 8, sy = cy + 6, sz = by(tier, [0, 0, 22, 26]);
      for (let k = 0; k < 6; k++) m.cylinder(sx - (5 - k) * 0.6, sy - (5 - k) * 0.5, sz + k, 0.8 + k * 0.45, 1, MAT.flat(shade(0x5a4a78, 0.8 + k * 0.05)));
      m.cylinder(sx, sy, sz + 6, 3, 9, roundStone(sx, sy, 3, mix(wall, 0xffffff, 0.12), 4, 4)).cylinder(sx, sy, sz + 14, 3.6, 1, MAT.flat(COL.gold));
      m.panel('+x', sx + 3, sy, sz + 8, 1, 4, MAT.glow(0xff8bd8)).panel('+y', sy + 3, sx, sz + 8, 1, 4, MAT.glow(0x7fe3ea));
      m.cone(sx, sy, sz + 15, 4.2, 12, MAT.shingles(violet)).set(sx, sy, sz + 27, COL.gold).set(sx, sy, sz + 28, COL.gold);
    }
    // Schwebende Kristalle kreisen um den Turm
    const n = by(tier, [2, 3, 4, 5]), orbit = by(tier, [11, 11.5, 12, 12]);
    for (let i = 0; i < n; i++) {
      const a = ((i + frame / 8) / n) * Math.PI * 2;
      const oz = by(tier, [18, 24, 30, 36]) + Math.round(Math.sin(a * 2 + i) * 2);
      const x = Math.round(cx + Math.cos(a) * orbit), y = Math.round(cy + Math.sin(a) * orbit), c = hues[i % 4]!;
      m.set(x, y, oz, MAT.glow(shade(c, 0.8))).box(x - 1, y, oz + 1, 3, 1, 2, MAT.glow(c)).box(x, y - 1, oz + 1, 1, 3, 2, MAT.glow(c)).set(x, y, oz + 3, MAT.glow(mix(c, 0xffffff, 0.5))).set(x, y, oz + 4, MAT.glow(0xffffff));
    }
    if (tier === 3) for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + frame * 0.1;
      if (i % 4 !== 3) m.set(Math.round(cx + Math.cos(a) * 13), Math.round(cy + Math.sin(a) * 13), shaft + 2 + Math.round(Math.cos(a - 0.8) * 4), MAT.glow(i % 2 ? 0x9ff3ff : 0xe0c4ff));
    }
    crystal(m, 5, 26, 0, by(tier, [5, 7, 9, 11]), 1.8, 0xb58bff, [0, 0]); crystal(m, 8, 28, 0, by(tier, [3, 4, 5, 7]), 1.2, 0x7fe3ea);
    if (tier >= 1) crystal(m, 27, 22, 0, by(tier, [0, 5, 7, 9]), 1.5, 0xff8bd8);
    bush(m, 4, 8, 0, 2.6, 0x3f8a5a, 0xc58bff, 1); bush(m, 26, 27, 0, 2.2, 0x3f8a5a, undefined, 4);
    return m;
  },
};

// ═════════════════════════ Kathedrale ═════════════════════════

const GLASS: readonly RGB[] = [0x6fb8ff, 0xff7d7d, 0xffd76b, 0xb58bff, 0x7be0a0];
/** Hohes Maßwerkfenster mit bunten Scheiben. */
function lancet(m: Voxels, f: Face, at: number, u: number, z: number, h: number, frame: RGB, seed: number, w = 2): void {
  windowPane(m, f, at, u, z, { w, h, glass: COL.window, frame, arch: true, sill: false });
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) put(m, f, at, u + i, z + k, 0, MAT.glow(GLASS[(Math.floor(k / 2) + i + seed) % 5]!));
}

const cathedral: BuildingModel = {
  sparkle: (t) => (t === 3 ? [[24, 28, 96], [13, 53, 78], [34, 53, 78]] : [[24, 54, by(t, [50, 62, 74, 78])]]),
  build: ({ tier }) => {
    const m = new Voxels(48, 64, 112);
    const stone = by(tier, [0xb5b0a6, 0xc0bbb0, 0xcdc8bd, 0xdcd7cb]), trim = shade(mix(stone, 0xffffff, 0.35), 1);
    const wall = MAT.stone(stone), slate = by(tier, [0x5d6b7c, 0x506a8a, 0x44679a, 0x3a62a8]);
    const tiles = MAT.shingles(slate), gold = tier >= 2 ? COL.gold : 0x8f7a4a;
    ground(m, paving(0xc2b8a6, 4), 1, 0, 1, 5);
    const nh = by(tier, [19, 22, 25, 28]), ah = Math.round(nh * 0.52);
    const nave = body(17, 8, 14, 46);
    // Chorapsis
    tube(m, 23, 9, 0, 6.6, nh - 4, roundStone(23, 9, 6.6, stone)).cone(23, 9, nh - 4, 7.8, 9, tiles);
    // Seitenschiffe mit Strebepfeilern
    if (tier >= 1) {
      const aisle = body(11, 14, 26, 38);
      shell(m, aisle, 0, ah, wall);
      for (let i = 0; i < 6; i++) { m.box(aisle.x - 1 + i, aisle.y - 1, ah + i, 1, aisle.d + 2, 1, tiles).box(aisle.x + aisle.w - i, aisle.y - 1, ah + i, 1, aisle.d + 2, 1, tiles).box(aisle.x + i, aisle.y, ah, aisle.w - i * 2, aisle.d, i, wall); }
      for (let i = 0; i < 5; i++) {
        const y = 16 + i * 7;
        for (const f of ['+x', '-x'] as const) if (y + 5 < 24 || y > 33) lancet(m, f, wallAt(aisle, f), y + 2, 3, ah - 5, trim, i);
        for (const s of [0, 1]) {
          const x = s ? aisle.x + aisle.w : aisle.x - 2;
          m.box(x, y - 1, 0, 2, 2, ah + 2, MAT.flat(shade(stone, 0.94))).box(x, y - 1, ah + 2, 2, 2, 1, MAT.flat(trim));
          if (tier >= 2) { spire(m, body(x, y - 1, 2, 2), ah + 3, 5, MAT.flat(trim), null); for (let k = 0; k < 8; k++) m.box(s ? x - 1 - k : x + 2 + k, y - 1, ah + 1 + k, 1, 1, 2, MAT.flat(trim)); }
        }
      }
    }
    shell(m, nave, 0, nh, wall);
    cornice(m, nave, nh - 1, MAT.flat(trim));
    for (let i = 0; i < 6; i++) for (const f of ['+x', '-x'] as const) lancet(m, f, wallAt(nave, f), 13 + i * 7, tier >= 1 ? ah + 6 : 6, tier >= 1 ? nh - ah - 8 : nh - 9, trim, i + 2);
    if (tier === 0) for (let i = 0; i < 6; i++) for (const x of [nave.x - 1, nave.x + nave.w]) m.box(x, 10 + i * 7, 0, 1, 2, nh - 4, MAT.flat(shade(stone, 0.92)));
    const ridge = roof(m, nave, nh, 'y', tiles, { steep: 1.35, over: 1, wall, trim: MAT.flat(trim), ridge: MAT.flat(gold) });
    // Querhaus
    if (tier >= 1) {
      const tr = body(5, 23, 38, 11);
      shell(m, tr, 0, nh, wall);
      quoins(m, tr, 0, nh, MAT.flat(trim));
      roof(m, tr, nh, 'x', tiles, { steep: 1.35, over: 1, wall, trim: MAT.flat(trim), ridge: MAT.flat(gold) });
      for (const f of ['+x', '-x'] as const) { rosette(m, f, wallAt(tr, f), 28, nh - 4, 3, GLASS, trim); for (const u of [25, 30]) lancet(m, f, wallAt(tr, f), u, 3, nh - 14, trim, u); }
      // Vierungsturm
      if (tier === 3) {
        const c = body(18, 22, 12, 12);
        shell(m, c, nh, ridge - nh + 9, wall);
        for (const f of ALL_FACES) for (let i = 0; i < 2; i++) lancet(m, f, wallAt(c, f), (f[1] === 'x' ? 24 : 20) + i * 5 - (f[1] === 'x' ? 0 : 0), ridge + 1, 6, trim, i);
        cornice(m, c, ridge + 8, MAT.flat(COL.gold));
        for (const x of [17, 29]) for (const y of [21, 33]) spire(m, body(x, y, 2, 2), ridge + 9, 7, MAT.flat(trim), null);
        spire(m, body(c.x + 1, c.y + 1, 10, 10), ridge + 9, 100 - ridge - 13, MAT.shingles(0x3f9a94));
      } else spire(m, body(21, 26, 6, 6), ridge - 2, by(tier, [0, 11, 16, 0]), tiles, gold);
    }
    // Westfassade (+y)
    if (tier < 2) {
      const tw = body(18, 47, 12, 11), th = by(tier, [34, 42, 0, 0]);
      shell(m, tw, 0, th, wall);
      quoins(m, tw, 0, th, MAT.flat(trim));
      for (const z of [nh - 2, th - 1]) cornice(m, tw, z, MAT.flat(trim));
      for (const f of ALL_FACES) for (const o of [2, 7]) { if (!(f === '-y')) lancet(m, f, wallAt(tw, f), (f[1] === 'x' ? tw.y : tw.x) + o, th - 9, 6, trim, o); }
      rosette(m, '+y', 57, 23, nh - 6, 3, GLASS, trim);
      door(m, '+y', 57, 21, 0, { w: 5, h: 8, frame: trim, paint: MAT.planks(0x7a3f2a) });
      spire(m, body(tw.x - 1, tw.y - 1, 14, 13), th, by(tier, [15, 22, 0, 0]), tiles, COL.gold);
    } else {
      const th = by(tier, [0, 0, 46, 52]), sh = by(tier, [0, 0, 19, 23]);
      m.box(16, 50, 0, 16, 7, nh + 6, wall);
      cornice(m, body(16, 50, 16, 7), nh + 6, MAT.flat(trim));
      battlements(m, body(16, 50, 16, 7), nh + 7, MAT.flat(trim), 2, 4);
      rosette(m, '+y', 56, 23, nh - 5, 5, GLASS, trim);
      door(m, '+y', 56, 20, 0, { w: 7, h: 11, frame: tier === 3 ? COL.gold : trim, paint: MAT.planks(0x7a3f2a) });
      put(m, '+y', 56, 23, 4, 0, 0x3f2218); for (let k = 0; k < 10; k++) put(m, '+y', 56, 23, k, 0, 0x4a2818);
      m.box(18, 58, 0, 11, 3, 1, MAT.flat(0xd8d2c4));
      for (const x0 of [7, 31]) {
        const t = body(x0, 48, 10, 11);
        shell(m, t, 0, th, wall);
        quoins(m, t, 0, th, MAT.flat(trim));
        for (const z of [ah + 3, nh + 6, th - 1]) cornice(m, t, z, MAT.flat(z === th - 1 && tier === 3 ? COL.gold : trim));
        for (const f of ALL_FACES) {
          const u = f[1] === 'x' ? t.y + 4 : t.x + 4;
          lancet(m, f, wallAt(t, f), u, 4, ah - 4, trim, 1);
          lancet(m, f, wallAt(t, f), u, ah + 6, nh - ah - 3, trim, 3);
          for (const o of [-2, 2]) lancet(m, f, wallAt(t, f), u + o, nh + 9, th - nh - 12, trim, 5 + o);
        }
        for (const x of [t.x - 1, t.x + t.w - 1]) for (const y of [t.y - 1, t.y + t.d - 1]) spire(m, body(x, y, 2, 2), th, 7, MAT.flat(trim), null);
        spire(m, body(t.x, t.y, t.w, t.d), th, sh, tiles, COL.gold);
        wallBannerIf(tier === 3, m, t.x + 3, 58, ah + 5);
      }
    }
    if (tier >= 1) for (const [x, y] of [[41, 44], [41, 54], [6, 40]] as const) if (tier < 3 || x > 9) { bush(m, x, y, 0, 2.6, 0x4a8c46, tier >= 2 ? 0xffffff : undefined, y); }
    if (tier === 3) { figure(m, 42, 15, 3, 0xd9d2c4, null, COL.gold, false); m.box(39, 13, 0, 7, 6, 3, MAT.stone(stone)); lanternPost(m, 14, 61, 0, 8); lanternPost(m, 33, 61, 0, 8); }
    if (tier === 0) { leafTree(m, 38, 48, 0, 20, 6, 0x5b9a44, 3); bush(m, 9, 50, 0, 3, 0x4a8c46, undefined, 2); for (let i = 0; i < 6; i++) m.box(36 + (i % 3) * 4, 16 + Math.floor(i / 3) * 6, 0, 2, 1, 3, MAT.flat(0xa9a6a0)); fence(m, 35, 12, 12, 'x'); }
    return m;
  },
};
function wallBannerIf(on: boolean, m: Voxels, u: number, at: number, z: number): void {
  if (on) wallBanner(m, '+y', at, u, z - 1, 4, 13, 0x2f5fc4);
}

// ═════════════════════════ Universität ═════════════════════════

const university: BuildingModel = {
  frames: 4, fps: 3,
  smoke: (t) => (t < 2 ? [[42, 8, by(t, [28, 30, 30, 30])]] : []),
  sparkle: (t) => (t === 3 ? [[52, 12, 58]] : []),
  build: ({ tier, frame }) => {
    const m = new Voxels(64, 48, 100);
    const brick = MAT.bricks(0xb0533f, 0xd0a68c), cream = 0xf0e4c8, trim = MAT.flat(cream);
    const green = by(tier, [0x5b8474, 0x4d8572, 0x3f8b7a, 0x35998a]), tiles = MAT.shingles(green);
for (let y = 18; y < 46; y++) for (let x = 19; x < 62; x++) {
      if (Math.abs(y - 31) < 3 || Math.abs(x - 40) < 3 || Math.hypot(x - 40, y - 31) < 8) m.set(x, y, 0, shade(0xd9c8a4, 0.94 + hash3(x, y, 1) * 0.12));
    }
    const h = by(tier, [16, 18, 24, 26]);
    const wing = (b: Body, axis: 'x' | 'y', fx: readonly Face[]) => {
      shell(m, b, 0, h, brick).box(b.x, b.y, 0, b.w, b.d, 2, MAT.stone(0xb9ad9a));
      quoins(m, b, 0, h, trim); cornice(m, b, h - 1, trim); if (tier >= 1) cornice(m, b, Math.floor(h / 2), trim, 0 + 1);
      for (const f of fx) {
        const len = f[1] === 'x' ? b.d : b.w;
        for (const z of [4, Math.floor(h / 2) + 3]) along(b, [f], Math.max(2, Math.floor(len / 6)), 2, (ff, at, u) => windowPane(m, ff, at, u, z, { w: 2, h: Math.floor(h / 2) - 6, frame: cream, arch: true }));
      }
      return roof(m, b, h, axis, tiles, { steep: 0.95, over: 2, wall: brick, trim, ridge: MAT.flat(tier >= 2 ? COL.gold : shade(green, 0.7)) });
    };
    const side = body(4, 14, 14, by(tier, [20, 28, 28, 28]));
    const back = body(4, 4, by(tier, [44, 54, 54, 54]), 14);
    wing(side, 'y', ['+x', '-x', '+y']);
    const top = wing(back, 'x', ALL_FACES);
    // Dachgauben
    for (let i = 0; i < by(tier, [2, 3, 2, 2]); i++) {
      const x = 23 + i * 9;
      m.box(x, 9, h + 1, 6, 8, 6, trim).panel('+y', 16, x + 2, h + 2, 2, 4, MAT.glow(COL.window));
      roof(m, body(x, 8, 6, 9), h + 7, 'y', tiles, { steep: 0.8, over: 1, wall: trim, trim });
    }
    // Säulenportikus mit Giebel vor dem Hauptflügel
    const px = by(tier, [26, 32, 32, 32]);
    m.box(px, 18, 0, 16, 5, 2, MAT.flat(0xded3bc)).box(px + 1, 23, 0, 14, 2, 1, MAT.flat(0xe8dec8));
    for (let i = 0; i < 4; i++) column(m, px + 1 + i * 4, 20, 2, h - 7, 0xf4ecda);
    m.box(px, 17, h - 5, 16, 6, 2, trim);
    roof(m, body(px, 16, 16, 7), h - 3, 'y', tiles, { steep: 0.62, over: 1, wall: trim, trim });
    if (tier >= 2) m.box(px + 7, 23, h - 2, 2, 1, 2, MAT.flat(COL.gold));
    door(m, '+y', 17, px + 6, 2, { w: 4, h: 7, frame: cream, step: null });
    // Uhrturm am Knick der Flügel
    if (tier >= 1) {
      const t = body(5, 5, 13, 13), th = by(tier, [0, 36, 50, 56]);
      shell(m, t, 0, th, brick); quoins(m, t, 0, th, trim);
      for (const z of [h, th - 13, th - 1]) cornice(m, t, z, z === th - 1 && tier === 3 ? MAT.flat(COL.gold) : trim);
      for (const f of ALL_FACES) {
        const c = 11, at = wallAt(t, f);
        for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) { const q = Math.hypot(i, k); if (q <= 4.4) put(m, f, at, c + i, th - 7 + k, 0, q > 3.5 ? (tier >= 2 ? COL.gold : cream) : MAT.glow(0xfff3cf)); }
        for (let k = 0; k <= 2; k++) put(m, f, at, c, th - 7 + k, 0, 0x3a2c36);
        put(m, f, at, c + 1, th - 7, 0, 0x3a2c36); put(m, f, at, c + 2, th - 7, 0, 0x3a2c36);
        if (th > 40) for (const o of [-3, 2]) windowPane(m, f, at, c + o, h + 5, { w: 2, h: th - h - 21, frame: cream, arch: true });
      }
      battlements(m, body(t.x - 1, t.y - 1, t.w + 2, t.d + 2), th, trim, 2, 4);
      spire(m, t, th, by(tier, [0, 14, 20, 24]), tiles, COL.gold);
    }
    // Bibliotheksrotunde
    if (tier >= 2) {
      const rx = 51, ry = 12, rh = h + 6;
      tube(m, rx, ry, 0, 9.4, rh, roundStone(rx, ry, 9.4, 0xe9dcc0, 5, 7)).cylinder(rx, ry, rh, 10.4, 1, trim).cylinder(rx, ry, h - 1, 10, 1, trim);
      for (let a = 0; a < 12; a++) {
        const c = Math.cos((a * Math.PI) / 6), s = Math.sin((a * Math.PI) / 6);
        for (let k = 0; k < 14; k++) for (const w of [-0.6, 0.6]) for (let q = 10; q > 7; q -= 0.5) { const x = Math.round(rx + c * q - s * w), y = Math.round(ry + s * q + c * w); if (m.get(x, y, 6 + k)) { if (k % 7 !== 6) m.set(x, y, 6 + k, MAT.glow(COL.window)); break; } }
      }
      dome(m, rx, ry, rh + 1, 9.2, tier === 3 ? 11 : 8, MAT.metal(tier === 3 ? 0x43a893 : 0x5c9a86), tier === 3 ? COL.gold : 0x3f7a6a, 10);
      const dz = rh + 1 + (tier === 3 ? 11 : 8);
      m.cylinder(rx, ry, dz, 2.6, 5, trim).cylinder(rx, ry, dz + 1, 2, 3, MAT.glow(COL.window)).cone(rx, ry, dz + 5, 3.4, 4, MAT.flat(tier === 3 ? COL.gold : 0x3f7a6a)).box(rx, ry, dz + 8, 1, 1, 3, MAT.flat(COL.gold));
    } else chimney(m, 41, 7, h, top - h + 2, 3);
    // Innenhof
    if (tier >= 2) { m.cylinder(40, 31, 0, 4, 2, MAT.stone(0xcabfa9)); m.box(37, 28, 2, 7, 7, 4, MAT.stone(0xd8cdb6)); figure(m, 40, 32, 6, tier === 3 ? 0xd9a63c : 0x6fa394, null, tier === 3 ? 0xffe98f : 0x8fc2b0, false); }
    else { leafTree(m, 40, 31, 0, 24, 7, 0x5f9f44, 2); }
    leafTree(m, 54, 39, 0, by(tier, [16, 20, 22, 22]), by(tier, [5, 6, 6, 6]), 0x6aa844, 6);
    if (tier >= 1) leafTree(m, 27, 40, 0, 18, 5.5, 0x559a48, 9);
    for (const x of [48, 32]) { m.box(x, 26, 0, 5, 2, 2, MAT.planks(0x9a6a3c)); }
    if (tier >= 1) for (let i = 24; i < 60; i++) if (Math.abs(i - 40) > 4) m.box(i, 45, 0, 1, 1, 3, MAT.leaves(0x4a8c46));
    if (tier >= 1) { lanternPost(m, 35, 43, 0, 8); lanternPost(m, 45, 43, 0, 8); }
    if (tier === 3) { flag(m, 24, 26, 0, 24, 0x7a2f8a, frame, { len: 8, tall: 5, accent: COL.gold }); flag(m, 24, 36, 0, 24, 0x2f5fc4, frame + 1, { len: 8, tall: 5, accent: COL.gold }); wallBanner(m, '+y', 41, 9, 5, 4, 13, 0x7a2f8a); }
    return m;
  },
};

// ═════════════════════════ Observatorium ═════════════════════════

const observatory: BuildingModel = {
  frames: 8, fps: 4,
  sparkle: (t) => [[23, 36, by(t, [36, 44, 58, 66])]],
  build: ({ tier, frame }) => {
    const m = new Voxels(48, 48, 92);
    const cx = 23, cy = 21, r = by(tier, [11, 12, 13, 14]), h = by(tier, [15, 20, 27, 32]);
    const stone = by(tier, [0xb8a98e, 0xc9b999, 0xd8c9a8, 0xe6d8b8]), night = by(tier, [0x7a6a52, 0x3f5a86, 0x2f4688, 0x27398c]);
    const trim = MAT.flat(tier >= 2 ? COL.gold : 0xeee2c8);
    if (tier >= 2) ground(m, paving(0xc2b6a4, 5), 1, 0, 2, 8);
    else m.cylinder(cx, cy, 0, r + 6, 1, paving(0xc2b6a4, 4)).box(cx - 3, cy + r + 5, 0, 7, 9, 1, paving(0xc2b6a4, 4));
    if (tier >= 1) { m.cylinder(cx, cy, 0, r + 6, 3, roundStone(cx, cy, r + 6, shade(stone, 0.86))).cylinder(cx, cy, 3, r + 5.4, 1, paving(0xd8ccb6, 4)); }
    // Seitenflügel
    if (tier >= 2) for (const b of [body(3, 14, 12, 15), body(31, 14, 13, 15)]) {
      shell(m, b, 0, 17, ashlar(stone)); quoins(m, b, 0, 17, trim); cornice(m, b, 16, trim);
      for (const f of ALL_FACES) along(b, [f], 2, 2, (ff, at, u) => windowPane(m, ff, at, u, 6, { w: 2, h: 6, glass: 0xffdf8f, frame: 0x7a6a5a, arch: true }));
      m.hip(b.x - 2, b.y - 2, 17, b.w + 4, b.d + 4, MAT.shingles(night), 0.9);
      m.box(b.x + Math.floor(b.w / 2), 21, 24, 1, 1, 4, MAT.flat(COL.gold)).box(b.x + Math.floor(b.w / 2) - 1, 20, 28, 3, 3, 3, MAT.glow(0xffe9a6));
    }
    tube(m, cx, cy, 0, r, h, roundStone(cx, cy, r, stone, 5, 7)).cylinder(cx, cy, h - 1, r + 1, 2, trim).cylinder(cx, cy, Math.floor(h * 0.5), r + 0.6, 1, trim);
    for (let a = 0; a < 12; a++) {
      const ang = (a * Math.PI) / 6 + 0.26, c = Math.cos(ang), s = Math.sin(ang);
      for (const z0 of tier >= 2 ? [Math.floor(h * 0.5) + 4] : [Math.floor(h * 0.5) + 3]) for (let k = 0; k < Math.min(7, h * 0.5 - 6); k++) for (const w of [-0.6, 0.6]) for (let q = r + 1; q > r - 3; q -= 0.5) {
        const x = Math.round(cx + c * q - s * w), y = Math.round(cy + s * q + c * w);
        if (m.get(x, y, z0 + k)) { m.set(x, y, z0 + k, MAT.glow(a % 2 ? 0xffdf8f : 0x9fd4ff)); break; }
      }
    }
    // Sternenkuppel mit Spalt
    const dh = Math.round(r * 0.92), z0 = h + 1;
    dome(m, cx, cy, z0, r, dh, (x, y, z) => {
      const star = tier >= 1 && hash3(x, y, z) > (tier === 3 ? 0.93 : 0.95);
      return star ? MAT.glow(0xfff0b0) as RGB : shade(night, 0.95 + hash3(x >> 1, y >> 1, z >> 1) * 0.12);
    }, tier === 0 ? 0x5a4a38 : tier === 1 ? 0x9fb4d8 : COL.gold, 8);
    const slit = 3;
    for (let k = 2; k <= dh + 1; k++) for (let y = cy + 2; y <= cy + r + 1; y++) for (let i = 0; i < slit; i++) {
      if (!m.get(cx - 1 + i, y, z0 + k)) continue;
      const deep = Math.hypot(y - cy, (k * r) / dh) < r - 3;
      if (!deep) m.clear(cx - 1 + i, y, z0 + k); else m.set(cx - 1 + i, y, z0 + k, MAT.glow(0x6a4a9a));
    }
    // Teleskop ragt nach links oben aus dem Spalt
    const len = by(tier, [18, 21, 24, 27]), tz = z0 + 3, brass = by(tier, [0xc48a50, 0xdaa04a, 0xf0b545, 0xffc84a]);
    for (let i = 0; i <= len; i++) {
      const y = cy + 3 + i * 0.74, z = tz + i * 0.68, w = i > len * 0.66 ? (tier >= 2 ? 3 : 2) : i > len * 0.3 ? 2 : 1;
      for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) if (Math.abs(a) + Math.abs(b) <= w + (w > 1 ? 1 : 1)) {
        const ring = i % 7 === 0 || i === len || i === Math.ceil(len * 0.66);
        m.set(cx + a, y, z + b, i === len && Math.abs(a) + Math.abs(b) < w ? MAT.glow(0xaee6ff) : shade(brass, ring ? 0.68 : a > 0 ? 0.84 : b > 0 ? 1.2 : 1));
      }
    }
    // Portal
    const py = cy + Math.floor(r);
    if (tier >= 1) {
      m.box(cx - 5, py - 1, 0, 11, 6, 13, ashlar(stone)); quoins(m, body(cx - 5, py - 1, 11, 6), 0, 13, trim);
      roof(m, body(cx - 5, py - 3, 11, 8), 13, 'y', MAT.shingles(night), { steep: 0.9, over: 1, wall: ashlar(stone), trim });
      door(m, '+y', py + 4, cx - 2, 1, { w: 5, h: 8, frame: tier >= 2 ? COL.gold : COL.darkWood, paint: MAT.planks(0x34508a) });
      m.box(cx - 4, py + 6, 0, 9, 3, 1, MAT.flat(0xe0d6c4));
    } else door(m, '+y', py, cx - 2, 0, { w: 4, h: 8 });
    // Armillarsphäre
    const ax = 39, ay = 38, ar = by(tier, [0, 4, 5, 6]);
    if (tier >= 1) {
      m.cylinder(ax, ay, 0, 4, 2, MAT.stone(0xa89c8a)).cylinder(ax, ay, 2, 1.4, 4, MAT.flat(0xd6cab4));
      const c0 = 6 + ar, spin = (frame / 8) * Math.PI;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2, c = Math.cos(a) * ar, s = Math.sin(a) * ar;
        m.set(ax + c, ay + s, c0 + c * 0.35, COL.gold).set(ax + Math.cos(spin) * c, ay + Math.sin(spin) * c, c0 + s, 0xf6cf6a).set(ax + Math.cos(spin + 1.57) * c, ay + Math.sin(spin + 1.57) * c, c0 + s, 0xc98f3e);
      }
      m.box(ax - 1, ay - 1, c0 - 1, 3, 3, 3, MAT.glow(0x8fd6ff));
    } else { m.box(38, 37, 0, 1, 1, 7, MAT.flat(COL.wood)).box(36, 35, 7, 5, 5, 1, MAT.flat(0xc9b28a)).line(38, 37, 8, 41, 37, 10, COL.gold); }
    if (tier >= 2) { m.cylinder(8, 38, 0, 5, 1, paving(0xe2d8c4, 3)); for (let i = 0; i < 12; i++) m.set(8 + Math.cos(i * 0.5236) * 4, 38 + Math.sin(i * 0.5236) * 4, 1, COL.gold); m.line(8, 38, 1, 8, 35, 6, COL.gold).line(8, 38, 1, 8, 38, 6, COL.gold); }
    else bush(m, 8, 38, 0, 3.4, 0x4f9440, undefined, 3);
    if (tier === 3) for (const [x, y] of [[13, 42], [33, 42], [44, 32]] as const) lanternPost(m, x, y, 0, 9, 0x9fd4ff);
    bush(m, 41, 8, 0, 3, 0x4f9440, tier >= 2 ? 0x9fb4ff : undefined, 1); bush(m, 6, 8, 0, 3, 0x589a45, undefined, 2);
    return m;
  },
};

// ═════════════════════════ Hofmanufaktur ═════════════════════════

/** Goldene Krone mit Edelsteinen, frei schwebend zwischen zwei Schritten. */
function crown(m: Voxels, cx: number, cy: number, z: number, r: number, frame: number): void {
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, peak = i % 8 === 0;
    m.set(x, y, z, 0xc98a24).set(x, y, z + 1, i % 8 === 4 ? MAT.glow(i % 16 === 4 ? 0xff4d6d : 0x58c8ff) : COL.gold).set(x, y, z + 2, COL.gold);
    if (i % 8 <= 1 || i % 8 === 7) m.set(x, y, z + 3, 0xf6cf6a);
    if (peak) m.set(x, y, z + 4, 0xffe28a).set(x, y, z + 5, MAT.glow((i / 8 + frame) % 5 === 0 ? 0xffffff : 0xfff0b0));
  }
}

const courtworks: BuildingModel = {
  frames: 4, fps: 3,
  smoke: (t) => [[5, 5, by(t, [38, 42, 46, 48])]],
  sparkle: (t) => [[17, 25, 10], [30, 13, by(t, [30, 34, 44, 48])]],
  build: ({ tier, frame }) => {
    const m = new Voxels(48, 32, 78);
    const wall = by(tier, [0xeadbb8, 0xf0e3c4, 0xf5ead0, 0xfaf1dc]), roofing = by(tier, [0x6a4a78, 0x5d3f80, 0x4d368a, 0x3f3296]);
    const plaster = MAT.plaster(wall), trim = MAT.flat(tier >= 2 ? COL.gold : 0xc9a063), tiles = MAT.shingles(roofing), h = by(tier, [15, 18, 20, 21]);
    ground(m, paving(0xd3c6ac, 4), 1, 0, 2, 7);
    // Langer Werksaal mit hohen Bogenfenstern: Licht ist hier das wichtigste Werkzeug.
    const hall = body(3, 3, by(tier, [26, 28, 28, 28]), 15);
    shell(m, hall, 0, h, plaster).box(hall.x, hall.y, 0, hall.w, hall.d, 2, MAT.stone(0xb3a78f));
    quoins(m, hall, 0, h, MAT.flat(shade(wall, 0.86))); cornice(m, hall, h - 1, trim);
    for (const f of ALL_FACES) along(hall, [f], f[1] === 'y' ? 4 : 2, 3, (ff, at, u) => windowPane(m, ff, at, u, 4, { w: 3, h: h - 8, frame: tier >= 2 ? 0xd9a441 : 0x9c7a4c, arch: true, mullion: true }));
    roof(m, hall, h, 'x', tiles, { steep: 1.05, over: 2, wall: plaster, trim, ridge: trim });
    chimney(m, 4, 4, h + 4, by(tier, [16, 17, 19, 20]), 3);
    // Eckpavillon: erst ein Türmchen, später eine Kuppel mit der Krone des Reiches
    const pav = body(by(tier, [28, 29, 29, 29]), 4, 16, 16), ph = h + by(tier, [2, 5, 7, 8]);
    shell(m, pav, 0, ph, plaster).box(pav.x, pav.y, 0, pav.w, pav.d, 2, MAT.stone(0xb3a78f));
    quoins(m, pav, 0, ph, trim); cornice(m, pav, ph - 1, trim, 1, 2);
    for (const f of ['+x', '-y'] as const) along(pav, [f], 2, 3, (ff, at, u) => windowPane(m, ff, at, u, 5, { w: 3, h: h - 8, frame: 0xd9a441, arch: true, mullion: true }));
    const cx = pav.x + 7, cy = pav.y + 7, front = pav.y + pav.d - 1;
    door(m, '+y', front, cx - 1, 0, { w: 4, h: 8, frame: tier >= 2 ? COL.gold : COL.darkWood, paint: MAT.planks(0x6d2f58) });
    rosette(m, '+y', front, cx + 1, ph - 7, by(tier, [2, 2.6, 3, 3]), [0xff6b8a, 0xffd76b, 0x6fc3ff, 0xb48bff], tier >= 2 ? COL.gold : 0x9c7a4c);
    if (tier <= 1) {
      spire(m, pav, ph, by(tier, [14, 18, 0, 0]), tiles, COL.gold);
    } else {
      tube(m, cx, cy, ph, 7.4, 4, plaster).cylinder(cx, cy, ph + 4, 8, 1, trim);
      for (let a = 0; a < 8; a++) m.box(Math.round(cx + Math.cos((a * Math.PI) / 4) * 7) - 1, Math.round(cy + Math.sin((a * Math.PI) / 4) * 7) - 1, ph + 1, 2, 2, 3, MAT.glow(COL.window));
      dome(m, cx, cy, ph + 5, 7.4, 8, MAT.shingles(roofing), COL.gold, 8);
      m.box(cx - 1, cy - 1, ph + 13, 3, 3, 3, MAT.flat(COL.gold));
      crown(m, cx, cy, ph + 16, by(tier, [0, 0, 4, 5]), frame);
    }
    // Wappenbanner aus Goldbrokat
    for (const u of [pav.x + 1, pav.x + pav.w - 4]) wallBanner(m, '+y', front, u, h - 9, 3, 10, 0xb98a1e, 0xfff0b4);
    // Hof: Trockengestell mit Brokatbahnen, Ambosstisch, Truhe voller Edelsteine
    const sway = frame % 2;
    m.box(4, 22, 0, 1, 1, 11, MAT.flat(COL.wood)).box(22, 22, 0, 1, 1, 11, MAT.flat(COL.wood)).box(4, 22, 11, 19, 1, 1, MAT.flat(COL.darkWood));
    for (const [i, c] of [[0, 0xe8b83a], [1, 0xa62c5a], [2, 0xe8b83a]] as const) m.box(6 + i * 5, 22 + (i === 1 ? sway : 0), 2, 4, 1, 9, (x, _y, z) => ((x + z) % 4 === 0 ? 0xfff0b4 : shade(c, 0.9 + ((x + i) % 3) * 0.08)));
    m.box(27, 25, 0, 6, 4, 4, MAT.planks(0x8a5a32)).box(28, 26, 4, 4, 2, 1, MAT.flat(COL.iron)); m.set(29, 26, 5, MAT.glow(0xffd76b)).set(30, 27, 5, COL.gold);
    crate(m, 15, 25, 0, 5, 0x7a4a86, MAT.glow(0xff5c86)); m.set(17, 27, 5, MAT.glow(0x6fd0ff)).set(18, 26, 5, MAT.glow(0x9af07a));
    if (tier >= 1) { barrel(m, 9, 26); lanternPost(m, 45, 28, 0, 9); }
    if (tier >= 2) { lanternPost(m, 24, 29, 0, 9); bush(m, 38, 26, 0, 3, 0x4f9440, 0xffd76b, 2); }
    if (tier === 3) flag(m, 45, 22, 0, 24, 0x6d2f9a, frame, { len: 8, tall: 6, axis: 'y', accent: COL.gold });
    return m;
  },
};

// ═════════════════════════ Weltwunder-Bauplatz ═════════════════════════

const wonder: BuildingModel = {
  frames: 4, fps: 3,
  sparkle: () => [[31, 31, 30]],
  build: ({ frame }) => {
    const m = new Voxels(64, 64, 72);
    const marble = ashlar(0xe4dccb, 5, 8);
    ground(m, MAT.soil(0xb79a6c), 1, 0, 3, 4);
    // Kreisrunder Festplatz mit goldenem Stern
    m.cylinder(31, 31, 0, 27, 2, roundStone(31, 31, 27, 0xcabfa8, 4, 7)).cylinder(31, 31, 2, 25.4, 1, (x, y) => {
      const dx = x - 31, dy = y - 31, q = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const star = 9 + 9 * Math.abs(((((a / (Math.PI / 4)) % 1) + 1) % 1) - 0.5) * 2;
      if (q > 23.6) return shade(0xd9b45c, 0.95 + hash3(x, y, 1) * 0.1);
      if (Math.abs(q - star) < 1) return COL.gold;
      if (q < star) return shade(0x5f86b8, 0.94 + hash3(x >> 1, y >> 1, 1) * 0.14);
      return shade(0xe2d8c2, (Math.floor(q / 4) + Math.floor((a + 4) * 4)) % 2 ? 1 : 0.93);
    });
    // Begonnener Rundtempel in der Mitte
    m.cylinder(31, 31, 3, 11, 3, roundStone(31, 31, 11, 0xe4dccb, 3, 6)).cylinder(31, 31, 6, 9.6, 1, paving(0xf0e8d8, 4));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.39, hgt = [22, 22, 22, 15, 8, 12, 22, 22][i]!;
      const x = Math.round(31 + Math.cos(a) * 8) - 1, y = Math.round(31 + Math.sin(a) * 8) - 1;
      column(m, x, y, 7, hgt, 0xf4ecda, hgt === 22);
    }
    for (let i = 0; i < 24; i++) { const a = 0.39 - 1.7 + (i / 23) * 2.6; m.box(Math.round(31 + Math.cos(a) * 8) - 1, Math.round(31 + Math.sin(a) * 8) - 1, 29, 3, 3, 3, MAT.flat(0xf4ecda)); }
    // Der Schlussstein wartet, umgeben von einem Leuchten
    m.box(30, 30, 7, 4, 4, 3, marble); crystal(m, 31, 31, 11 + (frame % 4 === 1 || frame % 4 === 2 ? 1 : 0), 9, 2.4, 0xffd76b);
    scaffold(m, body(20, 20, 22, 22), 3, 26, 0xc0905a, ['-x', '-y']);
    ladder(m, '-x', 18, 28, 3, 24);
    crane(m, 45, 21, 3, 40, 14, 'y', marble); crane(m, 17, 47, 3, 34, 15, 'x', MAT.flat(COL.gold));
    // Vier Ehrenpylone
    for (const [x, y] of [[8, 8], [51, 8], [8, 51], [51, 51]] as const) {
      m.box(x, y, 0, 6, 6, 5, MAT.stone(0xbfb39c)).box(x + 1, y + 1, 5, 4, 4, 12, marble).box(x, y, 17, 6, 6, 1, MAT.flat(COL.gold)).box(x + 1, y + 1, 18, 4, 4, 1, MAT.flat(0x5a4a40)).box(x + 2, y + 2, 19, 2, 2, 3, MAT.glow(frame % 2 ? 0xffb04d : COL.fire)).set(x + 2, y + 2, 22, MAT.glow(0xffe28a));
      wallBanner(m, '+y', y + 4, x + 1, 6, 3, 10, 0x2f5fc4); wallBanner(m, '+x', x + 4, y + 1, 6, 3, 10, 0x2f5fc4);
    }
    // Bauhütte, Steinblöcke, Holz, Pläne
    const hut = body(24, 51, 14, 9);
    shell(m, hut, 0, 8, MAT.planks(0xa8753f)); door(m, '+y', 59, 28, 0, { w: 4, h: 6 }); windowPane(m, '+x', 37, 54, 3); windowPane(m, '-x', 24, 54, 3);
    roof(m, hut, 8, 'x', MAT.cloth(0xf0e4c8, 0x3f6fb8, 4), { steep: 0.7, over: 1, wall: MAT.planks(0xa8753f) });
    for (const [x, y, z] of [[52, 24, 0], [52, 30, 0], [53, 27, 4], [52, 37, 0], [42, 54, 0], [46, 56, 0]] as const) m.box(x, y, z, 5, 5, 4, marble);
    m.box(5, 24, 0, 8, 6, 4, MAT.planks(0xc0905a)).box(6, 25, 4, 6, 4, 1, MAT.flat(0xf3ead2)).box(7, 26, 5, 3, 1, 1, MAT.flat(0x3f6fb8));
    for (let i = 0; i < 4; i++) m.box(4, 34 + i * 2, i % 2, 9, 1, 2, MAT.flat(0xb98a52));
    flag(m, 31, 5, 0, 26, 0xd8a93a, frame, { len: 9, tall: 6, accent: 0xffffff }); flag(m, 5, 31, 0, 26, 0xd8a93a, frame + 1, { len: 9, tall: 6, axis: 'y', accent: 0xffffff });
    return m;
  },
};

export const SPECIAL_MODELS: ModelRegistry = { alchemylab, magetower, cathedral, university, observatory, courtworks, wonder };
