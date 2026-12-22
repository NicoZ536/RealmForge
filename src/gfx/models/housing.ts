/** Wohnbauten: vom Leinenzelt bis zur Adelsresidenz. */
import { COL, MAT, type Paint, type RGB } from '../voxel';
import { LIT, ashlar, cobble, defineModel, mix, pick, rect, seam, shade, shakes, slabs, tiles, type Rect, type Site } from './parts-civic';
import type { ModelRegistry } from './types';

const DARK = MAT.flat(0x33262a);
const BEAM = MAT.flat(COL.darkWood);
const BLOOMS: readonly RGB[][] = [[0xe8604c, 0xf7d154, 0xf4f0e4], [0xd876b8, 0xf4f0e4, 0x9a6be0], [0xf09a3e, 0xf7d154, 0xe8604c]];

// ── Zelt ──

/** Firstzelt mit offenem Eingang nach +x und Spannseilen. */
function ridgeTent(s: Site, r: Rect, steep: number, cloth: Paint, inner: Paint, glow: boolean): void {
  s.gableRoof(r, 0, 'x', { paint: cloth, fill: inner, steep, over: 0, ridge: MAT.flat(0xf6ecd2) });
  const half = (r.d - 1) >> 1;
  for (const f of ['+x', '-x'] as const) {
    for (let u = 3; u < r.d - 3; u++) {
      const t = Math.min(u, r.d - 1 - u) - 2;
      const h = Math.floor(t * steep);
      if (f === '+x') s.on(r, f, u, 0, 1, h, Math.abs(u - half) < 2 && glow ? (_x, _y, z) => (z < 5 ? LIT : 0x4a3028) : DARK, 0);
      else s.on(r, f, u, 0, 1, h, inner, 0);
    }
    const a = s.at(r, f, f === '+x' ? 1 : 1), top = Math.floor(half * steep) + 3;
    const cy = r.y + half;
    s.line(a, cy - 2, 0, a, cy + 1, top + 1, BEAM).line(a, cy + 2, 0, a, cy - 1, top + 1, BEAM);
  }
  // Heringe und Leinen
  for (const x of [r.x + 2, r.x + r.w - 3]) for (const [y, dy] of [[r.y + r.d, 1], [r.y - 1, -1]] as const) s.set(x, y, 1, 0xe9ddc0).set(x, y + dy, 0, 0x5a3a26);
}

/** Rundzelt: Leinenwand, farbige Bahnen auf dem Dach, Zackensaum. */
function pavilion(s: Site, cx: number, cy: number, r: number, h: number, linen: RGB, c: RGB, open = true): void {
  const seg = (x: number, y: number) => Math.floor(((Math.atan2(y - cy, x - cx) + Math.PI) / (2 * Math.PI)) * 24);
  const wall: Paint = (x, y) => shade(linen, seg(x, y) % 3 === 0 ? 0.86 : 1);
  const top: Paint = (x, y) => (seg(x, y) % 4 === 0 ? c : linen);
  s.cylinder(cx, cy, 0, r, h, wall);
  s.cylinder(cx, cy, h - 1, r + 1, 1, (x, y) => ((x + y) % 2 === 0 ? c : shade(c, 0.8))).cylinder(cx, cy, h, r + 1, 1, MAT.flat(c));
  s.spire(cx, cy, h + 1, r + 1, Math.round(r * 1.3), top, null);
  if (open) {
    for (let k = 0; k < h - 1; k++) for (let i = -3; i <= 3; i++) {
      const half = 3.2 - k * 0.3;
      if (Math.abs(i) > half) continue;
      s.set(cx + i, cy + Math.round(Math.sqrt(r * r - i * i)), k, Math.abs(i) <= half - 1.4 ? (k < 5 ? LIT : 0x5a3a30) : 0x33262a);
    }
  }
}

const tent = defineModel(2, 2, 48, (s, t, v) => {
  const linen = pick([0xe6d6b0, 0xdccba6, 0xe9dcc0], v);
  const accent = pick([0xb8574a, 0x4f7a9a, 0x6e8a4e], v);
  const cloth: Paint = (x, y, z) => shade(linen, (x % 6 === 0 ? 0.86 : 1) * (z < 2 ? 0.84 : 1) * (x > 9 && x < 14 && y > 14 && z > 4 && z < 9 ? 0.82 : 1));
  const striped: Paint = (x, _y, z) => shade(x % 7 < 2 ? accent : linen, z < 2 ? 0.86 : 1);
  if (t === 0) {
    ridgeTent(s, rect(4, 3, 18, 18), 1.25, cloth, MAT.flat(0xc9b78f), false);
    s.fire(25, 24, 2);
    s.box(17, 25, 0, 2, 5, 2, MAT.logs());
    s.sack(5, 24).box(9, 24, 0, 4, 3, 1, MAT.flat(0x8a5a4a));
  } else if (t === 1) {
    ridgeTent(s, rect(3, 3, 20, 19), 1.35, striped, MAT.flat(0xd8c8a0), true);
    s.fire(27, 26, 2);
    s.crate(4, 24, 0, 4).sack(9, 25).box(14, 25, 0, 6, 2, 2, MAT.logs());
    s.box(26, 4, 0, 1, 1, 10, BEAM).box(26, 17, 0, 1, 1, 10, BEAM).box(26, 4, 9, 1, 14, 1, MAT.flat(0xe9ddc0)).box(26, 6, 4, 1, 4, 5, MAT.flat(0x6f93b5)).box(26, 12, 5, 1, 3, 4, MAT.flat(0xd8794f));
  } else {
    pavilion(s, 14, 14, 11, 11, linen, accent);
    s.flag(14, 14, 25, t === 3 ? 12 : 8, accent, { len: 6, wid: 4 });
    s.box(10, 26, 0, 8, 5, 1, (x, y) => (y === 26 || y === 30 || x === 10 || x === 17 ? 0xd9a24a : accent));
    s.fire(27, 26, 2);
    s.barrel(2, 24);
    if (t === 3) {
      pavilion(s, 26, 7, 4, 8, linen, mix(accent, 0xd9a24a, 0.6), false);
      s.lamp(7, 29, 8).crate(26, 14, 0, 4).sack(28, 19);
    } else s.crate(26, 5, 0, 5).crate(27, 6, 5, 3).sack(27, 13);
  }
});

