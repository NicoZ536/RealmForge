/** Wirtschafts- und Verwaltungsbauten. */
import { COL, MAT, type Face, type Paint, type RGB } from '../voxel';
import {
  FACES, GLYPH, LIT, ashlar, cobble, defineModel, grow, rect, seam, shakes, slabs, stained, tiles, type Rect, type Site, type WindowStyle,
} from './parts-civic';
import type { ModelRegistry } from './types';

const WHITE = MAT.flat(0xfff7e6);
const CREAM = MAT.flat(0xf0e4c8);
const GOLD = MAT.flat(COL.gold);
const IRON = MAT.flat(0x4a4a58);
const BEAM = MAT.flat(COL.darkWood);
const WAVE = { frames: 4, fps: 5 } as const;
const BLOOM: readonly RGB[] = [0xe8604c, 0xf7d154, 0xf4f0e4, 0xd876b8];

/** Turm mit quadratischem Grundriss: Mauer, Gesims, Schalllöcher bzw. Fenster. */
function squareTower(s: Site, r: Rect, z: number, h: number, wall: Paint, trim: Paint, o: { win?: WindowStyle; at?: readonly number[]; n?: number } = {}): void {
  s.walls(r, z, h, wall, slabs()).quoins(r, z, h, trim).band(r, z + h - 1, 1, trim);
  for (const k of o.at ?? []) for (const f of FACES) s.wins(r, f, k, o.n ?? 1, { frame: trim, ...o.win });
}

// ── Marktplatz ──

const FRUIT: readonly RGB[] = [0xd8483a, 0xf0a63c, 0x7fb84a];
const VEG: readonly RGB[] = [0xf08a34, 0x8fc05a, 0xe8dcc0];
const FISH: readonly RGB[] = [0x9fc4d8, 0xd8e4ea, 0xe08a78];
const CLOTHS: readonly RGB[] = [0x8a5ac0, 0x3f7ab8, 0xd0587a];
const POTS: readonly RGB[] = [0xc4703c, 0x4f8fa8, 0xe0b05a];
const BREAD: readonly RGB[] = [0xd89a4a, 0xf0c878, 0xb87434];

const market = defineModel(3, 3, 72, (s, t) => {
  s.box(2, 2, 0, 44, 44, 1, t === 0 ? MAT.noisy(0xb8935c, 0.12) : t === 3 ? slabs(0xd8cdb4) : cobble(0xbdb09a));
  const w = 0xf6ecd6;
  // Hintere Reihe: ab Stufe 2 eine Markthalle, vorher Buden
  if (t >= 2) {
    const h = rect(5, 5, 38, 13), H = t === 3 ? 15 : 12;
    s.box(h.x - 1, h.y - 1, 0, h.w + 2, h.d + 2, 2, slabs());
    for (let x = h.x; x < h.x + h.w; x += 9) for (const y of [h.y, h.y + h.d - 2]) {
      s.box(x, y, 2, 2, 2, H, t === 3 ? MAT.flat(0xe6dcc6) : BEAM);
      if (x + 9 < h.x + h.w) s.box(x + 2, y, H, 1, 2, 2, BEAM).box(x + 8, y, H, 1, 2, 2, BEAM);
    }
    s.box(h.x, h.y, H + 1, h.w, h.d, 2, MAT.planks(COL.wood));
    s.box(8, 9, 2, 32, 4, 3, MAT.planks(COL.lightWood));
    for (let i = 0; i < 8; i++) s.box(8 + i * 4, 10, 5, 3, 3, 2, MAT.noisy([...FRUIT, ...POTS, ...BREAD][i]!, 0.3));
    const roof = tiles(0xc8583a);
    s.gableRoof(h, H + 2, 'x', { paint: roof, fill: MAT.timber(0xf0dcb4, 0x7a4a2c, 6, H + 2, 99), steep: 1.1, over: 2, ridge: MAT.flat(0x8f3a28), trim: CREAM });
    for (const x of [10, 33]) s.dormer('+y', x, 18, H + 5, 5, CREAM, { paint: roof, ridge: roof });
    if (t === 3) {
      const c = rect(19, 7, 9, 9);
      squareTower(s, c, H + 8, 16, MAT.timber(0xf0dcb4, 0x7a4a2c, 4, 0, 99), CREAM);
      for (const f of FACES) s.clock(c, f, 1, H + 15);
      s.steeple(c, H + 24, 14, tiles(0xa8402e));
    } else s.box(23, 11, H + 11, 1, 1, 6, BEAM).flag(23, 11, H + 14, 7, 0xc2413b, { len: 6, wid: 4 });
  } else {
    s.stall(6, 6, 13, 6, '+y', 0xc2413b, w, FRUIT, 1).stall(25, 6, 13, 6, '+y', 0x3a7ab0, w, t === 0 ? POTS : FISH, 1);
    s.crate(21, 7, 1, 3).barrel(40, 6, 1).barrel(40, 11, 1);
  }
  // Vordere Stände
  if (t === 0) {
    s.stall(8, 27, 12, 6, '+y', 0xd8a23c, w, VEG, 1);
    s.cart(29, 26, 'y', 'goods', 0xd8604a, 1).sack(23, 38, 1).sack(26, 40, 1).crate(39, 38, 1).crate(38, 33, 1, 3);
    s.box(24, 21, 1, 2, 2, 9, BEAM).box(21, 21, 8, 8, 1, 3, MAT.flat(0xe9d6ac)).lamp(18, 42, 8, 1);
    return;
  }
  const y0 = t === 1 ? 25 : 27;
  s.stall(5, y0, 11, 6, '+y', 0x4a9a5c, w, VEG, 1).stall(33, y0 - 2, 6, 14, '+x', 0x8a5ac0, w, CLOTHS, 1);
  if (t < 3) s.stall(5, 38, 11, 4, '+y', 0xd8a23c, w, BREAD, 1);
  if (t === 1) {
    s.cylinder(24, 30, 1, 4, 4, MAT.stone(0xa8a49a)).cylinder(24, 30, 4, 2.6, 1, MAT.water()).box(20, 30, 1, 1, 1, 11, BEAM).box(28, 30, 1, 1, 1, 11, BEAM).gableRoof(rect(20, 28, 9, 5), 11, 'x', { paint: shakes(0x9c5a38), fill: BEAM });
    s.barrel(20, 40, 1).crate(26, 41, 1, 3).sack(30, 41, 1).lamp(19, 24, 9, 1).lamp(43, 42, 9, 1);
  } else {
    s.fountain(24, 31, t === 3 ? 6 : 5, 1);
    s.lamp(20, 42, 9, 1).lamp(29, 42, 9, 1);
    if (t === 2) s.barrel(24, 40, 1).crate(39, 42, 1, 3);
    else {
      s.stall(4, 38, 10, 4, '+y', 0xc2413b, w, FRUIT, 1).statue(24, 31, 7).crate(16, 41, 1, 3).barrel(41, 41, 1);
      // Wimpelketten über dem Platz
      const poles = [[3, 22], [44, 22], [44, 44], [18, 44]] as const;
      for (const [x, y] of poles) s.box(x, y, 1, 1, 1, 17, MAT.flat(COL.lightWood)).set(x, y, 18, COL.gold);
      for (let i = 0; i <= 41; i++) {
        const k = 17 - Math.round(Math.sin((i / 41) * Math.PI) * 4);
        s.set(3 + i, 22, k, 0x5a3a26);
        if (i % 4 < 2 && i > 0) s.box(3 + i, 22, k - (i % 4 === 0 ? 2 : 1), 1, 1, i % 4 === 0 ? 2 : 1, MAT.flat([0xc2413b, 0xf0b73c, 0x3a7ab0, 0x4a9a5c][(i >> 2) % 4]!));
      }
    }
  }
});

// ── Lagerhaus ──

function barnDoor(s: Site, r: Rect, f: Face, u: number, z: number, w: number, h: number): void {
  s.on(r, f, u - 1, z, w + 2, h + 1, WHITE).on(r, f, u, z, w, h, MAT.planks(0x7a3a2c));
  for (let i = 0; i < w; i++) {
    const half = w / 2, k = Math.floor(((i % half) / half) * h);
    s.on(r, f, u + i, z + (i < half ? k : h - 1 - k), 1, 1, WHITE);
  }
  s.on(r, f, u + (w >> 1), z, 1, h, WHITE);
}

const warehouse = defineModel(2, 2, 64, (s, t) => {
  const boards = MAT.planks(t === 0 ? 0xa06a3c : 0xb4503a);
  const roof = shakes(t === 0 ? 0x9a7a54 : 0x77675c), ridge = MAT.flat(0x4f443e);
  if (t === 0) {
    const r = rect(4, 5, 20, 17);
    s.box(3, 4, 0, 22, 19, 1, MAT.stone());
    s.walls(r, 1, 11, boards);
    s.gambrel(r, 11, 'y', { paint: roof, fill: boards, over: 1, ridge, trim: MAT.flat(0xc0905a) });
    barnDoor(s, r, '+y', 5, 1, 10, 8);
    s.win(r, '+y', 8, 14, { h: 3, w: 4 }).win(r, '+x', 7, 5).win(r, '-x', 7, 5);
    s.door(r, '-y', 8, 1);
    s.crate(25, 24, 0, 5).crate(26, 19, 0, 4).crate(26, 25, 5, 3).sack(5, 25).sack(9, 26).sack(7, 26, 3).barrel(26, 12);
    return;
  }
  const r = rect(3, 4, 22, 20), base = t === 1 ? 3 : 12, H = t === 1 ? 15 : t === 2 ? 22 : 27;
  s.walls(r, 0, base, t === 1 ? MAT.stone(0xa8a296) : MAT.bricks(0xa8624a)).walls(r, base, H - base, boards);
  if (t > 1) s.band(r, base, 1, MAT.flat(0xe0d4b8), 0);
  s.gambrel(r, H - 1, 'y', { paint: roof, fill: boards, over: 1, ridge, trim: WHITE }, 4, 2);
  barnDoor(s, r, '+y', 6, 0, 10, 10);
  if (t > 1) barnDoor(s, r, '+y', 8, base + 2, 6, 7);
  s.win(r, '+y', 9, H + 3, { w: 4, h: 4, frame: WHITE });
  // Flaschenzug am First
  const by = r.y + r.d;
  s.box(13, by - 1, H + 10, 2, 7, 2, BEAM).box(14, by + 4, H - (t === 1 ? 4 : 5), 1, 1, t === 1 ? 14 : 15, MAT.flat(0xd8c8a0));
  s.crate(12, by + 2, H - (t === 1 ? 9 : 10), 5);
  for (const f of ['+x', '-x'] as const) { s.wins(r, f, t === 1 ? 6 : 4, 3, { frame: WHITE }, 1); if (t > 1) s.wins(r, f, base + 4, 3, { frame: WHITE }); }
  s.door(r, '-y', 4, 0).win(r, '-y', 13, 5, { frame: WHITE }).win(r, '-y', 9, H + 3, { w: 4, h: 4, frame: WHITE });
  // Laderampe mit Ware
  s.box(26, 5, 0, 4, 17, 3, MAT.planks(COL.lightWood)).crate(26, 6, 3).crate(26, 11, 3).barrel(26, 16, 3).crate(26, 7, 7, 3);
  s.barrel(3, 26).sack(8, 27).sack(25, 26).crate(27, 25, 0, 4);
  if (t >= 2) s.barrel(27, 16, 8).crate(27, 11, 7, 3).box(26, 22, 3, 4, 1, 1, WHITE);
  if (t === 3) {
    // Pultanbau und Laterne auf dem First
    s.walls(rect(10, 9, 8, 9), H + 9, 7, boards).hipRoof(rect(10, 9, 8, 9), H + 15, { paint: roof, over: 1 });
    for (const f of FACES) s.wins(rect(10, 9, 8, 9), f, H + 13, 2, { frame: WHITE, h: 2, w: 2 });
    s.box(13, 13, H + 20, 2, 1, 5, GOLD).box(12, 13, H + 23, 4, 1, 1, GOLD);
    s.box(27, 24, 0, 1, 1, 14, BEAM).box(20, 24, 13, 8, 1, 1, BEAM);
    s.on(r, '+y', 2, base + 3, 3, 5, WHITE).on(r, '+y', 17, base + 3, 3, 5, WHITE).on(r, '+y', 3, base + 4, 1, 3, MAT.flat(0x7a3a2c)).on(r, '+y', 18, base + 4, 1, 3, MAT.flat(0x7a3a2c));
  }
});