// ── Kleine Hütte ──

const hut = defineModel(2, 2, 44, (s, t, v) => {
  const thatch = MAT.thatch(pick([0xd2a64f, 0xc4984a, 0xdab25e], v));
  const ridge = MAT.flat(0x9a7434);
  const daub = pick([0xd9c39a, 0xd0b48a, 0xe0cfae], v);
  const wattle = MAT.timber(daub, 0x73492a, 6, 0, 99);
  const bloom = pick(BLOOMS, v);
  if (t === 0) {
    const r = rect(7, 6, 17, 14);
    s.walls(r, 0, 8, MAT.logs());
    s.gableRoof(r, 7, 'x', { paint: thatch, fill: MAT.planks(0x9a6a3c), steep: 0.95, over: 2, ridge });
    s.door(r, '+y', 4, 0, { h: 6 }).win(r, '+y', 11, 2, { h: 3 }).win(r, '+x', 5, 2, { h: 3 }).win(r, '-y', 7, 2, { h: 3 }).win(r, '-x', 5, 2, { h: 3 });
    s.box(9, 9, 15, 2, 2, 3, MAT.stone(0x8a8680));
    s.smoke.push([10, 10, 18]);
    s.box(16, 24, 0, 7, 3, 2, MAT.logs()).box(17, 24, 2, 5, 3, 2, MAT.logs(0x9a683a));
    s.box(5, 25, 0, 3, 3, 2, MAT.planks()).set(6, 26, 2, 0xa8adb5).set(7, 26, 3, 0x6b4226).set(8, 26, 4, 0x6b4226);
    return;
  }
  const r = t === 1 ? rect(5, 4, 19, 15) : rect(3, 4, 20, 15);
  s.walls(r, 0, 2, MAT.stone(0x98938a)).walls(r, 2, t === 3 ? 9 : 7, wattle);
  const zr = t === 3 ? 10 : 8;
  s.gableRoof(r, zr, 'x', { paint: thatch, fill: wattle, steep: 1, over: 2, ridge, clip: 0.72 });
  s.door(r, '+y', t === 1 ? 7 : 3, 0, { lamp: t > 1 });
  const wst = { h: 3, ...(t > 1 ? { shutter: pick([0x5f8a4c, 0xa8493e, 0x4f7a9a], v), flowers: bloom[0]! } : {}) };
  s.win(r, '+y', t === 1 ? 14 : 13, 4, wst).win(r, '+x', 6, 4, wst).wins(r, '-y', 4, 2, wst).win(r, '-x', 6, 4, wst);
  s.chimney(t === 1 ? 7 : 5, 7, 8, t === 3 ? 18 : 15, MAT.stone(0x8a8680), 4);
  if (t === 1) {
    s.flowerbed(5, 24, 8, 5, [0x6fae4a, 0xd8e08a, 0xe8894c]).flowerbed(15, 24, 5, 5, [0x7cc05a, 0xc85a8a]);
    s.barrel(23, 20).fence(4, 30, 18, 'x', 0xa9804e, 3);
    return;
  }
  // Anbau zur Straße hin
  const e = t === 2 ? rect(14, 17, 11, 9) : rect(13, 16, 13, 11);
  s.walls(e, 0, 2, MAT.stone(0x98938a)).walls(e, 2, t === 3 ? 9 : 6, wattle);
  s.gableRoof(e, t === 3 ? 10 : 7, 'y', { paint: thatch, fill: wattle, steep: t === 3 ? 1.15 : 1, over: 1, ridge, trim: MAT.flat(0xf0d48c) });
  s.win(e, '+y', t === 3 ? 5 : 4, 3, { ...wst, h: 4 }).win(e, '+x', 3, 3, wst);
  if (t === 3) {
    s.win(e, '+y', 5, 12, { w: 3, h: 3 });
    s.flowerbed(4, 21, 7, 3, bloom).bush(28, 21, 2, 0x5a9a42, 0, bloom[1]);
    s.box(4, 27, 0, 5, 3, 1, MAT.planks()).cylinder(6, 28, 1, 1.4, 4, MAT.thatch(0xe0b860)).fence(2, 30, 27, 'x', 0xc9a06a, 4);
    s.tree(28, 7, 7, 4, 0x6aa84a);
  } else {
    s.flowerbed(4, 24, 7, 5, [0x6fae4a, ...bloom]).fence(2, 30, 11, 'x', 0xa9804e, 4).barrel(26, 14).box(26, 22, 0, 3, 6, 3, MAT.logs());
  }
});

// ── Holzhaus ──

const woodhouse = defineModel(2, 2, 52, (s, t, v) => {
  const roof = shakes(pick([0x9c5a38, 0xa8683c, 0x8a5040], v));
  const wall = pick([0xefe0bd, 0xe8cfa0, 0xdfe0c8], v);
  const shutter = pick([0x4f7d5a, 0x3f6f96, 0xa8493e], v);
  const bloom = pick(BLOOMS, v);
  const boards = MAT.planks(0xb98552);
  const ridge = MAT.flat(0x6e3d28), trim = MAT.flat(0xc79a62);
  const base = t < 2 ? rect(4, 5, 21, 17) : rect(4, 4, 21, 17);
  s.walls(base, 0, 3, MAT.stone(0xa19c92));
  if (t === 0) {
    s.walls(base, 3, 9, boards);
    s.gableRoof(base, 11, 'x', { paint: roof, fill: boards, steep: 1, over: 2, ridge, trim });
    s.door(base, '+y', 8, 1, { steps: 1 }).win(base, '+y', 3, 5, { shutter }).win(base, '+y', 16, 5, { shutter });
    s.win(base, '+x', 7, 5).win(base, '+x', 7, 13, { h: 3 }).wins(base, '-y', 5, 2, { shutter }).win(base, '-x', 7, 5);
    s.chimney(19, 8, 12, 14);
    s.barrel(26, 21).box(5, 26, 0, 6, 3, 2, MAT.logs()).box(6, 26, 2, 4, 3, 2, MAT.logs(0x9a683a));
    return;
  }
  const up = MAT.timber(wall, 0x6b4226, 7, 12, 10);
  s.walls(base, 3, 9, t === 1 ? boards : MAT.timber(wall, 0x6b4226, 7, 3, 99));
  if (t === 1) {
    s.gableRoof(base, 11, 'x', { paint: roof, fill: MAT.timber(wall, 0x6b4226, 6, 11, 7), steep: 1.2, over: 2, ridge, trim });
    s.dormer('+y', 11, 20, 14, 7, MAT.flat(wall), { paint: roof, ridge });
    s.door(base, '+y', 3, 1, { steps: 1, canopy: roof }).win(base, '+y', 11, 5, { shutter, flowers: bloom[0]! }).win(base, '+y', 17, 5, { h: 4 });
    s.win(base, '+x', 3, 5, { shutter }).win(base, '+x', 11, 5, { shutter }).win(base, '+x', 7, 15, { h: 4 }).wins(base, '-y', 5, 3).wins(base, '-x', 5, 2);
    s.chimney(6, 8, 13, 17);
    s.fence(3, 30, 22, 'x', 0xc9a06a, 4).flowerbed(12, 25, 10, 3, bloom).barrel(26, 18);
    return;
  }
  // Auskragendes Obergeschoss
  const jet = rect(3, 3, 23, 19);
  s.box(3, 3, 11, 23, 19, 1, BEAM).walls(jet, 12, 10, up);
  s.gableRoof(jet, 21, 'x', { paint: roof, fill: MAT.timber(wall, 0x6b4226, 6, 21, 8), steep: 1.05, over: 2, ridge, trim });
  s.wins(jet, '+y', 15, 3, { h: 4, shutter }, 1).wins(jet, '+x', 15, 2, { h: 4, shutter }).win(jet, '+x', 8, 24, { h: 4 }).wins(jet, '-y', 15, 3, { shutter }).wins(jet, '-x', 15, 2, { shutter });
  s.door(base, '+y', 3, 1, { steps: 1, lamp: true }).win(base, '+y', 14, 5, { w: 4 }).wins(base, '+x', 5, 2).wins(base, '-y', 5, 2).win(base, '-x', 7, 5);
  s.chimney(6, 6, 24, 16);
  if (t === 3) {
    const bay = rect(14, 19, 10, 8);
    s.walls(bay, 0, 3, MAT.stone(0xa19c92)).walls(bay, 3, 19, MAT.timber(wall, 0x6b4226, 9, 3, 9));
    s.gableRoof(bay, 21, 'y', { paint: roof, fill: MAT.flat(wall), steep: 1.2, over: 1, ridge, trim });
    s.win(bay, '+y', 3, 5, { w: 4, h: 4, flowers: bloom[0]! }).win(bay, '+y', 3, 15, { w: 4, h: 4, flowers: bloom[1]! }).win(bay, '+x', 3, 15).win(bay, '+x', 3, 5);
    s.chimney(21, 6, 24, 14);
    s.flowerbed(4, 27, 8, 3, bloom).bush(28, 25, 2, 0x5a9a42, 0, bloom[0]).bush(28, 8, 2).fence(2, 30, 11, 'x', 0xf0e6d0, 4);
  } else {
    s.dormer('+y', 12, 20, 24, 6, MAT.flat(wall), { paint: roof, ridge });
    s.fence(3, 30, 20, 'x', 0xc9a06a, 4).flowerbed(13, 25, 9, 3, bloom).bush(28, 24, 2, 0x5a9a42, 0, bloom[1]).barrel(26, 14);
  }
});