// ── Gasthaus ──

/** Freistehendes Wirtshausschild. */
function postSign(s: Site, x: number, y: number, h: number, rows: readonly string[], board: Paint, z = 0): void {
  const w = rows[0]!.length + 2;
  s.box(x, y, z, 1, 1, h, BEAM).box(x, y, z + h, w + 2, 1, 1, BEAM);
  const r = rect(x + 2, y, w, 1);
  s.box(r.x, r.y, z + h - rows.length - 3, w, 1, rows.length + 2, board).box(r.x + 1, y, z + h - 1, 1, 1, 1, IRON).box(r.x + w - 2, y, z + h - 1, 1, 1, 1, IRON);
  s.glyph(r, '+y', 1, z + h - rows.length - 2, rows, undefined, 0);
}

const tavern = defineModel(2, 2, 64, (s, t) => {
  const roof = tiles(0x6d8c3e), ridge = MAT.flat(0x46602a), trim = MAT.flat(0xd9b070);
  const wall = 0xf0dcae, beam = 0x5f3a22;
  const g = rect(3, 3, t === 0 ? 20 : 22, 16);
  s.box(2, 19, 0, 28, 11, 1, t < 2 ? MAT.noisy(0xb8935c, 0.12) : cobble(0xb8aa94));
  s.walls(g, 0, 3, MAT.stone(0xa39a8c)).walls(g, 3, 8, t === 0 ? MAT.planks(0xa87444) : MAT.timber(wall, beam, 7, 3, 99));
  const j = t === 0 ? g : rect(2, 2, g.w + 2, 18), H = t === 0 ? 11 : t === 3 ? 30 : 21;
  if (t > 0) for (let z = 11; z < H; z += 10) {
    s.box(j.x, j.y, z, j.w, j.d, 1, BEAM).walls(j, z + 1, 9, MAT.timber(wall, beam, 6, z + 1, 10));
    s.wins(j, '+y', z + 4, 3, { shutter: 0xa8493e, flowers: 0xe8604c }).wins(j, '+x', z + 4, 2, { shutter: 0xa8493e }).wins(j, '-y', z + 4, 3).wins(j, '-x', z + 4, 2);
  }
  s.gableRoof(j, H, 'x', { paint: roof, fill: MAT.timber(wall, beam, 6, H, 7), steep: 1, over: t === 0 ? 2 : 1, ridge, trim, ...(t > 0 ? { clip: 0.75 } : {}) });
  s.dormer('+y', 6, j.y + j.d - 1, H + 3, 6, MAT.flat(wall), { paint: roof, ridge });
  if (t > 0) s.dormer('+y', 16, j.y + j.d - 1, H + 3, 6, MAT.flat(wall), { paint: roof, ridge });
  s.win(j, '+x', 7, H + 3).win(j, '-x', 7, H + 3);
  s.door(g, '+y', 3, 1, { w: 5, h: 7, arch: true, lamp: true, paint: MAT.planks(0x8a4a2c) }).win(g, '+y', 13, 4, { w: 6, h: 4 }).wins(g, '+x', 4, 2, { w: 4 }).wins(g, '-y', 4, 2).win(g, '-x', 6, 4);
  s.chimney(5, 5, H + 5, 14, MAT.stone(0x9a8f84), 4);
  postSign(s, 2, 28, 15, GLYPH.mug, MAT.flat(0x4a6a3a), 1);
  s.table(14, 22, 9, 'x', 1);
  // Fassstapel
  s.barrel(26, 5).barrel(26, 10);
  if (t >= 1) s.barrel(26, 7, 5);
  if (t >= 2) {
    s.table(24, 18, 9, 'y', 1).lamp(12, 29, 9, 1).flowerbed(3, 20, 6, 2, BLOOM, 1);
  }
  if (t === 3) {
    // Erker mit kupferner Haube und Laube
    const e = rect(12, 19, 8, 5);
    s.box(e.x + 1, e.y, 10, 6, 3, 2, BEAM).walls(e, 12, 19, MAT.timber(wall, beam, 7, 12, 10));
    s.wins(e, '+y', 15, 1, { w: 4, h: 5 }).wins(e, '+y', 24, 1, { w: 4, h: 5 });
    s.steeple(rect(e.x, e.y - 3, 8, 8), 31, 13, tiles(0xb0523c));
    s.chimney(20, 5, H + 5, 13, MAT.stone(0x9a8f84), 4);
    for (let i = 0; i < 6; i++) s.set(3 + i * 2, 20, 10 - (i % 2), LIT).set(3 + i * 2, 20, 11 - (i % 2), 0x3a3a44);
  }
});

// ── Handelshaus ──

const tradehouse = defineModel(3, 2, 72, (s, t) => {
  const roof = tiles(0x3f74b0), ridge = MAT.flat(0x2a4c78), trim = CREAM;
  const wall = 0xf3e2bc, beam = 0x7a4a2c;
  const stone = t < 2 ? MAT.stone(0xb5a88e) : ashlar(0xcfc0a0);
  s.box(2, 2, 0, 44, 28, 1, t === 0 ? MAT.noisy(0xb8935c, 0.12) : cobble(0xb8aa94));
  const g = rect(4, 4, 28, 15), F = t === 0 ? 1 : 2;
  s.walls(g, 1, 11, stone);
  let z = 12;
  const j = rect(3, 3, 30, 17);
  for (let f = 0; f < F; f++, z += 10) {
    s.box(j.x, j.y, z, j.w, j.d, 1, MAT.flat(beam)).walls(j, z + 1, 9, MAT.timber(wall, beam, 7, z + 1, 10));
    s.wins(j, '+y', z + 4, 4, { shutter: 0x2f5a8a }, f + 1).wins(j, '-y', z + 4, 4, { shutter: 0x2f5a8a }).wins(j, '+x', z + 4, 2).wins(j, '-x', z + 4, 2);
  }
  s.gableRoof(j, z - 1, 'x', { paint: roof, fill: MAT.timber(wall, beam, 6, z, 8), steep: 1.05, over: 1, ridge, trim });
  // Torbogen für die Fuhrwerke und Kontorfenster
  s.door(g, '+y', 3, 1, { w: 8, h: 9, arch: true, frame: CREAM, paint: MAT.planks(0x6b4226) }).win(g, '+y', 15, 4, { w: 4, h: 5, frame: CREAM }).win(g, '+y', 22, 4, { w: 4, h: 5, frame: CREAM });
  s.wins(g, '+x', 4, 2, { frame: CREAM }).wins(g, '-x', 4, 2, { frame: CREAM }).door(g, '-y', 12, 1, { frame: CREAM }).wins(g, '-y', 4, 2, { frame: CREAM });
  s.chimney(6, 6, z + 6, 13);
  // Ladegiebel mit Kranbalken
  const c = rect(14, 15, 10, 7);
  s.walls(c, 12, z - 5, MAT.timber(wall, beam, 9, 13, 10)).box(c.x, c.y, 12, c.w, c.d, 1, MAT.flat(beam));
  const cz = 12 + z - 5;
  s.gableRoof(c, cz - 1, 'y', { paint: roof, fill: MAT.flat(wall), steep: 1.2, over: 1, ridge, trim });
  s.on(c, '+y', 2, 16, 6, 6, MAT.planks(0x6b4226)).glyph(c, '+y', 2, cz, GLYPH.scales);
  if (F > 1) s.win(c, '+y', 3, 25, { w: 4, h: 4 });
  s.box(18, 22, cz + 5, 1, 4, 1, BEAM).box(18, 25, 15, 1, 1, cz - 10, MAT.flat(0xd8c8a0)).crate(16, 23, 10, 5);
  // Karawane und Waren
  s.cart(34, 13, 'y', 'cover', 0xf0e4c8, 1);
  s.crate(35, 4, 1, 5).crate(40, 5, 1, 4).crate(36, 5, 6, 3);
  s.barrel(4, 23, 1).sack(27, 25, 1).crate(23, 26, 1, 3);
  if (t >= 1) s.crate(4, 23, 1, 5).barrel(41, 10, 1);
  if (t >= 1) [0xb8405a, 0x7d4f9e, 0x3f8f7a, 0xe0a83c, 0xb8405a].forEach((c, i) => s.box(i < 3 ? 11 + i * 4 : 13 + (i - 3) * 4, 25, i < 3 ? 1 : 4, 3, 5, 3, (_x, y, z) => (y === 27 ? 0xf6e8c8 : z % 3 === 0 ? c : c + 0x101010)));
  if (t >= 1) s.barrel(42, 24, 1);
  if (t >= 2) {
    // Eckturm mit Fernhandelsflagge
    const w = rect(33, 3, 10, 10), h = t === 3 ? 42 : 33;
    s.carve(34, 3, 1, 12, 9, 12);
    squareTower(s, w, 1, h, stone, CREAM, { at: t === 3 ? [6, 16, 26, 34] : [6, 16, 25], win: { h: 5, arch: true } });
    s.steeple(w, h + 1, t === 3 ? 18 : 13, roof);
    if (t === 2) s.flag(38, 8, h + 14, 8, 0x3f74b0, { mark: COL.gold, len: 7, wid: 4 });
    else {
      // Goldenes Schiff als Wetterfahne
      s.glyph(rect(35, 8, 6, 1), '+y', 0, h + 23, GLYPH.ship, { w: WHITE, b: GOLD }, 0);
      s.dormer('+y', 5, 20, z + 2, 5, MAT.flat(wall), { paint: roof, ridge }).dormer('+y', 26, 20, z + 2, 5, MAT.flat(wall), { paint: roof, ridge });
      s.chimney(25, 6, z + 6, 13).lamp(31, 28, 9, 1);
      s.banner(j, '+y', 7, 30, 4, 9, 0x2f5a8a).banner(j, '+y', 21, 30, 4, 9, 0x2f5a8a);
    }
  }
});

// ── Bank ──

const bank = defineModel(2, 2, 68, (s, t) => {
  const stone = ashlar(t === 0 ? 0xc4bcaa : 0xdcd6c6), trim = MAT.flat(0xf4eddb);
  const copper = seam(0x4f9a84);
  const r = rect(4, 4, 24, 17), H = t === 0 ? 14 : t === 1 ? 20 : 22;
  s.box(2, 2, 0, 28, 28, 2, slabs(0xc8c0b0)).box(4, 28, 0, 24, 2, 1, slabs(0xd8d0c0));
  s.walls(r, 2, H, stone).quoins(r, 2, H, trim).band(r, 2, 2, MAT.flat(0x9a9488), 0).band(r, H + 1, 2, trim);
  const win: WindowStyle = { h: H > 15 ? 8 : 6, bars: true, frame: IRON };
  s.wins(r, '+x', 6, 3, win, 1).wins(r, '-x', 6, 3, win).wins(r, '-y', 6, 3, win);
  // Tresortür
  s.door(r, '+y', 9, 2, { w: 6, h: 9, frame: GOLD, paint: MAT.metal(0x5f6a78) });
  s.win(r, '+y', 3, 6, { ...win, w: 3 }).win(r, '+y', 18, 6, { ...win, w: 3 });
  // Tempelfront
  const n = t === 0 ? 4 : 5;
  for (let i = 0; i < 4; i++) s.column(n === 4 ? 5 + Math.round((i * 20) / 3) : [5, 9, 20, 24][i]!, 26, 2, H - 1, trim);
  s.box(4, 21, H + 1, 24, 8, 2, trim);
  const front = rect(4, 21, 24, 1);
  s.gableRoof(rect(4, 4, 24, 24), H + 3, 'y', { paint: copper, fill: MAT.flat(0x3f7a6c), steep: 0.62, over: 1, ridge: GOLD, trim });
  // Große Münze im Giebel
  s.glyph(rect(4, 27, 24, 1), '+y', 9, H + 3, ['.gggg.', 'gGGGgg', 'gGggGg', 'gGggGg', 'gGGGgg', '.gggg.'], undefined, 1);
  if (t >= 1) s.on(front, '+y', 2, H + 1, 20, 1, GOLD, 8).lamp(3, 29, 8, 1).lamp(28, 29, 8, 1);
  if (t >= 2) {
    const R = t === 3 ? 7.4 : 5.6, z = H + 8;
    s.cylinder(16, 12, z, R, 7, stone).cylinder(16, 12, z + 6, R + 1, 1, trim);
    for (let a = 0; a < 12; a++) { const q = (a / 12) * Math.PI * 2; s.box(16 + Math.round(Math.cos(q) * R), 12 + Math.round(Math.sin(q) * R), z + 2, 1, 1, 3, a % 2 === 0 ? MAT.flat(LIT) : trim); }
    s.dome(16, 12, z + 7, R, Math.round(R * 1.15), t === 3 ? seam(COL.gold) : copper);
    s.cylinder(16, 12, z + 6 + Math.round(R * 1.15), 1.4, 3, trim).cylinder(16, 12, z + 9 + Math.round(R * 1.15), 1.2, 2, GOLD);
    s.sparkle.push([16, 12, z + 12 + Math.round(R * 1.15)]);
  }
  if (t === 3) {
    for (const x of [4, 27]) s.box(x - 1, 27, H + 4, 3, 2, 2, trim).box(x, 28, H + 6, 1, 1, 5, GOLD).box(x - 1, 28, H + 8, 3, 1, 1, GOLD);
    s.box(12, 21, 2, 8, 9, 1, (x) => (x === 12 || x === 19 ? COL.gold : 0xa8342f)).cypress(29, 16, 9, 1.5, 0x3f7a42, 2).cypress(29, 6, 9, 1.5, 0x3f7a42, 2);
  } else if (t === 0) s.bush(29, 25, 1.6, COL.leaf, 2).bush(29, 6, 1.6, COL.leaf, 2);
  s.sparkle.push([16, 28, H + 6]);
});

// ── Händlergilde ──

const guild = defineModel(3, 2, 76, (s, t) => {
  const roof = tiles(0x7d4f9e), ridge = GOLD, trim = MAT.flat(0xf6ead0);
  const brick = t < 2 ? MAT.bricks(0xb8694e, 0xdcc09a) : ashlar(0xe6d3ac);
  s.box(2, 2, 0, 44, 28, 1, slabs(0xcabfa8));
  const r = rect(4, 4, 40, 18), H = t === 0 ? 22 : t === 3 ? 33 : 27;
  s.walls(r, 1, H, brick).quoins(r, 1, H, trim).band(r, 12, 1, trim).band(r, H, 1, trim);
  s.gableRoof(rect(r.x + 1, r.y, r.w - 2, r.d), H + 1, 'x', { paint: roof, fill: brick, steep: 1.05, over: 0, ridge });
  s.stepGable(r, '+x', H + 1, brick, trim, 1.05).stepGable(r, '-x', H + 1, brick, trim, 1.05);
  const tall: WindowStyle = { w: 3, h: t === 0 ? 6 : 9, frame: trim, arch: true };
  s.wins(r, '+y', 15, 6, tall, 4).wins(r, '-y', 15, 5, tall).wins(r, '+x', 15, 2, tall).wins(r, '-x', 15, 2, tall).win(r, '+x', 7, H + 4, { frame: trim }).win(r, '-x', 7, H + 4, { frame: trim });
  s.wins(r, '+x', 4, 2, { frame: trim, h: 5 }).wins(r, '-x', 4, 2, { frame: trim, h: 5 }).wins(r, '-y', 4, 4, { frame: trim, h: 5 });
  // Laubengang
  const p = rect(5, 22, 38, 5);
  s.box(p.x, p.y, 10, p.w, p.d, 2, trim).box(p.x + 1, p.y, 12, p.w - 2, p.d - 1, 1, slabs());
  for (let x = p.x; x < p.x + p.w; x += 6) s.box(x, 25, 1, 2, 2, 9, trim).box(x + 2, 25, 8, 1, 2, 2, trim).box(x - 1, 25, 8, 1, 2, 2, trim);
  s.on(r, '+y', 2, 3, 36, 6, (x) => (Math.floor(x / 5) % 2 === 0 ? LIT : 0x7a4a2c));
  // Mittelgiebel mit Siegel
  const m = rect(17, 16, 14, 8), mh = H + (t === 0 ? 3 : 6);
  s.walls(m, 12, mh - 12, brick).quoins(m, 12, mh - 12, trim).band(m, mh - 1, 1, trim, 0);
  s.gableRoof(rect(m.x + 1, m.y - 6, m.w - 2, m.d + 5), mh, 'y', { paint: roof, fill: brick, steep: 1.2, over: 0, ridge }).stepGable(m, '+y', mh, brick, trim, 1.25, 2);
  s.win(m, '+y', 3, 15, { ...tall, w: 2 }).win(m, '+y', 9, 15, { ...tall, w: 2 });
  s.glyph(m, '+y', 3, mh - 2, ['..gggg..', '.gppppg.', 'gpGpppGg', 'gppGGppg', 'gppGGppg', 'gpGpppGg', '.gppppg.', '..gggg..'], { g: GOLD, p: MAT.flat(0x7d4f9e), G: MAT.flat(0xfff0a8) });
  s.chimney(8, 7, H + 8, 13);
  s.crate(4, 28, 1, 2).barrel(39, 27, 1);
  if (t >= 1) {
    s.dormer('+y', 8, 21, H + 3, 5, trim, { paint: roof, ridge: roof }).dormer('+y', 34, 21, H + 3, 5, trim, { paint: roof, ridge: roof });
    s.banner(r, '+y', 9, H - 2, 4, 12, 0x7d4f9e).banner(r, '+y', 27, H - 2, 4, 12, 0x7d4f9e);
    s.lamp(12, 28, 8, 1).lamp(35, 28, 8, 1);
  }
  if (t >= 2) {
    // Dachreiter
    const c = rect(20, 7, 8, 8);
    squareTower(s, c, H + 7, 13, trim, GOLD, { at: [H + 13], win: { w: 4, h: 5, arch: true, frame: BEAM } });
    s.steeple(c, H + 20, t === 3 ? 16 : 12, roof).chimney(37, 7, H + 8, 13);
  }
  if (t === 3) {
    for (const x of [6, 41]) s.roundTower(x, 23, 1, 3, H + 3, brick, { roof, roofH: 13, lights: 3 });
    s.box(21, 27, 1, 6, 3, 1, (x) => (x === 21 || x === 26 ? COL.gold : 0x7d4f9e));
  }
});

// ── Rathaus ──