// ── Steinhaus ──

const stonehouse = defineModel(2, 2, 62, (s, t, v) => {
  const slate = tiles(pick([0x5f7590, 0x54687a, 0x6a6f92], v));
  const ridge = MAT.flat(0x3f4c60), trim = MAT.flat(0xd6d0c0);
  const stone = MAT.stone(pick([0xb8ad98, 0xaeaca4, 0xc2b094], v));
  const quoin = MAT.flat(0xdcd4c0);
  const door = MAT.planks(pick([0x9a4438, 0x3f6a88, 0x4f7a4c], v));
  const bloom = pick(BLOOMS, v);
  const frame = MAT.flat(0xe0d8c4);
  if (t === 0) {
    const r = rect(4, 5, 22, 18);
    s.walls(r, 0, 13, stone).quoins(r, 0, 12, quoin);
    s.gableRoof(r, 12, 'x', { paint: slate, fill: stone, steep: 0.9, over: 1, ridge, trim });
    s.door(r, '+y', 9, 0, { paint: door, frame, arch: true }).win(r, '+y', 3, 4, { frame }).win(r, '+y', 16, 4, { frame }).win(r, '+x', 7, 4, { frame }).win(r, '+x', 7, 13, { frame, h: 3 }).wins(r, '-y', 4, 2, { frame }).win(r, '-x', 7, 4, { frame });
    s.chimney(5, 12, 14, 13, stone, 4).chimney(21, 12, 14, 13, stone, 4, false);
    s.bush(28, 27, 2).box(4, 26, 0, 8, 2, 3, stone).box(18, 26, 0, 8, 2, 3, stone).box(12, 24, 0, 6, 7, 1, cobble());
    return;
  }
  const r = rect(4, 4, t === 1 ? 22 : 21, t === 1 ? 18 : 17), H = t === 3 ? 25 : 21;
  s.walls(r, 0, H, stone).quoins(r, 0, H - 1, quoin).band(r, 11, 1, quoin);
  s.gableRoof(r, H - 1, 'x', { paint: slate, fill: stone, steep: 1, over: 1, ridge, trim });
  s.wins(r, '+y', 14, 3, { frame, h: t === 3 ? 6 : 4 }, 2).win(r, '+y', 3, 4, { frame }).door(r, '+y', 9, 0, { paint: door, frame, arch: true, lamp: true });
  s.wins(r, '+x', 14, 2, { frame }).wins(r, '+x', 4, 2, { frame }).win(r, '+x', 7, H + 1, { frame }).wins(r, '-y', 14, 3, { frame }).wins(r, '-y', 4, 2, { frame }).wins(r, '-x', 14, 2, { frame });
  s.chimney(5, 11, H + 2, 14, stone, 4);
  s.box(12, 23, 0, 6, 8, 1, cobble());
  if (t === 1) {
    s.win(r, '+y', 16, 4, { frame }).chimney(21, 11, H + 2, 14, stone, 4, false).dormer('+y', 12, 21, H + 2, 6, stone, { paint: slate, ridge });
    s.box(3, 27, 0, 9, 2, 3, stone).box(18, 27, 0, 9, 2, 3, stone).bush(6, 25, 2, COL.leaf, 0, bloom[0]).bush(22, 25, 2, COL.leaf, 0, bloom[1]);
    return;
  }
  // Treppenturm
  const th = t === 3 ? 38 : 27;
  s.cylinder(23, 22, 0, 5, th, stone).cylinder(23, 22, 11, 5.6, 1, quoin).cylinder(23, 22, th - 1, 6, 1, quoin);
  for (const z of t === 3 ? [6, 18, 30] : [6, 18]) s.box(28, 21, z + 3, 1, 2, 5, MAT.flat(LIT)).box(18, 21, z + 3, 1, 2, 5, MAT.flat(LIT)).box(22, 27, z - 1, 2, 1, 5, MAT.flat(LIT)).box(22, 17, z - 1, 2, 1, 5, MAT.flat(LIT));
  s.spire(23, 22, th, 6.6, t === 3 ? 17 : 13, slate);
  s.box(3, 27, 0, 9, 2, 3, stone).flowerbed(4, 24, 7, 2, bloom);
  if (t === 3) {
    s.dormer('+y', 6, 20, H + 2, 6, stone, { paint: slate, ridge }).chimney(16, 6, H + 4, 14, stone, 4, false);
    const ivy = MAT.leaves(0x4d8a3c);
    for (let i = 0; i < 6; i++) s.on(r, '+y', i, 0, 1, 15 - i * 2 - (i % 2) * 2, ivy, 1);
    s.on(r, '+x', 0, 0, 3, 13, ivy, 1).on(r, '+x', 3, 0, 2, 7, ivy, 1);
    s.lamp(20, 29, 7).box(3, 27, 3, 9, 2, 1, MAT.leaves(0x5a9a42));
  }
});

// ── Bürgerhaus ──