const townhall = defineModel(3, 3, 104, (s, t) => {
  const roof = tiles(t === 0 ? 0xb0683c : 0xc24a34), ridge = MAT.flat(t === 0 ? 0x7a4426 : 0x86302a), trim = MAT.flat(0xf6e8c8);
  const wall = 0xf4e4bc, beam = 0x6b4226;
  s.box(2, 2, 0, 44, 44, 1, t === 0 ? MAT.noisy(0xb8935c, 0.12) : t === 1 ? cobble(0xb8aa94) : slabs(0xd4c8ae));
  if (t === 0) {
    // Dorfhalle: Fachwerk, Holzturm mit Glocke, Feuerplatz und Anschlagbrett
    const r = rect(6, 6, 32, 18);
    s.walls(r, 1, 3, MAT.stone(0xa39a8c)).walls(r, 4, 11, MAT.timber(wall, beam, 8, 4, 11));
    s.gableRoof(r, 14, 'x', { paint: shakes(0xb0683c), fill: MAT.timber(wall, beam, 6, 14, 7), steep: 1.05, over: 2, ridge, trim: MAT.flat(0xd9a866) });
    s.wins(r, '+x', 7, 2, { shutter: 0x3f6f96 }).wins(r, '-x', 7, 2, { shutter: 0x3f6f96 }).wins(r, '-y', 7, 4, { shutter: 0x3f6f96 });
    s.win(r, '+y', 3, 7, { shutter: 0x3f6f96 }).win(r, '+y', 26, 7, { shutter: 0x3f6f96 }).win(r, '+x', 8, 17).win(r, '-x', 8, 17);
    // Vorbau
    const p = rect(15, 20, 13, 10);
    s.walls(p, 1, 3, MAT.stone(0xa39a8c)).walls(p, 4, 11, MAT.timber(wall, beam, 6, 4, 11)).gableRoof(p, 14, 'y', { paint: shakes(0xb0683c), fill: MAT.flat(wall), steep: 1.15, over: 2, ridge, trim: MAT.flat(0xd9a866) });
    s.door(p, '+y', 4, 1, { w: 5, h: 8, arch: true, lamp: true }).glyph(p, '+y', 4, 14, GLYPH.shield);
    // Glockentürmchen
    const b = rect(18, 11, 8, 8);
    s.box(b.x, b.y, 22, 8, 8, 6, MAT.planks(0xa87444));
    for (const [x, y] of [[18, 11], [25, 11], [18, 18], [25, 18]] as const) s.box(x, y, 28, 1, 1, 7, BEAM);
    s.cylinder(22, 15, 29, 2, 3, GOLD).box(22, 15, 32, 1, 1, 9, BEAM).steeple(b, 34, 9, shakes(0xb0683c), null);
    s.flag(22, 15, 43, 9, 0x3a62b0, { mark: COL.gold });
    s.chimney(33, 9, 18, 13, MAT.stone(0x98908a), 4);
    s.fire(38, 37, 3).box(30, 40, 1, 6, 2, 2, MAT.logs());
    s.box(6, 34, 1, 1, 1, 8, BEAM).box(15, 34, 1, 1, 1, 8, BEAM).box(6, 34, 4, 10, 1, 5, MAT.planks(0xb98552)).on(rect(6, 34, 10, 1), '+y', 1, 5, 3, 3, WHITE, 1).on(rect(6, 34, 10, 1), '+y', 5, 5, 2, 2, MAT.flat(0xf0d48c), 1).on(rect(6, 34, 10, 1), '+y', 8, 5, 1, 3, WHITE, 1);
    s.barrel(42, 20, 1).crate(42, 14, 1).flowerbed(8, 26, 5, 3, BLOOM, 1);
    return;
  }
  const stone = t === 1 ? MAT.stone(0xbcae94) : ashlar(t === 3 ? 0xe8dabc : 0xd8c8a6);
  const r = rect(5, 5, 38, 20);
  const F1 = 13, H = t === 1 ? 24 : t === 2 ? 27 : 31;
  const upper = t === 1 ? MAT.timber(wall, beam, 7, F1, 12) : stone;
  s.walls(r, 1, F1 - 1, stone).walls(r, F1, H - F1 + 1, upper).band(r, F1, 1, trim);
  if (t > 1) s.quoins(r, 1, H, trim).band(r, H, 1, trim);
  s.gableRoof(r, H, 'x', { paint: roof, fill: upper, steep: 1, over: t === 1 ? 2 : 1, ridge, trim });
  const up: WindowStyle = t === 1 ? { h: 5, shutter: 0x3f6f96 } : { w: 3, h: 8, frame: trim, arch: true };
  s.wins(r, '+y', F1 + 3, 6, up, 1).wins(r, '-y', F1 + 3, 5, up, 2).wins(r, '+x', F1 + 3, 3, up).wins(r, '-x', F1 + 3, 3, up).win(r, '+x', 8, H + 5, { h: 5, frame: trim }).win(r, '-x', 8, H + 5, { h: 5, frame: trim });
  s.wins(r, '+x', 4, 3, { h: 6, frame: trim, arch: true }).wins(r, '-x', 4, 3, { h: 6, frame: trim, arch: true }).wins(r, '-y', 4, 4, { h: 5, frame: trim }).wins(r, '+y', 4, 6, { h: 6, frame: trim, arch: true });
  if (t >= 2) {
    // Arkaden zum Marktplatz
    s.box(5, 25, 11, 38, 5, 2, trim).fence(5, 29, 38, 'x', 0xf6e8c8, 3, 13);
    for (let x = 5; x <= 41; x += 6) s.box(x, 28, 1, 2, 2, 10, trim).box(x + 2, 28, 9, 1, 2, 2, trim).box(x - 1, 28, 9, 1, 2, 2, trim);
  }
  // Uhrturm vor der Mitte
  const tw = t === 3 ? 14 : 12, tx = 24 - (tw >> 1), tr = rect(tx, 18, tw, tw);
  const th = t === 1 ? 40 : t === 2 ? 50 : 58;
  squareTower(s, tr, 1, th, stone, trim);
  s.band(tr, F1, 1, trim).band(tr, th - 14, 1, trim);
  for (const f of ['+y', '+x', '-x'] as const) {
    const mid = (tw - 7) >> 1;
    s.clock(tr, f, mid, th - 10);
    s.wins(tr, f, F1 + 5, t === 3 ? 2 : 1, { h: 8, w: t === 3 ? 3 : 4, frame: trim, arch: true });
    if (t > 1) s.wins(tr, f, F1 + 17, 2, { h: 6, frame: trim, arch: true });
  }
  s.clock(tr, '-y', (tw - 7) >> 1, th - 10);
  s.door(tr, '+y', (tw - 6) >> 1, 2, { w: 6, h: 9, arch: true, frame: trim, steps: 1, paint: MAT.planks(0x7a3a2c) });
  const helm = t === 1 ? roof : seam(COL.copper);
  if (t === 1) s.steeple(tr, th + 1, 17, helm).flag(tx + 6, 24, th + 17, 10, 0x3a62b0, { mark: COL.gold });
  else {
    // Glockenstube und Kupferhaube
    const b = rect(tx + 2, 20, tw - 4, tw - 4);
    s.crenels(tr, th + 1, trim, 3, 4);
    for (const [x, y] of [[b.x, b.y], [b.x + b.w - 2, b.y], [b.x, b.y + b.d - 2], [b.x + b.w - 2, b.y + b.d - 2]] as const) s.box(x, y, th + 1, 2, 2, 9, trim);
    s.cylinder(b.x + (b.w >> 1), b.y + (b.d >> 1), th + 3, 2, 4, GOLD).box(b.x + (b.w >> 1), b.y + (b.d >> 1), th + 7, 1, 1, 2, BEAM).box(b.x, b.y, th + 9, b.w, b.d, 2, trim);
    s.hipRoof(b, th + 11, { paint: helm, profile: (n) => (n < 3 ? n * 2 + 1 : 5 + (n - 2) * (t === 3 ? 4 : 3)) });
    const cx = b.x + (b.w >> 1), cy = b.y + (b.d >> 1), tz = th + (t === 3 ? 25 : 20);
    s.box(cx, cy, tz, 1, 1, 3, GOLD).flag(cx, cy, tz + 2, 9, 0x3a62b0, { mark: COL.gold, len: 9, wid: 5 });
  }
  s.banner(tr, '+y', t === 3 ? 1 : 0, F1 + (t === 1 ? 16 : 15), 3, 13, 0x3a62b0).banner(tr, '+y', tw - (t === 3 ? 4 : 3), F1 + (t === 1 ? 16 : 15), 3, 13, 0x3a62b0, COL.gold, 1);
  for (const x of t === 3 ? [7, 13, 32, 38] : [9, 34]) s.dormer('+y', x, 24, H + 3, 6, trim, { paint: roof, ridge });
  s.chimney(8, 8, H + 8, 12).chimney(37, 8, H + 8, 12);
  // Vorplatz
  s.flowerbed(4, 34, 9, 4, BLOOM, 1).flowerbed(35, 34, 9, 4, BLOOM, 1).lamp(16, 43, 10, 1).lamp(43, 32, 10, 1);
  if (t === 1) s.barrel(41, 41, 1).tree(7, 42, 7, 4, 0x6aa84a, 1).box(20, 33, 1, 8, 12, 1, slabs(0xd4c8ae));
  if (t >= 2) {
    s.box(20, 31, 1, 8, 14, 1, (x) => (t === 3 ? (x === 20 || x === 27 ? COL.gold : 0x3a62b0) : 0xe0d6bf));
    s.fountain(8, 42, 3.4, 1).fountain(40, 42, 3.4, 1);
  }
  if (t === 3) {
    // Ecktürmchen und goldene Zier
    for (const [x, y] of [[6, 24], [41, 6], [6, 6]] as const) s.roundTower(x, y, F1, 3.2, H - F1 + 9, stone, { roof: helm, roofH: 14, lights: 2 });
    s.cypress(15, 33, 9, 1.8, 0x3f7a42, 1).cypress(38, 31, 9, 1.8, 0x3f7a42, 1);
    s.box(7, 15, H + 11, 34, 1, 1, GOLD);
  }
}, WAVE);

// ── Kapelle ──

function cross(s: Site, x: number, y: number, z: number, h = 7): void {
  s.box(x, y, z, 1, 1, h, GOLD).box(x - 1, y, z + h - 3, 3, 1, 1, GOLD);
}

const chapel = defineModel(2, 2, 82, (s, t) => {
  const roof = tiles(t === 0 ? 0x8a6a52 : 0x5b6786), ridge = MAT.flat(t === 0 ? 0x5e4434 : 0x3c4560);
  const wall = t === 0 ? MAT.planks(0xe6dcc6) : t === 3 ? ashlar(0xece6d8) : MAT.plaster(0xf2ecdf), trim = MAT.flat(t === 0 ? 0x7a5236 : 0xcfc4ae);
  const glass: WindowStyle = { w: 3, h: t === 0 ? 5 : 8, arch: true, frame: trim, glass: stained };
  const nave = rect(8, 3, 15, t === 0 ? 18 : 19), H = [10, 14, 16, 20][t]!;
  s.walls(nave, 0, 2, MAT.stone(0xa39a8c)).walls(nave, 2, H, wall);
  s.gableRoof(nave, H + 1, 'y', { paint: roof, fill: wall, steep: 1.35, over: 1, ridge, trim });
  s.wins(nave, '+x', 4, t === 0 ? 2 : 3, glass).wins(nave, '-x', 4, t === 0 ? 2 : 3, glass).win(nave, '-y', 6, 6, glass);
  // Strebepfeiler
  if (t > 0) for (const f of ['+x', '-x'] as const) for (const u of [0, 6, 12, 18]) s.on(nave, f, u, 0, 1, H - 1, trim, 1).on(nave, f, u, 0, 1, H - 5, trim, 2);
  if (t === 0) {
    s.door(nave, '+y', 5, 0, { w: 5, h: 7, arch: true, frame: trim }).glyph(nave, '+y', 6, H + 2, GLYPH.cross, { c: GOLD });
    const b = rect(12, 13, 6, 6);
    s.box(12, 13, H + 8, 6, 6, 5, wall);
    for (const [x, y] of [[12, 13], [17, 13], [12, 18], [17, 18]] as const) s.box(x, y, H + 13, 1, 1, 5, BEAM);
    s.box(14, 15, H + 13, 2, 2, 3, GOLD).steeple(b, H + 17, 8, roof, null);
    cross(s, 15, 16, H + 25, 6);
    s.fence(3, 29, 9, 'x', 0xf0e6d0, 4).fence(19, 29, 10, 'x', 0xf0e6d0, 4).flowerbed(4, 23, 5, 4, BLOOM).bush(27, 24, 2);
    for (const y of [6, 12]) s.box(27, y, 0, 1, 3, 4, MAT.stone(0xb5b0a6));
    return;
  }
  // Turm an der Stirnseite
  const w = rect(10, 19, 11, 10), th = [0, 32, 40, 48][t]!;
  squareTower(s, w, 0, th, wall, trim, { at: [th - 11], win: { w: 2, h: 7, arch: true, frame: trim, glass: MAT.flat(0x4a3a3a) }, n: 2 });
  s.band(w, th - 14, 1, trim);
  s.door(w, '+y', 3, 0, { w: 5, h: 8, arch: true, frame: trim, paint: MAT.planks(0x7a3a2c) });
  // Rosette
  s.glyph(w, '+y', 2, 12, ['..ttt..', '.trbrt.', 'trbybrt', 'tbyyybt', 'trbybrt', '.trbrt.', '..ttt..'], { t: trim, r: MAT.glow(0xff7a5c), b: MAT.glow(0x6fb7ff), y: MAT.glow(0xffd45e) }, 0);
  s.steeple(w, th, [0, 17, 21, 25][t]!, t === 3 ? seam(COL.copper) : roof, null);
  cross(s, 15, 24, th + [0, 17, 21, 25][t]!, 8);
  s.flowerbed(3, 24, 5, 4, BLOOM).bush(27, 26, 2, COL.leaf, 0, 0xf4f0e4);
  if (t === 1) for (const y of [5, 11, 17]) s.box(28, y, 0, 1, 3, 4, MAT.stone(0xb5b0a6)).set(28, y + 1, 4, 0xb5b0a6);
  if (t >= 2) {
    // Seitenkapellen
    for (const [x, f] of [[23, '+x'], [2, '-x']] as const) {
      const a = rect(x, 6, 7, 11);
      s.walls(a, 0, 10, wall).hipRoof(a, 10, { paint: roof, steep: 1.2, over: 1, ridge }).wins(a, f, 3, 2, { ...glass, h: 5, w: 2 }).win(a, '+y', 2, 3, { ...glass, h: 5 });
    }
    s.box(13, 29, 0, 5, 2, 1, slabs()).cypress(27, 21, 9, 1.6);
  }
  if (t === 3) {
    for (const [x, y] of [[10, 19], [20, 19], [10, 28], [20, 28]] as const) s.spire(x, y, th, 1.6, 8, trim);
    s.box(15, 5, H + 11, 1, 1, 10, trim).spire(15, 5, H + 11, 2.4, 12, seam(COL.copper));
    s.lamp(8, 30, 6).lamp(23, 30, 6);
  }
});