const burgherhouse = defineModel(2, 2, 66, (s, t, v) => {
  const roof = tiles(pick([0xd0633c, 0xc4553a, 0xd87a44], v));
  const ridge = MAT.flat(0x9a3f2a);
  const wall = pick([0xf3d58c, 0xf0b9a0, 0xb9d6d8], v);
  const beam = 0x7a4a2c;
  const shutter = pick([0x3f7a5c, 0x7a4a2c, 0x3f5f91], v);
  const bloom = pick(BLOOMS, v);
  const frame = MAT.flat(0xf6ecd6);
  const g = rect(5, 5, t === 0 ? 18 : 20, 21);
  const floors = t < 2 ? 1 : 2;
  s.walls(g, 0, 11, t === 3 ? ashlar(0xd2c5a8) : MAT.bricks(0xb8644a));
  let z = 11, r = g;
  for (let f = 0; f < floors; f++) {
    r = rect(g.x - 1, g.y - 1, g.w + 2, g.d + 1 + Math.min(1, f) + 1);
    s.box(r.x, r.y, z, r.w, r.d, 1, MAT.flat(beam)).walls(r, z + 1, 9, MAT.timber(wall, beam, 7, z + 1, 10));
    s.wins(r, '+y', z + 4, 3, { frame, shutter: shutter, h: 4 }, f).wins(r, '+x', z + 4, 3, { frame, h: 4 }, f + 1).wins(r, '-y', z + 4, 2, { frame, shutter }).wins(r, '-x', z + 4, 3, { frame }, 1);
    z += 10;
  }
  const gable = MAT.timber(wall, beam, 6, z, 7);
  s.gableRoof(r, z - 1, 'y', { paint: roof, fill: gable, steep: 1.25, over: 1, ridge, trim: MAT.flat(0xf0dcb4), ...(t === 0 ? {} : { clip: 0.78 }) });
  const mid = Math.floor(r.w / 2);
  s.win(r, '+y', mid - 1, z + 3, { frame, h: 4, flowers: bloom[0]! }).win(r, '-y', mid - 1, z + 3, { frame, h: 4 });
  s.door(g, '+y', 3, 0, { frame, paint: MAT.planks(0x8a3f34), h: 7, lamp: t > 0 });
  s.win(g, '+y', g.w - 8, 3, { w: 5, h: 5, frame, sill: MAT.flat(0xf6ecd6) }).wins(g, '+x', 4, 2, { frame, h: 4 }).wins(g, '-x', 4, 2, { frame }).door(g, '-y', 7, 0, { frame });
  s.chimney(r.x + r.w - 6, 9, z + 4, t === 0 ? 12 : 15).dormer('+x', 14, r.x + r.w - 2, z + 2, 5, MAT.flat(wall), { paint: roof, ridge });
  if (t >= 1) {
    s.hangSign(g, '+y', 1, 3, ['.g.', 'ggg', '.g.']);
    s.bush(29, 27, 2, COL.leaf, 0, bloom[1]).flowerbed(26, 8, 3, 12, bloom);
  } else s.barrel(25, 23).crate(25, 17, 0, 4);
  if (t >= 2) {
    // Erker an der Ecke
    s.box(22, 21, 11, 7, 7, 10, MAT.timber(wall, beam, 6, 12, 10)).box(23, 22, 9, 5, 5, 2, MAT.flat(beam));
    const e = rect(22, 21, 7, 7);
    s.win(e, '+y', 2, 14, { frame, h: 5 }).win(e, '+x', 2, 14, { frame, h: 5 });
    s.steeple(e, 21, t === 3 ? 16 : 11, t === 3 ? tiles(0x4a7088) : roof);
  }
  if (t === 3) {
    s.dormer('+x', 6, r.x + r.w - 2, z + 2, 5, MAT.flat(wall), { paint: roof, ridge }).chimney(8, 8, z + 4, 15, MAT.bricks(), 3, false);
    s.box(r.x + mid, r.y + r.d - 2, z + 14, 1, 1, 6, MAT.flat(COL.gold)).box(r.x + mid - 1, r.y + r.d - 2, z + 18, 4, 1, 1, MAT.flat(COL.gold));
    s.lamp(5, 29, 8).box(8, 28, 0, 5, 3, 1, slabs());
  }
});

// ── Stadthaus ──