// ── Wachturm ──

const watchtower = defineModel(1, 1, 90, (s, t) => {
  if (t === 0) {
    const pole = MAT.logs(0x9a683a);
    for (const [x, y] of [[3, 3], [11, 3], [3, 11], [11, 11]] as const) s.box(x, y, 0, 2, 2, 22, pole);
    for (const z of [2, 12]) for (const o of [3, 12]) {
      s.line(4, o, z, 12, o, z + 8, BEAM).line(12, o, z, 4, o, z + 8, BEAM).line(o, 4, z, o, 12, z + 8, BEAM).line(o, 12, z, o, 4, z + 8, BEAM);
    }
    const p = rect(2, 2, 12, 12);
    s.box(2, 2, 22, 12, 12, 1, MAT.planks()).band(p, 23, 4, MAT.planks(0xa87444), 0);
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]] as const) s.box(x, y, 23, 1, 1, 11, BEAM);
    s.box(7, 7, 23, 2, 2, 7, MAT.flat(0xa8342f)).box(7, 7, 30, 2, 2, 2, MAT.flat(0xe0b088)).box(7, 7, 32, 2, 2, 1, IRON);
    s.hipRoof(p, 33, { paint: MAT.thatch(), steep: 1, over: 1 });
    for (let z = 0; z < 22; z++) s.box(6, 14, z, 4, 1, 1, (x) => (x === 6 || x === 9 || z % 3 === 1 ? 0xc9a06a : 0x4a3426));
    s.set(12, 13, 28, LIT).set(12, 13, 29, LIT);
    return;
  }
  const stone = t === 3 ? ashlar(0xc8c0ae) : MAT.stone(0xada698), trim = MAT.flat(0xded6c2);
  if (t === 1) {
    const b = rect(3, 3, 10, 10), p = rect(2, 2, 12, 12);
    s.walls(b, 0, 24, stone).quoins(b, 0, 24, trim).door(b, '+y', 3, 0, { h: 6 }).wins(b, '+y', 14, 1, { w: 2, h: 5 }).wins(b, '+x', 9, 1, { w: 2, h: 5 }).wins(b, '-x', 9, 1, { w: 2, h: 5 }).wins(b, '-y', 14, 1, { w: 2, h: 5 });
    s.box(2, 2, 24, 12, 12, 1, BEAM).walls(p, 25, 10, MAT.timber(0xeadfc4, 0x6b4226, 5, 25, 10));
    for (const f of FACES) s.win(p, f, 3, 29, { w: 6, h: 4 });
    s.hipRoof(p, 35, { paint: tiles(0x8f4038), steep: 1.3, over: 1, ridge: MAT.flat(0x5e2824) });
    s.flag(8, 8, 43, 9, 0xc2413b, { len: 6, wid: 4 });
    return;
  }
  const R = 5, h = t === 2 ? 40 : 48;
  s.cylinder(8, 8, 0, 6.2, 4, stone).cylinder(8, 8, 4, R + 0.4, h - 4, stone);
  if (t === 3) s.cylinder(8, 8, 18, R + 1, 1, trim).cylinder(8, 8, 33, R + 1, 1, trim);
  s.box(6, 14, 0, 4, 1, 7, MAT.planks(0x6b4226)).box(6, 14, 7, 4, 1, 1, trim).set(9, 14, 3, COL.gold);
  for (const z of t === 2 ? [13, 26] : [11, 24, 38]) for (const [x, y] of [[13, 8], [3, 8], [8, 13], [8, 3]] as const) s.box(x, y, z, 1, 1, 5, MAT.flat(LIT));
  // Kragkranz mit Zinnen
  s.cylinder(8, 8, h - 2, 6, 1, trim).cylinder(8, 8, h - 1, 7, 3, stone).roundCrenels(8, 8, h + 2, 7, stone, 4);
  if (t === 2) {
    s.cylinder(8, 8, h + 2, 2.4, 2, IRON).cylinder(8, 8, h + 4, 1.8, 2, MAT.glow(0xff7a2e)).cylinder(8, 8, h + 6, 1, 2, MAT.glow(0xffc04a)).box(8, 8, h + 8, 1, 1, 2, MAT.glow(0xffe08a));
    s.smoke.push([8, 8, h + 10]);
    s.sparks.push([8, 8, h + 9]);
    s.on(rect(3, 3, 11, 11), '+y', 4, 20, 3, 12, MAT.flat(0xc2413b), 1).on(rect(3, 3, 11, 11), '+y', 5, 24, 1, 4, GOLD, 1);
  } else {
    s.cylinder(8, 8, h + 2, 4, 9, stone);
    for (const [x, y] of [[12, 8], [4, 8], [8, 12], [8, 4]] as const) s.box(x, y, h + 4, 1, 1, 5, MAT.flat(LIT));
    s.spire(8, 8, h + 11, 6, 17, tiles(0x8f4038)).flag(8, 8, h + 28, 9, 0xc2413b, { len: 7, wid: 4, mark: COL.gold });
    s.on(rect(3, 3, 11, 11), '+y', 4, 21, 3, 13, MAT.flat(0xc2413b), 1).on(rect(3, 3, 11, 11), '+y', 5, 25, 1, 5, GOLD, 1);
    s.on(rect(3, 3, 11, 11), '+x', 4, 21, 3, 13, MAT.flat(0xc2413b), 1).on(rect(3, 3, 11, 11), '+x', 5, 25, 1, 5, GOLD, 1);
  }
});

// ── Heilerhaus ──

const HERBS: readonly RGB[] = [0x7cc05a, 0xb48ad8, 0xf4f0e4, 0x9ad07a];

const healer = defineModel(2, 2, 58, (s, t) => {
  const roof = t === 0 ? MAT.thatch(0xb9b067) : tiles(0x4aa39a), ridge = MAT.flat(t === 0 ? 0x847a3c : 0x2f7068), trim = WHITE;
  const wall = MAT.plaster(0xf6f1e4), beam = 0x8a9a80;
  const r = rect(4, 4, 20, 15), H = t === 0 ? 11 : t === 3 ? 23 : 20;
  const green: WindowStyle = { shutter: 0x5fa07a, frame: MAT.flat(0x8a7458) };
  s.walls(r, 0, 2, MAT.stone(0xb0aa9e)).walls(r, 2, H - 2, t === 0 ? wall : MAT.timber(0xf6f1e4, beam, 8, 2, 10));
  s.gableRoof(r, H - 1, 'x', { paint: roof, fill: wall, steep: 1, over: 2, ridge, ...(t === 0 ? { clip: 0.75 } : { trim }) });
  s.door(r, '+y', 3, 0, { h: 7, paint: MAT.planks(0x4f8a6a), arch: true, lamp: true }).win(r, '+y', 13, 4, green).wins(r, '+x', 4, 1, green).wins(r, '-y', 4, 2, green).wins(r, '-x', 4, 1, green);
  if (t > 0) s.wins(r, '+y', 14, 3, green, 1).wins(r, '+x', 14, 2, green).wins(r, '-y', 14, 2, green).wins(r, '-x', 14, 2, green).dormer('+y', 11, 18, H + 2, 5, wall, { paint: roof, ridge });
  s.chimney(6, 6, H + 3, 12, MAT.stone(0xb0aa9e), 3);
  // Wappentafel mit grünem Kreuz
  const board = rect(5, 27, 9, 1);
  s.box(6, 27, 0, 1, 1, 6, BEAM).box(12, 27, 0, 1, 1, 6, BEAM).box(4, 27, 5, 10, 1, 10, WHITE).glyph(board, '+y', 1, 7, GLYPH.bigCross, undefined, 0).glyph(board, '-y', 1, 7, GLYPH.bigCross, undefined, 0);
  // Kräutergarten
  s.flowerbed(16, 23, 12, 3, HERBS).flowerbed(16, 28, 12, 2, [0xe8d45a, 0x7cc05a]);
  if (t < 2) {
    // Trockengestell mit Kräuterbündeln
    s.box(27, 5, 0, 1, 1, 8, BEAM).box(27, 17, 0, 1, 1, 8, BEAM).box(27, 5, 7, 1, 13, 1, BEAM);
    for (let i = 0; i < 4; i++) s.box(27, 7 + i * 3, 4, 1, 1, 3, MAT.flat(HERBS[i]!));
    s.cylinder(26, 20, 0, 1.6, 3, IRON).cylinder(26, 20, 2, 1, 1, MAT.glow(0x8fe08a));
    return;
  }
  // Gläsernes Gewächshaus
  const c = rect(22, 5, 8, 15), gz = t === 3 ? 12 : 9;
  const pane: Paint = (_x, y, z) => ((y - c.y) % 4 === 0 || z % 5 === 0 ? 0xe8efe6 : (y * 7 + z * 3) % 6 === 0 ? 0x7cc05a : 0xa9dcd2);
  s.carve(c.x + 2, c.y, 0, c.w + 2, c.d, gz).box(c.x, c.y, 0, c.w, c.d, 2, MAT.stone(0xb0aa9e)).box(c.x, c.y, 2, c.w, c.d, gz - 2, (x, y, z) => (x === c.x + c.w - 1 ? pane(x, y, z) as RGB : pane(y, x, z) as RGB));
  s.gableRoof(c, gz - 1, 'y', { paint: (x, y) => (x % 4 === 0 || y % 4 === 0 ? 0xe8efe6 : 0xa9dcd2), fill: MAT.flat(0xa9dcd2), steep: 0.9, over: 0, ridge: WHITE });
  s.bush(29, 23, 1.6, 0x7cc05a, 0, 0xb48ad8);
  if (t === 3) {
    // Glockentürmchen und Hausbanner
    const b = rect(10, 8, 7, 7);
    s.walls(b, H + 5, 10, wall, WHITE).steeple(b, H + 14, 12, roof);
    for (const f of FACES) s.wins(b, f, H + 10, 1, { w: 3, h: 4, arch: true });
    s.banner(r, '+y', 9, 21, 3, 9, 0x3e9a5c, 0xfff7e6);
  }
});

// ── Bibliothek ──

const library = defineModel(2, 2, 72, (s, t) => {
  const roof = tiles(0x4a5cae), ridge = MAT.flat(0x2f3b78), trim = MAT.flat(0xf0e4c8);
  const wall = t === 0 ? MAT.timber(0xeadcb8, 0x6b4226, 7, 2, 99) : t === 1 ? MAT.bricks(0xc08a5c, 0xe0c8a0) : ashlar(0xdccca8);
  const r = rect(4, 4, 23, 18), H = [13, 18, 22, 25][t]!;
  const tall: WindowStyle = { w: 3, h: H - 7, arch: true, frame: trim };
  s.walls(r, 0, 2, MAT.stone(0xa39a8c)).walls(r, 2, H - 2, wall);
  if (t > 0) s.quoins(r, 2, H - 2, trim).band(r, H - 1, 1, trim);
  s.gableRoof(r, H, 'x', { paint: roof, fill: wall, steep: 1, over: 1, ridge, trim });
  s.wins(r, '+x', 4, 3, tall).wins(r, '-x', 4, 3, tall).wins(r, '-y', 4, 4, tall, 1).win(r, '+x', 7, H + 3, { w: 4, h: 4, frame: trim });
  s.win(r, '+y', 2, 4, tall).win(r, '+y', 18, 4, tall);
  // Portal mit Buchzeichen
  const p = rect(10, 18, 11, 7);
  s.walls(p, 0, H - 3, wall).quoins(p, 0, H - 3, trim).gableRoof(p, H - 3, 'y', { paint: roof, fill: wall, steep: 1.2, over: 1, ridge, trim });
  s.door(p, '+y', 3, 1, { w: 5, h: 7, arch: true, frame: trim, steps: 1, paint: MAT.planks(0x7a4a2c) });
  s.glyph(p, '+y', 2, H - 4 - (t === 0 ? 0 : 1), ['wwwbwww', 'wkwbwkw', 'wwwbwww', 'wkwbwkw', 'bbbbbbb'], { w: WHITE, k: MAT.flat(0x9a8a78), b: MAT.flat(0x9a2f2c) });
  s.chimney(6, 6, H + 5, 11);
  // Lesegarten
  s.box(12, 27, 0, 7, 4, 1, slabs()).box(4, 27, 0, 6, 1, 2, MAT.planks()).bush(24, 28, 2, COL.leaf, 0, 0x9ab8f0);
  s.box(22, 24, 0, 4, 2, 1, MAT.flat(0x9a2f2c)).box(22, 24, 1, 4, 2, 1, MAT.flat(0x3f7a5c)).box(23, 24, 2, 3, 2, 1, MAT.flat(0xf0b73c));
  if (t >= 1) s.dormer('+y', 5, 21, H + 3, 5, trim, { paint: roof, ridge }).lamp(8, 29, 8);
  if (t >= 2) {
    // Runder Leseturm mit Sternwarte
    const th = t === 3 ? 35 : 30;
    s.roundTower(25, 23, 0, 4.4, th, wall, { lights: 3, roof, roofH: t === 3 ? 17 : 13 });
    if (t === 3) s.cylinder(25, 23, th - 13, 5, 1, GOLD).cylinder(25, 23, th - 1, 5.6, 1, GOLD);
  }
  if (t === 3) {
    const c = rect(9, 8, 8, 8);
    squareTower(s, c, H + 6, 11, trim, GOLD, { at: [H + 10], n: 2, win: { w: 2, h: 5, arch: true, frame: BEAM } });
    s.steeple(c, H + 17, 12, roof);
  }
});

// ── Kaserne ──

const barracks = defineModel(3, 2, 72, (s, t) => {
  const red = 0xb8332f;
  const roof = t === 0 ? shakes(0x7a4a3a) : tiles(0x94403a), ridge = MAT.flat(0x5a2826), trim = MAT.flat(0xd6cdb8);
  const stone = t < 2 ? MAT.stone(0xa8a196) : ashlar(0xb9b2a4);
  s.box(2, 2, 0, 44, 28, 1, MAT.noisy(0xc2a06a, 0.12));
  const r = rect(4, 3, 28, 13), H = t === 0 ? 12 : t === 1 ? 14 : 22;
  s.walls(r, 1, t === 0 ? 3 : H, stone);
  if (t === 0) s.walls(r, 4, H - 3, MAT.logs());
  else s.quoins(r, 1, H, trim);
  if (t < 3) s.gableRoof(r, H, 'x', { paint: roof, fill: t === 0 ? MAT.planks() : stone, steep: 1, over: 1, ridge, trim: t === 0 ? MAT.flat(0xb98552) : trim });
  else s.box(5, 4, H, 26, 11, 1, slabs(0xb0a898)).crenels(grow(r, 1), H, stone, 4, 5).hipRoof(rect(8, 6, 20, 8), H + 1, { paint: roof, steep: 1.2, over: 0, ridge });
  s.door(r, '+y', 12, 1, { w: 5, h: 7, arch: t > 0, frame: trim }).win(r, '+y', 4, 5, { w: 2, h: 4 }).win(r, '+y', 8, 5, { w: 2, h: 4 }).win(r, '+y', 20, 5, { w: 2, h: 4 }).win(r, '+y', 24, 5, { w: 2, h: 4 });
  for (const f of ['-y', '-x'] as const) s.wins(r, f, 5, f === '-y' ? 5 : 2, { w: 2, h: 4 });
  if (t > 1) { s.band(r, 12, 1, trim, 0).wins(r, '+y', 15, 5, { w: 2, h: 5 }, 2).wins(r, '-y', 15, 5, { w: 2, h: 5 }).wins(r, '-x', 15, 2, { w: 2, h: 5 }); }
  s.chimney(6, 5, H + (t === 3 ? 1 : 4), 11, stone, 3);
  // Schwertwappen
  const g = rect(12, 14, 11, 4);
  s.box(g.x, g.y, 10, g.w, g.d - 1, H - 6, stone).gableRoof(g, H + 3, 'y', { paint: roof, fill: stone, steep: 1, over: 1, ridge });
  s.on(g, '+y', 2, H - 4, 7, 7, MAT.flat(red), 0).glyph(g, '+y', 3, H - 3, GLYPH.swords, undefined, 0);
  // Turm
  const w = rect(32, 3, 12, 12), th = [20, 27, 34, 41][t]!;
  if (t === 0) {
    s.walls(w, 1, th, MAT.logs(0x8a5a32)).box(32, 3, th, 12, 12, 1, MAT.planks()).band(w, th + 1, 3, MAT.planks(0xa87444), 0).wins(w, '+y', 8, 1, { w: 2, h: 4 }).wins(w, '+x', 8, 1, { w: 2, h: 4 });
    for (const [x, y] of [[32, 3], [43, 3], [32, 14], [43, 14]] as const) s.box(x, y, th, 1, 1, 9, BEAM);
    s.hipRoof(w, th + 8, { paint: roof, steep: 0.9, over: 1 });
    s.flag(38, 9, th + 14, 10, red, { mark: 0xfff7e6 });
  } else {
    s.walls(w, 1, th, stone, slabs(0xb0a898)).quoins(w, 1, th, trim);
    for (const f of FACES) { s.wins(w, f, 8, 1, { w: 2, h: 5 }).wins(w, f, th - 9, 2, { w: 2, h: 5 }); if (t > 1) s.wins(w, f, 17, 1, { w: 2, h: 5 }); }
    const k = grow(w, 1);
    s.band(w, th, 2, trim).crenels(k, th + 2, stone, 4, 5);
    if (t === 3) s.steeple(rect(34, 5, 8, 8), th + 2, 14, roof, null).flag(38, 9, th + 15, 11, red, { mark: COL.gold, len: 9 });
    else s.flag(38, 9, th, 16, red, { mark: COL.gold, len: 9 });
    s.banner(w, '+y', 4, th - (t === 1 ? 9 : 10), 4, t === 1 ? 9 : 13, red).banner(w, '+x', 4, th - (t === 1 ? 9 : 10), 4, t === 1 ? 9 : 13, red, COL.gold, 2);
  }
  // Übungshof
  s.dummy(8, 24, 1).dummy(16, 24, 1).target(41, 21, '+y', 1).weaponRack(23, 20, 'x', 1);
  if (t === 0) { s.fence(3, 29, 12, 'x', 0x8a5c36, 6, 1).fence(24, 29, 21, 'x', 0x8a5c36, 6, 1).fence(45, 17, 13, 'y', 0x8a5c36, 6, 1); return; }
  if (t < 3) {
    // Palisade
    const spike = (x: number, y: number) => s.box(x, y, 1, 1, 1, 5 + ((x + y) % 2), MAT.flat((x + y) % 2 ? 0xa87444 : 0x8a5c36));
    for (let x = 3; x < 45; x++) if (x < 15 || x > 23) spike(x, 29);
    for (let y = 17; y < 29; y++) { spike(44, y); if (t === 2) spike(3, y); }
  } else {
    s.box(3, 28, 1, 12, 2, 5, stone).box(24, 28, 1, 21, 2, 5, stone).box(43, 17, 1, 2, 13, 5, stone);
    for (let x = 3; x < 45; x += 4) if (x < 13 || x > 23) s.box(x, 28, 6, 2, 2, 2, stone);
    for (const x of [14, 23]) s.box(x - 1, 27, 1, 3, 3, 10, trim).box(x, 28, 11, 1, 1, 2, MAT.glow(0xff9a3c)).set(x, 28, 13, MAT.glow(0xffd97a));
  }
  if (t >= 2) s.dummy(33, 24, 1).box(9, 18, 1, 1, 1, 1, IRON);
}, WAVE);

// ── Akademie ──

/** Armillarsphäre auf Sockel. */
function armillary(s: Site, x: number, y: number, z: number, r: number): void {
  s.box(x - 1, y - 1, z, 3, 3, 3, MAT.flat(0xe4ddcc)).box(x, y, z + 3, 1, 1, 2, GOLD);
  const c = z + 5 + r;
  for (let a = 0; a < 48; a++) {
    const q = (a / 48) * Math.PI * 2, u = Math.cos(q) * r, v = Math.sin(q) * r;
    s.set(x + u, y, c + v, COL.gold).set(x + u, y + v, c + u * 0.35, 0xf6d878);
  }
  s.line(x, y, c - r - 1, x, y, c + r + 1, MAT.flat(0xc9942f)).box(x - 1, y - 1, c - 1, 2, 2, 2, MAT.glow(0x8fd0ff));
  s.sparkle.push([x, y, c + r]);
}