const townhouse = defineModel(2, 2, 72, (s, t, v) => {
  const brick = MAT.bricks(pick([0xb0523c, 0xa8604a, 0x9c4a44], v), 0xd9b89a);
  const pastel = pick([0xe9dfc6, 0xf0cfa8, 0xcfe0d2], v);
  const roof = tiles(pick([0x3f7a6c, 0x476f8a, 0x5a7a4c], v)), ridge = MAT.flat(0x2c5248);
  const white = MAT.flat(0xf4ecd8);
  const F = 10, base = t < 2 ? 2 : 3;
  const H1 = 11 + base * F, H2 = 11 + (t === 0 ? 1 : 2) * F;
  // Linkes Haus: Backstein mit Treppengiebel; rechtes Haus: verputzt, niedriger.
  const a = rect(3, 4, 15, 22), b = rect(18, 6, 11, 20);
  s.walls(a, 0, H1, brick).walls(b, 0, H2, MAT.plaster(pastel));
  s.gableRoof(rect(a.x, a.y + 1, a.w, a.d - 2), H1 - 1, 'y', { paint: roof, fill: brick, steep: 1.2, over: 0, ridge });
  s.stepGable(a, '+y', H1, brick, white, 1.2).stepGable(a, '-y', H1, brick, white, 1.2);
  if (t < 2) s.gableRoof(b, H2 - 1, 'y', { paint: roof, fill: MAT.plaster(pastel), steep: 1.2, over: 0, ridge, trim: white });
  else {
    s.hipRoof(b, H2 - 1, { paint: roof, over: 1, profile: (n) => (n < 3 ? n * 3 + 1 : 8 + n * 0.5), ridge });
    s.dormer('+y', 21, 26, H2 + 1, 4, MAT.flat(pastel), { paint: roof, ridge }).dormer('+x', 13, 29, H2 + 1, 4, MAT.flat(pastel), { paint: roof, ridge });
  }
  for (let f = 0; f < base; f++) {
    const z = 13 + f * F;
    s.band(a, 11 + f * F, 1, white, 0).wins(a, '+y', z, 2, { frame: white, h: 5 }, f === 1 ? 0 : -1).wins(a, '-y', z, 2, { frame: white, h: 5 });
    s.wins(a, '-x', z, 3, { frame: white, h: 5 }, f);
    if (z > H2 + 12) s.wins(a, '+x', z, 2, { frame: white, h: 5 });
  }
  s.win(a, '+y', 6, H1 + 4, { frame: white, h: 4 }).win(a, '-y', 6, H1 + 4, { frame: white, h: 4 });
  for (let f = 0; f < (t === 0 ? 1 : 2); f++) {
    const z = 13 + f * F;
    s.band(b, 11 + f * F, 1, white, 0).win(b, '+y', 4, z, { frame: white, h: 5, shutter: 0x6a8a72, ...(t > 1 ? { flowers: pick(BLOOMS, v)[f % 3]! } : {}) }).wins(b, '+x', z, 3, { frame: white, h: 5 }, f).win(b, '-y', 4, z, { frame: white, h: 5 });
  }
  // Läden im Erdgeschoss
  const [c1, c2] = pick([[0xc2413b, 0x3a7ab0], [0x3a8a5c, 0xd08a34], [0x7a4a9a, 0xc2413b]] as const, v);
  s.win(a, '+y', 2, 2, { w: 5, h: 5, frame: white }).door(a, '+y', 9, 0, { frame: white, paint: MAT.planks(shade(c1, 0.7)) }).awning(a, '+y', 0, 10, 15, c1, 0xf6ecd6);
  s.win(b, '+y', 1, 2, { w: 4, h: 5, frame: white }).door(b, '+y', 7, 0, { w: 3, frame: white }).awning(b, '+y', 0, 10, 11, c2, 0xf6ecd6);
  s.wins(b, '+x', 3, 2, { frame: white, h: 5, w: 4 }).door(a, '-y', 5, 0, { frame: white }).door(b, '-y', 3, 0, { frame: white }).wins(a, '-x', 3, 2, { frame: white, h: 5 });
  s.box(3, 26, 0, 26, 4, 1, slabs());
  s.crate(3, 27, 1, 3).crate(12, 28, 1, 2).barrel(25, 27, 1);
  s.chimney(5, 8, H1 + 4, 14).chimney(25, 9, H2 + 2, 11, MAT.bricks(), 3, t > 0);
  if (t >= 1) s.hangSign(a, '+y', 14, 12, ['.g.', 'gGg', '.g.']);
  if (t === 3) {
    s.box(a.x + 7, 24, H1 + 12, 1, 1, 7, MAT.flat(COL.gold)).box(a.x + 6, 24, H1 + 16, 3, 1, 1, MAT.flat(COL.gold));
    // Balkon
    s.box(b.x + 2, 26, 21, 7, 3, 1, white).fence(b.x + 2, 28, 7, 'x', 0xf4ecd8, 3, 22);
    s.on(a, '+y', 1, H1 + 1, 2, 2, MAT.flat(COL.gold), 1).on(a, '+y', 12, H1 + 1, 2, 2, MAT.flat(COL.gold), 1);
  }
});

// ── Villa ──

const villa = defineModel(3, 3, 64, (s, t, v) => {
  const roof = tiles(pick([0xd98a54, 0xcf7a4c, 0xc98f5e], v)), ridge = MAT.flat(0xb4623a);
  const white = MAT.plaster(pick([0xf6efdf, 0xf6e2c4, 0xe6ece4], v)), trim = MAT.flat(0xfffaf0);
  const bloom = pick(BLOOMS, v);
  const frame = MAT.flat(0xd8c6a0);
  const col = MAT.flat(0xfbf5e6);
  s.box(3, 3, 0, 42, 42, 1, MAT.noisy(0x86b553, 0.12));
  const r = rect(6, 5, 29, 21), H = t === 0 ? 13 : 23;
  s.walls(r, 0, 2, ashlar()).walls(r, 2, H, white).band(r, H, 1, trim);
  s.hipRoof(r, H + 1, { paint: roof, steep: 0.75, over: 2, ridge });
  s.wins(r, '+x', 5, 2, { frame, h: 5 }).wins(r, '-y', 5, 4, { frame, h: 5 }).wins(r, '-x', 5, 2, { frame, h: 5 });
  if (t > 0) s.band(r, 13, 1, trim, 0).wins(r, '+y', 16, 4, { frame, h: 5 }, 1).wins(r, '+x', 16, 2, { frame, h: 5 }).wins(r, '-y', 16, 4, { frame, h: 5 }).wins(r, '-x', 16, 2, { frame, h: 5 });
  // Säulenvorbau
  const p = rect(12, 26, 17, 6);
  s.box(p.x - 1, p.y, 0, p.w + 2, p.d + 1, 2, slabs(0xe0d8c4)).box(p.x + 3, p.y + 7, 0, p.w - 6, 1, 1, trim);
  s.door(r, '+y', 12, 2, { w: 5, h: 8, arch: true, frame, paint: MAT.planks(0x7a4a2c) }).win(r, '+y', 2, 5, { frame, h: 5 }).win(r, '+y', 24, 5, { frame, h: 5 });
  for (const x of [12, 17, 22, 27]) s.column(x, 30, 2, 10, col);
  s.box(p.x - 1, p.y, 12, p.w + 2, p.d + 1, 2, trim);
  if (t === 0) s.pediment(rect(p.x - 1, p.y, p.w + 2, 1), '+y', 0, 14, 19, 6, roof, col);
  else {
    s.fence(p.x - 1, 32, p.w + 2, 'x', 0xfbf5e6, 3, 14).fence(p.x - 1, 26, 7, 'y', 0xfbf5e6, 3, 14).fence(p.x + p.w, 26, 7, 'y', 0xfbf5e6, 3, 14);
    s.win(r, '+y', 13, 15, { frame, w: 4, h: 7, arch: true });
    if (t < 3) s.box(p.x, 31, 14, 3, 1, 1, MAT.leaves()).box(p.x + 13, 31, 14, 3, 1, 1, MAT.leaves());
  }
  s.chimney(10, 9, H + 5, t === 0 ? 9 : 11, white, 3).chimney(29, 9, H + 5, t === 0 ? 9 : 11, white, 3, false);
  // Garten
  s.box(19, 33, 0, 4, 12, 1, slabs(0xe0d2b0));
  s.hedge(3, 43, 15, 2, 4).hedge(24, 43, 21, 2, 4).hedge(43, 4, 2, 39, 4);
  s.cypress(40, 8, 13).cypress(40, 38, 13).cypress(6, 38, 13);
  s.flowerbed(9, 36, 8, 5, bloom).flowerbed(26, 36, 9, 5, bloom);
  if (t >= 2) {
    // Seitenflügel mit Loggia
    const w = rect(33, 9, 8, 20);
    s.box(33, 9, 0, 9, 22, 1, slabs(0xe0d8c4)).walls(w, 0, 14, white).band(w, 14, 1, trim).hipRoof(w, 15, { paint: roof, steep: 0.8, over: 1, ridge });
    s.wins(w, '+x', 4, 3, { frame, h: 7, w: 4, arch: true }).win(w, '+y', 2, 4, { frame, h: 7, w: 4, arch: true });
    // Brunnen
    s.cylinder(35, 37, 1, 4.6, 2, MAT.flat(0xf0ebdd)).cylinder(35, 37, 2, 3.4, 1, MAT.water(0x59b0dc)).box(35, 37, 1, 1, 1, 6, col).set(34, 37, 6, 0xd4f1fa).set(36, 37, 6, 0xd4f1fa).set(35, 38, 6, 0xd4f1fa).set(35, 37, 7, 0xffffff);
  } else s.tree(37, 20, 8, 5, 0x5f9f48).bush(38, 30, 3, 0x5a9a42, 0, bloom[0]);
  if (t === 3) {
    // Belvedere-Turm
    const b = rect(16, 9, 10, 10);
    s.walls(b, 26, 16, white).band(b, 41, 1, trim);
    for (const f of ['+y', '+x', '-y', '-x'] as const) s.wins(b, f, 33, 2, { frame, h: 6, w: 2, arch: true });
    s.hipRoof(b, 42, { paint: roof, steep: 0.9, over: 2, ridge }).box(20, 13, 48, 2, 2, 3, MAT.flat(COL.gold));
    s.pediment(rect(p.x + 2, p.y, p.w - 4, 1), '+y', 0, 25, 13, 2, trim, col).cypress(26, 41, 8, 1.5).cypress(15, 41, 8, 1.5);
    s.lamp(18, 41, 7).lamp(24, 41, 7);
  }
});

// ── Adelsresidenz ──

const mansard = (n: number): number => (n < 4 ? n * 2.4 + 1 : 9 + n * 0.45);