const academy = defineModel(3, 2, 74, (s, t) => {
  const teal = t < 2 ? tiles(0x3f8f86) : seam(0x4fae9c), ridge = t < 2 ? MAT.flat(0x2c625c) : GOLD, trim = WHITE;
  const wall = t === 0 ? MAT.bricks(0xc88a62, 0xe6cda6) : ashlar(t === 3 ? 0xf0e8d6 : 0xe4d6ba);
  s.box(2, 2, 0, 44, 28, 1, slabs(0xd0c6ae));
  const r = rect(4, 4, 40, 15), H = [13, 16, 22, 24][t]!;
  const tall: WindowStyle = { w: 3, h: Math.min(9, H - 7), arch: true, frame: trim };
  s.walls(r, 1, H, wall).quoins(r, 1, H, trim).band(r, H, 1, trim);
  s.hipRoof(r, H + 1, { paint: teal, steep: 1, over: 1, ridge });
  s.wins(r, '+x', 5, 2, tall).wins(r, '-x', 5, 2, tall).wins(r, '-y', 5, 6, tall, 3);
  for (const u of [2, 7, 30, 35]) { s.win(r, '+y', u, 5, tall); if (t >= 2) s.win(r, '+y', u, 17, { h: 4, frame: trim }); }
  if (t >= 2) s.band(r, 15, 1, trim, 0).wins(r, '-y', 17, 6, { h: 4, frame: trim }).wins(r, '+x', 17, 2, { h: 4, frame: trim });
  // Säulenhalle
  const p = rect(15, 19, 18, 6);
  s.box(p.x - 1, p.y, 1, p.w + 2, 8, 2, slabs(0xe4dcc8)).box(p.x + 1, 27, 1, p.w - 2, 1, 1, trim);
  s.door(r, '+y', 17, 3, { w: 6, h: 8, arch: true, frame: trim, paint: MAT.planks(0x7a4a2c) });
  for (let i = 0; i < 5; i++) s.column(p.x + i * 4, 24, 3, H - 3, trim);
  s.box(p.x - 1, p.y, H, p.w + 2, 8, 2, trim);
  s.gableRoof(rect(p.x, 14, p.w, 12), H + 2, 'y', { paint: teal, fill: MAT.flat(0x3f8f86), steep: 0.7, over: 1, trim });
  s.glyph(rect(p.x, 25, p.w, 1), '+y', 7, H + 3, GLYPH.star);
  if (t === 0) {
    armillary(s, 38, 25, 1, 3);
    s.flowerbed(4, 22, 8, 4, BLOOM, 1).bush(43, 28, 1.6, COL.leaf, 1).box(6, 28, 1, 7, 1, 2, MAT.planks());
    return;
  }
  armillary(s, 39, 25, 1, t === 1 ? 3 : 4);
  s.flowerbed(4, 21, 9, 3, BLOOM, 1).lamp(12, 28, 8, 1).lamp(33, 28, 8, 1);
  // Mittelkuppel
  const R = [0, 5, 6.4, 7][t]!, z = H + 6, dh = Math.round(R * 1.2), dl = t === 3 ? 10 : 6;
  s.cylinder(24, 11, z, R, dl, wall).cylinder(24, 11, z + dl - 1, R + 1, 1, trim);
  for (let a = 0; a < 12; a++) { const q = (a / 12) * Math.PI * 2; s.box(24 + Math.round(Math.cos(q) * R), 11 + Math.round(Math.sin(q) * R), z + 2, 1, 1, dl - 4, a % 2 === 0 ? MAT.flat(LIT) : trim); }
  s.dome(24, 11, z + dl, R, dh, teal).cylinder(24, 11, z + dl + dh - 1, 1.2, 3, trim).box(24, 11, z + dl + dh + 2, 1, 1, 4, GOLD);
  if (t >= 2) {
    // Sternwarte mit offener Kuppel und Fernrohr
    const th = t === 3 ? 38 : 31;
    s.roundTower(9, 20, 1, 5, th, wall, { lights: t === 3 ? 3 : 2 });
    s.dome(9, 20, th + 2, 5.6, 6, seam(0x6f7fa8));
    s.box(9, 21, th + 3, 2, 6, 5, MAT.flat(0x2a2440)).line(9, 22, th + 5, 10, 27, th + 10, GOLD).line(10, 22, th + 5, 11, 27, th + 10, MAT.flat(0xc9942f));
  }
  if (t === 3) {
    s.roundTower(40, 8, 1, 4, 34, wall, { roof: teal, roofH: 14, lights: 3 }).statue(17, 29, 1, 0xe8e0cc).statue(30, 29, 1, 0xe8e0cc);
  }
});

// ── Botschaft ──

const NATIONS: readonly (readonly [RGB, RGB])[] = [[0xc2413b, 0xf6e8c8], [0x3a62b0, 0xe9b949], [0x3e8a4c, 0xf6e8c8], [0xe0a030, 0x7a2f2c], [0x7d4f9e, 0xf6e8c8]];

const embassy = defineModel(2, 2, 72, (s, t) => {
  const roof = tiles(0xa04468), ridge = MAT.flat(t === 3 ? COL.gold : 0x6e2c48), trim = WHITE;
  const wall = t < 2 ? MAT.plaster(0xf4d8c0) : ashlar(0xf2d9c4);
  s.box(2, 2, 0, 28, 28, 1, slabs(0xd0c6ae));
  const r = rect(4, 4, 21, 15), H = [13, 23, 25, 30][t]!;
  s.walls(r, 1, H, wall).quoins(r, 1, H, trim).band(r, H, 1, trim);
  s.hipRoof(r, H + 1, { paint: roof, steep: t === 3 ? 1.2 : 0.95, over: 1, ridge });
  const w: WindowStyle = { h: 6, frame: trim, arch: true };
  s.wins(r, '+x', 5, 2, w).wins(r, '-x', 5, 2, w).wins(r, '-y', 5, 4, w).win(r, '+y', 2, 5, w).win(r, '+y', 17, 5, w);
  if (t > 0) s.band(r, 13, 1, trim).wins(r, '+y', 16, 3, w).wins(r, '+x', 16, 2, w, 1).wins(r, '-x', 16, 2, w).wins(r, '-y', 16, 4, w);
  s.door(r, '+y', 8, 1, { w: 6, h: 8, arch: true, frame: trim, paint: MAT.planks(0x7a2f44) });
  // Balkon auf Säulen
  s.box(9, 19, 12, 12, 6, 1, trim).column(10, 23, 1, 11, trim).column(18, 23, 1, 11, trim);
  if (t > 0) s.fence(9, 24, 12, 'x', 0xfff7e6, 3, 13).fence(9, 19, 5, 'y', 0xfff7e6, 3, 13).fence(20, 19, 5, 'y', 0xfff7e6, 3, 13);
  else s.gableRoof(rect(10, 16, 10, 8), 13, 'y', { paint: roof, fill: trim, steep: 0.8, over: 1, ridge });
  // Roter Teppich
  s.box(12, 19, 1, 6, 11, 1, (x) => (x === 12 || x === 17 ? COL.gold : 0xb03038));
  s.chimney(6, 6, H + 4, 9, wall, 3);
  // Flaggenreihe der Reiche
  const spots: readonly (readonly [number, number, number])[] = [[3, 28, 24], [29, 21, 22], [29, 11, 27], [29, 2, 32], [3, 21, 30]];
  spots.slice(0, t + 2).forEach(([x, y, h], i) => {
    const [a, b] = NATIONS[i]!, side = x > 26;
    s.box(x - 1, y - 1, 1, side ? 2 : 3, 3, 1, trim).flag(x, y, 1, h + (t > 1 ? 3 : 0), a, { mark: b, len: 8, wid: 6, phase: i, dir: side ? 'y' : 'x', pole: MAT.flat(0xe8e0d0), tail: i % 2 === 0 });
  });
  if (t >= 1) s.dormer('+y', 12, 18, H + 2, 5, trim, { paint: roof, ridge });
  if (t >= 2) {
    const c = rect(11, 7, 8, 8), cz = H + (t === 3 ? 8 : 6);
    squareTower(s, c, cz, 10, wall, trim, { at: [cz + 3], n: 2, win: { w: 2, h: 5, arch: true, frame: trim } });
    s.steeple(c, cz + 10, t === 3 ? 13 : 9, roof, null).flag(15, 11, cz + (t === 3 ? 23 : 19), 9, 0xf6e8c8, { mark: 0xa04468, len: 7, wid: 4 });
    s.cypress(24, 23, 8, 1.5, 0x3f7a42, 1);
  } else s.bush(5, 22, 1.8, COL.leaf, 1, 0xf4f0e4).bush(24, 22, 1.8, COL.leaf, 1, 0xf4f0e4);
}, WAVE);

// ── Schatzkammer ──

const treasury = defineModel(2, 2, 62, (s, t) => {
  const dark = t === 3 ? ashlar(0x8d8fa2) : MAT.stone(0x85879a), trim = MAT.flat(t >= 2 ? COL.gold : 0xb8bac8), rail = ashlar(0xa4a6b8);
  s.box(2, 2, 0, 28, 28, 1, slabs(0xb4b2b8));
  const r = rect(5, 5, 21, 18), H = [14, 18, 22, 25][t]!;
  // Geböschter Sockel
  for (let k = 0; k < 3; k++) s.walls(grow(r, 2 - k), 1 + k * 2, 2, dark);
  s.walls(r, 1, H, dark, slabs(0xa4a6b8)).band(r, H - 5, 1, trim, 0).band(r, H, 1, rail).crenels(grow(r, 1), H + 1, dark, 4, 5);
  // Eisenbänder
  for (const f of FACES) for (const u of [3, s.len(r, f) - 4]) s.on(r, f, u, 7, 1, H - 12, IRON, 1);
  for (const f of ['+x', '-x', '-y'] as const) s.wins(r, f, H - 9, 2, { w: 3, h: 3, bars: true, frame: IRON });
  // Runde Panzertür
  const D = 5.2, cx = 10, cz = 7;
  for (let k = -6; k <= 6; k++) for (let i = -6; i <= 6; i++) {
    const q = Math.hypot(i, k);
    if (q > D + 0.9 || cz + k < 1) continue;
    const spoke = (i === 0 || k === 0) && q < 3.4;
    s.on(r, '+y', cx + i, cz + k, 1, 1, MAT.flat(q > D - 0.2 ? (Math.floor(Math.atan2(k, i) * 5) % 2 === 0 ? 0xffe08a : COL.gold) : spoke ? COL.gold : q > 2.8 && q < 3.6 ? 0x4a5060 : 0x9aa4b4), q > D - 0.2 ? 2 : 1).on(r, '+y', cx + i, cz + k, 1, 1, IRON, 0);
  }
  // Goldhaufen, Truhe, Karren
  s.coins(6, 27, 1, 3);
  s.box(21, 26, 1, 6, 4, 3, MAT.planks(0x8a4a2c)).box(21, 26, 4, 6, 4, 1, MAT.noisy(COL.gold, 0.4)).box(21, 26, 5, 6, 1, 3, MAT.planks(0x8a4a2c)).box(23, 29, 2, 2, 1, 2, GOLD);
  s.sparkle.push([24, 28, 6]);
  if (t === 0) { s.hipRoof(rect(9, 8, 13, 12), H + 1, { paint: tiles(0x4c4f72), steep: 0.9, over: 0, ridge: trim }); return; }
  s.coins(17, 28, 1, 2);
  // Ecktürme
  const th = H + (t === 3 ? 9 : 4), towers: readonly (readonly [number, number])[] = t === 1 ? [[26, 23]] : [[5, 5], [26, 5], [5, 22], [26, 22]];
  const roof = tiles(0x4c4f72);
  for (const [x, y] of towers) {
    s.cylinder(x, y, 1, 3.4, th, dark).cylinder(x, y, H - 5, 3.9, 1, trim);
    for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3]] as const) s.box(x + dx, y + dy, th - 5, 1, 1, 4, MAT.flat(LIT));
    if (t === 3) s.cylinder(x, y, th, 4, 1, trim).spire(x, y, th + 1, 4.4, 11, roof);
    else s.cylinder(x, y, th, 4, 1, trim).roundCrenels(x, y, th + 1, 4, dark, 3);
  }
  if (t === 1) s.hipRoof(rect(9, 8, 13, 12), H + 1, { paint: roof, steep: 1, over: 0, ridge: GOLD });
  else {
    const R = t === 3 ? 7 : 6;
    s.cylinder(15, 13, H + 1, R, t === 3 ? 6 : 4, rail).cylinder(15, 13, H + (t === 3 ? 6 : 4), R + 0.8, 1, trim);
    for (let a = 0; a < 10; a++) { const q = (a / 10) * Math.PI * 2; s.box(15 + Math.round(Math.cos(q) * R), 13 + Math.round(Math.sin(q) * R), H + 2, 1, 1, 3, MAT.flat(LIT)); }
    const dz = H + (t === 3 ? 7 : 5);
    s.dome(15, 13, dz, R, R + 1, seam(COL.gold)).box(15, 13, dz + R + 1, 1, 1, 4, GOLD);
    s.sparkle.push([15, 13, dz + R + 3], [12, 16, dz + 4]);
    s.coins(7, 26, 1, 4).sack(12, 27, 1, 0xb99a5a).set(13, 28, 4, COL.gold).coins(28, 24, 1, 2);
  }
});