const manor = defineModel(3, 3, 84, (s, t, v) => {
  const rc = pick([0x4f5f9a, 0x6a4f8a, 0x3f7486], v);
  const roof = tiles(rc), ridge = MAT.flat(shade(rc, 1.3));
  const wallC = pick([0xefe2c8, 0xf0d9b8, 0xe4e4e0], v);
  const wall = ashlar(wallC), trim = MAT.flat(0xfff7e6), frame = MAT.flat(0xfff7e6);
  const bloom = pick(BLOOMS, v);
  const F = 11, H = t === 0 ? 1 + F * 2 : 1 + F * 2 + (t >= 2 ? 6 : 0);
  s.box(2, 2, 0, 44, 44, 1, slabs(0xd6cbb2));
  const body = rect(4, 5, 40, 17);
  const block = (r: Rect, h: number, cols: Partial<Record<'+x' | '+y' | '-x' | '-y', number>>, roofed = true) => {
    s.walls(r, 1, h, wall).quoins(r, 1, h - 1, trim).band(r, 1 + F, 1, trim).band(r, h, 1, trim);
    for (const [f, n] of Object.entries(cols) as ['+x' | '+y' | '-x' | '-y', number][]) {
      s.wins(r, f, 4, n, { frame, h: 6 }).wins(r, f, 4 + F, n, { frame, h: 6 }, n > 3 ? 1 : -1);
    }
    if (roofed) s.hipRoof(r, h + 1, { paint: roof, over: 1, profile: mansard, ridge });
  };
  block(body, H, { '+y': 6, '-y': 6, '+x': 2, '-x': 2 });
  for (const x of t === 0 ? [11, 32] : [9, 14, 29, 34]) s.dormer('+y', x, 21, H + 3, 4, trim, { paint: roof, ridge: roof }, { w: 5, h: 5 });
  for (const x of [12, 31]) s.dormer('-y', x, 5, H + 3, 4, trim, { paint: roof, ridge: roof });
  s.chimney(9, 12, H + 8, 11, MAT.bricks()).chimney(36, 12, H + 8, 11, MAT.bricks());
  if (t >= 1) {
    // Seitenflügel bilden den Ehrenhof
    const l = rect(4, 22, 10, 13), r = rect(34, 22, 10, 13);
    block(l, H, { '+y': 2, '+x': 2, '-x': 2 });
    block(r, H, { '+y': 2, '+x': 2, '-x': 2 });
  }
  // Mittelrisalit
  const mid = rect(17, 8, 14, 17), mh = H + (t === 0 ? 3 : 7);
  s.walls(mid, 1, mh, wall).quoins(mid, 1, mh - 1, trim).band(mid, 1 + F, 1, trim).band(mid, mh, 1, trim);
  s.door(mid, '+y', 4, 2, { w: 6, h: 8, arch: true, frame, paint: MAT.planks(shade(rc, 0.8)), steps: 1 });
  s.win(mid, '+y', 5, 4 + F, { w: 4, h: 7, frame, arch: true }).win(mid, '+y', 1, 4 + F, { w: 2, h: 6, frame }).win(mid, '+y', 11, 4 + F, { w: 2, h: 6, frame });
  if (t < 2) {
    s.hipRoof(mid, mh + 1, { paint: roof, over: 1, steep: 1.3, ridge, maxH: 11 });
    s.pediment(mid, '+y', 0, mh + 1, 14, 2, trim, MAT.flat(mix(wallC, rc, 0.5)));
  } else {
    const dome = seam(COL.copper), R = t === 3 ? 7 : 6;
    s.pediment(mid, '+y', 0, mh + 1, 14, 2, trim, MAT.flat(rc)).box(mid.x, mid.y, mh + 1, mid.w, mid.d, 1, slabs());
    s.cylinder(24, 16, mh + 2, R + 0.4, 7, wall).cylinder(24, 16, mh + 8, R + 1, 1, trim);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]] as const) s.box(24 + Math.round(dx * R), 16 + Math.round(dy * R), mh + 3, 1, 1, 4, MAT.flat(LIT)).box(23 + Math.round(dx * R), 16 + Math.round(dy * R), mh + 3, dy !== 0 && dx === 0 ? 3 : 1, 1, 4, MAT.flat(LIT));
    s.dome(24, 16, mh + 9, R + 0.4, R + 3, dome).cylinder(24, 16, mh + 10 + R, 1.6, 4, MAT.flat(COL.gold)).box(24, 16, mh + 14 + R, 1, 1, 4, MAT.flat(COL.gold));
  }
  // Vorplatz
  s.hedge(3, 41, 14, 4, 3).hedge(31, 41, 14, 4, 3).flowerbed(4, 42, 12, 2, bloom, 2).flowerbed(32, 42, 12, 2, bloom, 2);
  if (t >= 1) {
    s.cylinder(24, 33, 1, 5, 2, trim).cylinder(24, 33, 2, 3.8, 1, MAT.water(0x59b0dc)).cylinder(24, 33, 3, 1.2, 3, trim).cylinder(24, 33, 6, 2, 1, trim).box(24, 33, 7, 1, 1, 2, 0xd4f1fa);
    s.lamp(19, 43, 8, 1).lamp(29, 43, 8, 1);
  } else {
    s.flowerbed(6, 28, 9, 8, bloom, 1).flowerbed(33, 28, 9, 8, bloom, 1).cypress(20, 38, 9, 2).cypress(28, 38, 9, 2);
  }
  if (t === 3) {
    for (const [x, y] of [[6, 34], [41, 34], [41, 7]] as const) {
      s.cylinder(x, y, 1, 3.6, H + 6, wall).cylinder(x, y, H + 6, 4.4, 1, trim).spire(x, y, H + 7, 5, 14, roof);
      s.box(x, y + 4, H + 1, 1, 1, 4, MAT.flat(LIT)).box(x + 4, y, H + 1, 1, 1, 4, MAT.flat(LIT));
    }
    s.box(16, 41, 1, 1, 4, 4, trim).box(31, 41, 1, 1, 4, 4, trim).box(16, 44, 5, 1, 1, 1, MAT.flat(COL.gold));
  }
});

export const HOUSING_MODELS: ModelRegistry = { tent, hut, woodhouse, stonehouse, burgherhouse, townhouse, villa, manor };