// ── Schloss ──

const castle = defineModel(4, 4, 116, (s, t) => {
  const stone = ashlar([0xb4ab9a, 0xc4bba8, 0xd6ccb8, 0xece4d4][t]!), trim = MAT.flat(t === 3 ? 0xfff7e6 : 0xe2dac8);
  const roofC = 0x3f62b4, roof = tiles(roofC), ridge = t >= 2 ? GOLD : MAT.flat(0x2a4480);
  const blue = 0x3a62b0;
  // Burghof
  s.box(3, 3, 0, 58, 58, 1, t < 2 ? MAT.noisy(0xb8a070, 0.12) : slabs(0xd4c9b2));
  // Ringmauer mit Wehrgang
  const ring = rect(9, 9, 46, 46), wallH = [11, 12, 13, 14][t]!;
  s.band(ring, 1, wallH, stone, 2).band(grow(ring, 2), wallH, 1, trim, 0).crenels(grow(ring, 2), wallH + 1, stone, 3, 5);
  for (const f of FACES) for (const u of [12, 38]) s.on(grow(ring, 2), f, u - 1, 5, 1, 4, MAT.flat(0x3a3440));
  // Bergfried und Palas
  const keep = rect(15, 12, 30, 22), K = [28, 32, 38, 42][t]!;
  s.walls(keep, 1, K, stone, slabs(0xb8b0a0)).quoins(keep, 1, K, trim).band(keep, 14, 1, trim, 0).band(keep, K, 1, t === 3 ? GOLD : trim);
  const tall: WindowStyle = { w: 3, h: 7, arch: true, frame: trim };
  for (const f of FACES) {
    const n = f[1] === 'y' ? 4 : 3;
    s.wins(keep, f, 18, n, tall, f === '+y' ? 0 : 1);
    if (K > 35) s.wins(keep, f, 29, n, { ...tall, h: 6 }); else if (t === 1) s.wins(keep, f, 27, n, { h: 3, w: 2, frame: trim });
  }
  if (t === 0) s.crenels(grow(keep, 1), K + 1, stone, 4, 6).hipRoof(rect(19, 16, 22, 14), K, { paint: roof, steep: 0.8, over: 0, ridge });
  else {
    s.crenels(grow(keep, 1), K + 1, stone, 3, 5).gableRoof(rect(17, 14, 26, 18), K, 'x', { paint: roof, fill: stone, steep: 1.25, over: 0, ridge, trim });
    for (const x of [20, 35]) s.dormer('+y', x, 31, K + 3, 5, trim, { paint: roof, ridge });
  }
  // Thronsaal-Vorbau mit Portal
  const hall = rect(22, 32, 16, 9), hh = [16, 22, 27, 30][t]!;
  s.walls(hall, 1, hh, stone).quoins(hall, 1, hh, trim).gableRoof(hall, hh, 'y', { paint: roof, fill: stone, steep: 1.25, over: 1, ridge, trim });
  s.door(hall, '+y', 5, 2, { w: 6, h: 9, arch: true, frame: t >= 2 ? GOLD : trim, steps: 1, paint: MAT.planks(0x7a3a2c) });
  if (hh > 18) s.win(hall, '+y', 5, 14, { w: 6, h: Math.min(12, hh - 15), arch: true, frame: trim, glass: stained }).wins(hall, '+x', 14, 1, { ...tall, h: 6 }).wins(hall, '-x', 14, 1, { ...tall, h: 6 });
  s.glyph(hall, '+y', 6, hh + 1, GLYPH.shield);
  // Türme: hinten hoch, vorn niedrig, damit der Hof sichtbar bleibt
  const conical = t >= 1;
  const tower = (x: number, y: number, r: number, h: number, rh: number, lights: number, z = 1) =>
    s.roundTower(x, y, z, r, h, stone, conical ? { roof, roofH: rh, lights } : { lights });
  tower(8, 8, 5, [28, 32, 38, 46][t]!, 18, 3);
  tower(55, 8, 5, [22, 26, 30, 34][t]!, 17, 2);
  tower(8, 55, 5, [22, 26, 30, 34][t]!, 17, 2);
  tower(55, 55, 5, [15, 18, 20, 22][t]!, 15, 1);
  // Hauptturm auf dem Bergfried
  const mainH = [K + 14, K + 18, K + 25, K + 30][t]!;
  if (t < 2) {
    const m = rect(17, 12, 12, 12);
    s.walls(m, K, mainH - K, stone, slabs()).quoins(m, K, mainH - K, trim).band(m, mainH - 1, 1, trim);
    for (const f of FACES) s.wins(m, f, mainH - 9, 2, { w: 2, h: 5, frame: trim, arch: true });
    s.crenels(grow(m, 1), mainH, stone, 4, 5);
    if (t === 1) s.steeple(rect(19, 14, 8, 8), mainH, 15, roof, null).flag(23, 18, mainH + 14, 12, blue, { mark: COL.gold, len: 11, wid: 6 });
    else s.flag(23, 18, mainH, 17, blue, { mark: COL.gold, len: 11, wid: 6 });
  } else {
    s.tube(24, 18, K, 7, mainH - K, stone).cylinder(24, 18, mainH - 12, 7.8, 1, trim).cylinder(24, 18, mainH - 2, 8.4, 2, trim);
    for (const [dx, dy] of [[7, 0], [-7, 0], [0, 7], [0, -7]] as const) for (const k of [mainH - 9, mainH - 20]) s.box(24 + dx - (dy ? 1 : 0), 18 + dy - (dx ? 1 : 0), k, dy ? 3 : 1, dx ? 3 : 1, 5, MAT.flat(LIT));
    s.spire(24, 18, mainH, 9.4, t === 3 ? 30 : 26, roof).flag(24, 18, mainH + (t === 3 ? 30 : 26), 11, blue, { mark: COL.gold, len: 11, wid: 6 });
    // Zwillingstürmchen am Palas
    tower(44, 13, 4, K + (t === 3 ? 20 : 11), 16, 2);
    tower(44, 33, 3.4, K + 3, 13, 2);
    tower(16, 33, 3.4, K + 3, 13, 2);
  }
  // Torhaus mit Fallgatter
  const gate = rect(23, 49, 17, 11), gh = [18, 20, 22, 24][t]!;
  s.walls(gate, 1, gh, stone, slabs(0xb8b0a0)).quoins(gate, 1, gh, trim).band(gate, gh, 1, trim).crenels(grow(gate, 1), gh + 1, stone, 3, 4);
  for (const f of ['+y', '-y'] as const) {
    s.on(gate, f, 4, 1, 9, 12, trim).on(gate, f, 5, 1, 7, 10, (x, _y, z) => (x % 2 === 0 || z % 3 === 0 ? 0x5a5a68 : 0x1e1826)).on(gate, f, 4, 11, 1, 2, stone).on(gate, f, 12, 11, 1, 2, stone).on(gate, f, 5, 10, 1, 1, trim).on(gate, f, 11, 10, 1, 1, trim);
    s.wins(gate, f, 15, 2, { w: 2, h: 4, frame: trim });
  }
  s.box(27, 60, 0, 9, 3, 1, MAT.planks(0x8a5c36));
  s.glyph(gate, '+y', 6, 13, GLYPH.shield);
  if (t >= 1) s.hipRoof(rect(26, 51, 11, 7), gh, { paint: roof, steep: 1.3, over: 0, ridge });
  s.banner(gate, '+y', 0, gh - 2, 3, 11, blue).banner(gate, '+y', 14, gh - 2, 3, 11, blue, COL.gold, 1);
  // Banner am Bergfried
  if (t >= 1) s.banner(keep, '+y', 1, K - 2, 4, 14, blue).banner(keep, '+y', 25, K - 2, 4, 14, blue, COL.gold, 2).banner(keep, '+x', 9, K - 2, 4, 14, blue, COL.gold, 1);
  s.flag(55, 55, [16, 32, 34, 36][t]!, 9, blue, { len: 7, wid: 4, phase: 2 });
  if (t >= 1) s.flag(8, 8, [0, 50, 56, 64][t]!, 9, blue, { len: 7, wid: 4, phase: 1 });
  // Hofleben
  s.box(27, 42, 1, 7, 8, 1, (x) => (t >= 2 ? (x === 27 || x === 33 ? COL.gold : 0xa8342f) : 0xd4c9b2));
  if (t < 2) {
    s.dummy(17, 45, 1).barrel(43, 44, 1).crate(46, 40, 1).weaponRack(41, 50, 'x', 1);
    s.chimney(40, 15, K, 18, stone, 3);
  } else {
    s.fountain(17, 45, 4, 1).fountain(45, 44, 4, 1).flowerbed(39, 49, 11, 3, BLOOM, 1).flowerbed(12, 50, 9, 3, BLOOM, 1).cypress(22, 46, 9, 1.6, 0x3f7a42, 1).cypress(39, 44, 9, 1.6, 0x3f7a42, 1);
    s.chimney(39, 26, K + 6, 13, stone, 3).chimney(33, 15, K + 6, 14, stone, 3);
  }
  if (t === 3) {
    // Goldene Kuppel der Schlosskapelle
    s.walls(rect(47, 18, 7, 20), 1, 20, stone).hipRoof(rect(47, 18, 7, 20), 20, { paint: roof, steep: 1.4, over: 1, ridge });
    s.wins(rect(47, 18, 7, 20), '+x', 12, 4, { w: 2, h: 6, arch: true, frame: trim, glass: stained });
    s.cylinder(35, 23, K + 10, 5, 8, stone).cylinder(35, 23, K + 17, 6, 1, trim).dome(35, 23, K + 18, 5, 7, seam(COL.gold)).box(35, 23, K + 25, 1, 1, 5, GOLD);
    for (const [dx, dy] of [[5, 0], [0, 5], [-5, 0], [0, -5]] as const) s.box(35 + dx, 23 + dy, K + 12, 1, 1, 4, MAT.flat(LIT));
    s.sparkle.push([35, 23, K + 29], [24, 18, mainH + 32]);
  }
}, WAVE);

export const CIVIC_MODELS: ModelRegistry = {
  market, warehouse, tavern, tradehouse, bank, guild, townhall, chapel, watchtower, healer, library, barracks, academy, embassy, treasury, castle,
};
