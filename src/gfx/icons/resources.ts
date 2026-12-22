import type { ResourceId } from '../../game/types';
import { type Pix, noise, ramp } from '../pixel';
import { C, coin, disc, glint, hammer, sword } from './objects';

type Painter = (p: Pix) => void;

/** Erzbrocken: kantiger Fels mit eingesprengten Knollen. */
function ore(rock: number, vein: number, spots: readonly (readonly [number, number, number])[], shine = 0xffffff): Painter {
  return (p) => {
    p.part(rock, (m) => m.poly([12, 5], [17, 3], [21.5, 8], [22, 15], [18, 19], [12, 17]), { round: 3, bias: -0.18 });
    p.part(rock, (m) => m.poly([2, 13], [5, 6], [11, 3.5], [16, 8], [17.5, 16], [13, 21], [5, 21]), { round: 3.6 });
    p.fill(ramp(rock)[1], (m) => m.line(12, 13, 16, 17, 1.1).line(12, 13, 12.6, 20, 1), { clip: true });
    for (const [x, y, r] of spots) p.part(vein, (m) => m.poly([x - r, y], [x - r * 0.3, y - r], [x + r, y - r * 0.4], [x + r * 0.7, y + r * 0.8], [x - r * 0.4, y + r]), { round: 1.6, clip: true });
    const s = spots[0]!;
    p.dots(shine, Math.floor(s[0] - 1), Math.floor(s[1] - 1));
  };
}

/** Barren: trapezförmige Stirnseite (Mitte unten x,y), Körper läuft nach rechts hinten. */
function ingot(p: Pix, x: number, y: number, tone: number, w = 9, h = 6, run = 6): void {
  const r = ramp(tone), b = w / 2, t = b - 1.5, up = run * 0.5;
  p.part(r, (m) => m.poly([x - b, y], [x - t, y - h], [x - t + run, y - h - up], [x + t + run, y - h - up], [x + b + run, y - up], [x + b, y]), { round: 0 });
  p.fill(r[4], (m) => m.poly([x - t, y - h], [x - t + run, y - h - up], [x + t + run, y - h - up], [x + t, y - h]));
  p.fill(r[1], (m) => m.poly([x + t, y - h], [x + t + run, y - h - up], [x + b + run, y - up], [x + b, y]));
  p.fill(r[3], (m) => m.poly([x - b, y], [x - t, y - h], [x + t, y - h], [x + b, y]));
  p.fill(r[5], (m) => m.rect(Math.ceil(x - t), y - h, Math.floor(t * 2), 1), { clip: true });
  p.fill(r[2], (m) => m.rect(x - 1.5, y - 4, 3, 2), { clip: true });
}

export const RESOURCE_ICONS: Record<ResourceId, Painter> = {
  gold: (p) => {
    for (const y of [22, 19, 16]) disc(p, 16.5, y, 5);
    for (const y of [22, 19]) disc(p, 6.5, y, 4.6);
    coin(p, 9.5, 9.5, 7.2);
    p.fill(0xa8641a, (m) => m.grid(6, 7, ['#..#..#', '#.###.#', '#######', '.#####.']));
    p.fill(0xfff0b4, (m) => m.grid(6, 12, ['.#####.']));
    glint(p, 19, 5, 1, 0xfff0b0);
  },
  wood: (p) => {
    const log = (cx: number, cy: number) => {
      p.part(0x8d5a30, (m) => m.line(cx, cy, cx + 8, cy - 4, 8), { round: 3.4 });
      p.fill(0x5f3820, (m) => m.line(cx + 5, cy - 6, cx + 9, cy - 8, 1).line(cx + 6, cy - 1, cx + 10, cy - 3, 1), { clip: true });
      p.part(0xe9b872, (m) => m.ellipse(cx, cy, 4), { round: 1.3 });
      p.fill(0xb97b41, (m) => m.arc(cx, cy, 2.1, 1), { clip: true });
      p.dots(0x9a6031, Math.floor(cx), Math.floor(cy));
    };
    log(10.5, 8.2);
    log(5.2, 17);
    log(13.8, 17.6);
  },
  stone: (p) => {
    p.part(C.stone, (m) => m.poly([7, 5], [12, 2], [18, 5], [19, 12], [7, 13]), { round: 3, bias: -0.12 });
    p.part(0xb2b4ba, (m) => m.poly([12, 13], [16, 9.6], [21.6, 12], [22.6, 18], [19, 21.6], [12, 21]), { round: 3 });
    p.part(0xbfc1c6, (m) => m.poly([1.6, 16], [4.6, 10.6], [10, 9.6], [14, 14], [14, 20], [10, 22], [3, 21]), { round: 3.4 });
    p.dots(0x6d6c7c, 6, 17, 7, 18, 7, 19, 17, 16, 18, 17, 12, 7, 13, 8);
  },
  food: (p) => {
    p.part(C.green, (m) => m.ellipse(17, 8, 4.6), { round: 3.4 });
    p.fill(0xa9e06a, (m) => m.line(17, 5, 17, 11, 0.9).line(14.6, 7, 17, 9, 0.9).line(19.4, 7, 17, 9, 0.9), { clip: true });
    p.part(0xf08a2c, (m) => m.poly([10.4, 5], [14.4, 7], [10, 16], [7, 14]), { round: 2 });
    p.part(C.leaf, (m) => m.line(12.6, 5.6, 11, 2, 1.8).line(12.8, 5.6, 14.4, 2, 1.8).line(12.8, 5.6, 16.4, 4, 1.4), { round: 1.4 });
    p.part(C.red, (m) => m.ellipse(6.4, 10, 4.2, 4), { round: 3.6 });
    p.fill(0x5b3420, (m) => m.line(6.6, 6.4, 7.4, 4.2, 1.1));
    p.dots(0xffc9b0, 4, 8, 5, 8);
    p.part(0xc08443, (m) => m.poly([1.6, 12], [22.4, 12], [19.4, 22], [4.6, 22]), { round: 2.6 });
    p.fill((x, y) => ((x + (y >> 1) * 2) % 4 < 2 ? 0x8f5a2b : 0xd9a05b), (m) => m.poly([3.6, 14.6], [20.4, 14.6], [18.6, 21], [5.4, 21]).cut((k) => { for (let y = 16; y < 21; y += 2) k.rect(0, y, 24, 1); }), { clip: true });
    p.part(0xe0ad67, (m) => m.line(2.4, 13, 21.6, 13, 2.4), { round: 1.4 });
  },
  water: (p) => {
    p.part(C.water, (m) => m.poly([12, 1], [15.4, 6.6], [18.4, 11], [5.6, 11], [8.6, 6.6]).ellipse(12, 14.4, 7.4, 7.5), { round: 6 });
    p.fill(0xe8fbff, (m) => m.ellipse(8.8, 12.4, 1.4, 2.4), { clip: true });
    p.fill(0x8fd8ff, (m) => m.arc(12, 14.2, 5.4, 1.4, 10, 80), { clip: true });
  },
  grain: (p) => {
    const stalk = (x: number, y: number) => p.part(0xd29c36, (m) => m.line(x, y, 12, 15, 1.4).line(12, 15, 24 - x * 0.92 - 1, 22, 1.4), { round: 1 });
    p.part(0xd29c36, (m) => m.poly([10, 14], [14, 14], [18, 22.4], [6, 22.4]), { round: 2 });
    p.fill(0xa06d28, (m) => m.line(11, 15, 9, 22, 0.9).line(13, 15, 15, 22, 0.9), { clip: true });
    stalk(5, 9);
    stalk(19, 9);
    const ear = (x: number, y: number, ux: number, uy: number) => {
      for (let i = 3; i >= 0; i--) for (const s of [-1, 1]) {
        const cx = x - ux * i * 2.4 - uy * s * 1.7, cy = y - uy * i * 2.4 + ux * s * 1.7;
        p.part(0xf9cd4c, (m) => m.line(cx, cy, cx + ux * 1.3, cy + uy * 1.3, 2.5), { round: 1.5 });
      }
      p.part(0xf9cd4c, (m) => m.line(x + ux, y + uy, x + ux * 2.6, y + uy * 2.6, 2.4), { round: 1.5 });
    };
    ear(4.6, 6.4, -0.55, -0.83);
    ear(19.4, 6.4, 0.55, -0.83);
    ear(12, 4.4, 0, -1);
    p.part(C.crimson, (m) => m.rect(9, 14, 6, 3), { round: 1.4 });
  },
  clay: (p) => {
    // Feuchte Lehmklumpen mit Spatenstich.
    p.part(0xb8653c, (m) => m.poly([1.4, 20], [3, 14], [8, 11], [15, 10.6], [20.6, 14], [22.6, 20], [20, 22.4], [4, 22.4]), { round: 4 });
    p.part(0xcf7a49, (m) => m.ellipse(9.4, 11, 5.6, 4.8), { round: 4 });
    p.part(0xc26d40, (m) => m.ellipse(16.4, 16, 4.8, 4), { round: 3.6 });
    p.fill(0xffdcb8, (m) => m.line(6.6, 9, 8.6, 7.8, 1.2).line(14, 14.2, 15.4, 13.6, 1), { clip: true });
    p.part(0x8c472c, (m) => m.line(6, 17.6, 10, 18.6, 1.2), { round: 0, edge: false });
    p.part(C.wood, (m) => m.line(20.6, 2.6, 15.6, 9, 2.2), { round: 1.4 });
    p.part(C.steel, (m) => m.poly([13, 6.6], [18, 10.6], [14.4, 14.6], [10.4, 14.4], [10.4, 10.4]), { round: 2 });
  },
  fiber: (p) => {
    // Gebundene Flachsgarbe mit blauen Blüten.
    p.part(0xc9c473, (m) => m.poly([3, 6], [21, 6], [14.6, 15], [18.6, 22.4], [5.4, 22.4], [9.4, 15]), { round: 2 });
    for (const x of [-7, -4.6, -2.2, 0, 2.2, 4.6, 7]) p.fill(Math.abs(x) % 4.4 < 1 || Math.abs(x) === 4.6 ? 0x7f8a3c : 0xf0e8ac, (m) => m.line(12 + x, 6, 12 + x * 0.3, 15, 0.9).line(12 + x * 0.3, 16, 12 + x * 0.8, 22, 0.9), { clip: true });
    p.part(C.brown, (m) => m.rect(9, 13, 6, 3), { round: 1.4 });
    for (const [x, y] of [[3.5, 5.5], [8.5, 3.5], [12.5, 6.5], [15.5, 3.5], [20.5, 5.5]] as const) {
      p.part(0x5b84f2, (m) => m.ellipse(x, y, 2.1), { round: 1.8 });
      p.dots(0xffe27a, Math.floor(x), Math.floor(y));
    }
  },
  iron_ore: ore(0x8d8189, 0xd2512c, [[8, 9, 2.6], [12.4, 15.4, 2.6], [6.4, 16.6, 2.2], [18.6, 9, 2]], 0xffc09a),
  copper_ore: ore(0x7f7a86, 0x2fc09a, [[8.6, 9, 2.8], [6, 16, 2.4], [13, 16, 2.4], [18.4, 10, 2.2]], 0xd8fff0),
  silver_ore: ore(0x56607c, 0xe6f1ff, [[9, 9, 2.6], [6, 15.6, 2.4], [13, 15, 2.6], [18.6, 9.4, 2]], 0xffffff),
  gold_ore: (p) => {
    ore(0xd9cfd2, C.gold, [[9, 8.6, 2.4], [18.6, 9.4, 2]], 0xfff6c8)(p);
    p.part(C.gold, (m) => m.path(2.2, [4, 17], [8, 14], [11, 16.6], [15.4, 13]), { round: 1.4, clip: true });
    glint(p, 20, 4, 1, 0xfff0b0);
  },
  coal: (p) => {
    const tone = 0x4a4660;
    p.part(tone, (m) => m.poly([7, 8], [11, 3], [17, 4], [19, 10], [14, 14], [8, 13]), { round: 2.4 });
    p.part(tone, (m) => m.poly([12, 14], [17, 9], [22, 12.6], [22.4, 18], [18, 22], [12.6, 20.6]), { round: 2.4 });
    p.part(tone, (m) => m.poly([1.6, 16], [5, 10.6], [11, 11.4], [14, 16], [12, 21.6], [4, 21.6]), { round: 2.6 });
    p.fill(0xc4c8ec, (m) => m.poly([5, 12], [8.6, 11.8], [6.4, 14.4]).poly([11, 4.6], [14.4, 4.8], [11.6, 7.2]).poly([16.6, 11], [19, 12], [16.6, 13.6]), { clip: true });
    p.dots(0xff8a3a, 10, 18, 11, 18, 17, 17, 13, 10);
  },
  sand: (p) => {
    p.part(0xe9c878, (m) => m.poly([1.4, 21], [6, 15.4], [10, 9.6], [12.4, 8], [15, 10], [18.6, 15.6], [22.6, 21], [20, 22.4], [4, 22.4]), { round: 5, dither: true });
    p.fill((x, y) => (noise(x, y, 3) > 0.5 ? 0xb98a45 : 0xfff2c4), (m) => m.where((x, y) => y > 10 && noise(Math.floor(x), Math.floor(y), 9) > 0.87), { clip: true });
    // Rieselnder Sand aus der Sanduhr-Hand: feiner Strahl.
    p.fill(0xe9c878, (m) => m.rect(12, 2, 1, 6));
    p.fill(0xfff0c0, (m) => m.rect(12, 1, 1, 2).rect(12, 5, 1, 1));
    p.dots(0xe9c878, 10, 5, 14, 4, 15, 7, 9, 8);
  },
  hides: (p) => {
    p.part(0x9a6238, (m) => m.poly([8.6, 3], [15.4, 3], [17, 6], [22, 4.4], [22.4, 8], [18, 11], [18.4, 15], [22, 19], [19.6, 21.4], [15.6, 18.6], [12, 22.4], [8.4, 18.6], [4.4, 21.4], [2, 19], [5.6, 15], [6, 11], [1.6, 8], [2, 4.4], [7, 6]), { round: 2.6 });
    p.part(0xd9a878, (m) => m.poly([10, 6], [14, 6], [15.6, 11], [14.6, 16], [12, 18.6], [9.4, 16], [8.4, 11]), { round: 3, edge: false });
    p.dots(0x6d3f26, 7, 8, 16, 8, 6, 16, 17, 16, 7, 12, 16, 13, 4, 6, 19, 6);
    p.dots(0xb98455, 11, 10, 13, 13, 11, 15);
  },
  planks: (p) => {
    for (const [i, y] of [22.4, 18, 13.6].entries()) {
      p.isoBox(12 + (i % 2) - 1, y, 10, 10, 3, 0xd9964e);
      p.fill(0x9a5f2c, (m) => m.line(6 + (i % 2), y - 8, 16 + (i % 2), y - 13 + 2, 0.9), { clip: true });
    }
    p.dots(0x9a5f2c, 9, 8, 14, 9, 13, 5);
  },
  bricks: (p) => {
    const tone = 0xcf5236;
    p.isoBox(7.5, 22.6, 5, 6, 5, tone);
    p.isoBox(16.5, 22.6, 5, 6, 5, tone);
    p.isoBox(12, 13.8, 6, 7, 5, tone);
    p.dots(0xf5a583, 4, 18, 13, 18, 8, 9).dots(0x9c3626, 3, 20, 12, 20, 7, 11);
  },
  iron: (p) => {
    const tone = 0x7f92ae;
    ingot(p, 5.5, 22, tone, 9, 6, 5);
    ingot(p, 14.5, 22, tone, 9, 6, 5);
    ingot(p, 10, 14, tone, 9, 6, 5);
  },
  copper: (p) => {
    ingot(p, 9, 22, C.copper, 14, 7, 7);
    ingot(p, 8, 13, C.copper, 11, 6, 7);
    glint(p, 19, 5, 2, 0xffd9b8);
  },
  silver: (p) => {
    ingot(p, 8.6, 20, C.silver, 15, 9, 6);
    p.fill(0x8fa2c8, (m) => m.grid(7, 13, ['..#..', '.###.', '#####', '.###.', '..#..']), { clip: true });
    glint(p, 5, 5, 2, 0xe8f4ff);
    glint(p, 20, 4, 1, 0xe8f4ff);
  },
  gold_bars: (p) => {
    ingot(p, 5.5, 22, C.gold, 9, 6, 5);
    ingot(p, 14.5, 22, C.gold, 9, 6, 5);
    ingot(p, 10, 14, C.gold, 9, 6, 5);
    p.fill(0xa8641a, (m) => m.grid(8, 10, ['#.#.#', '#####']), { clip: true });
    glint(p, 4, 4, 2, 0xfff0a8);
    glint(p, 21, 6, 1, 0xfff0a8);
  },
  tools: (p) => {
    // Säge hinter dem Hammer.
    p.part(C.steel, (m) => m.poly([1.4, 4.4], [4.4, 1.4], [17.6, 13], [13, 17.6]), { round: 1.4, bias: -0.06 });
    p.fill(0x4c5a72, (m) => { for (let i = 0; i < 5; i++) m.px(3 + i * 2, 7 + i * 2); }, { clip: true });
    p.part(C.crimson, (m) => m.poly([12.6, 16.6], [16.6, 12.6], [21.8, 17], [22, 20], [20, 22], [17, 21.8]).cut((k) => k.ellipse(18, 18, 1.5)), { round: 1.8 });
    hammer(p, 0x8fa0b8);
  },
  cloth: (p) => {
    // Stoffballen: schräge Rolle mit herabfallender Bahn.
    p.part(C.red, (m) => m.poly([2.4, 9], [12, 6], [21.6, 13], [21.6, 21], [17.4, 19.6], [13.6, 22.4], [9, 19.6], [5.6, 21], [2.4, 18]), { round: 2.6 });
    p.fill(0x8c1f33, (m) => m.line(8, 14, 9, 20, 1.1).line(14, 16, 13.6, 22, 1.1).line(4.6, 13, 5.4, 20, 0.9), { clip: true });
    p.fill(0xffce52, (m) => m.path(1.2, [2, 16], [5.4, 18.4], [9.2, 17], [13.4, 19.6], [17.6, 17], [22, 18.4]), { clip: true });
    p.part(C.red, (m) => m.line(5.6, 6, 18, 9.4, 8.6), { round: 4 });
    p.fill(0xffce52, (m) => m.line(9.4, 2, 7, 11, 1.2).line(12.4, 3, 10, 12, 1.2), { clip: true });
    p.part(0xf6b39c, (m) => m.ellipse(18.6, 9.6, 3.2, 4.2), { round: 1.4 });
    p.fill(0xa92638, (m) => m.arc(18.6, 9.6, 1.6, 1, 0, 300), { clip: true });
  },
  brocade: (p) => {
    // Goldener Ballen mit eingewebtem Rautenmuster und purpurnem Futter.
    p.part(0x7a2f7c, (m) => m.poly([2.4, 9], [12, 6], [21.6, 13], [21.6, 21.6], [17.4, 20], [13.6, 22.8], [9, 20], [5.6, 21.6], [2.4, 18.6]), { round: 2.6 });
    p.part(C.gold, (m) => m.poly([2.4, 9], [12, 6], [21.6, 12.6], [21.6, 18], [17.4, 16.6], [13.6, 19.4], [9, 16.6], [5.6, 18.2], [2.4, 15.2]), { round: 2.6 });
    p.fill(0xa8641a, (m) => m.grid(5, 12, ['..#.....#.....#', '.#.#...#.#...#.', '#...#.#...#.#..', '.#.#...#.#...#.', '..#.....#.....#']), { clip: true });
    p.part(C.gold, (m) => m.line(5.6, 6, 18, 9.4, 8.6), { round: 4 });
    p.fill(0xa8641a, (m) => m.grid(5, 3, ['.#...#...#..', '#.#.#.#.#.#.', '.#...#...#..']), { clip: true });
    p.part(0xb04fb0, (m) => m.ellipse(18.6, 9.6, 3.2, 4.2), { round: 1.4 });
    p.fill(0x5f2362, (m) => m.arc(18.6, 9.6, 1.6, 1, 0, 300), { clip: true });
    glint(p, 6, 4, 1, 0xfff0b0);
  },
  flour: (p) => {
    p.part(0xd9bb87, (m) => m.poly([5, 9], [19, 9], [21.4, 17], [20, 22.4], [4, 22.4], [2.6, 17]), { round: 4 });
    p.part(C.white, (m) => m.ellipse(12, 8, 7.4, 4.6), { round: 3.6, bias: 0.1 });
    p.part(0xe9cf9f, (m) => m.poly([3.4, 8.4], [6, 10.6], [12, 11.8], [18, 10.6], [20.6, 8.4], [20.4, 12.2], [12, 14.4], [3.6, 12.2]), { round: 1.6 });
    p.fill(0xa06d2c, (m) => m.grid(9, 15, ['..#..', '#.#.#', '.###.', '#.#.#', '.###.', '..#..']), { clip: true });
  },
  bread: (p) => {
    p.part(0xd2822f, (m) => m.poly([2, 15], [4.4, 9.4], [10, 5.6], [17, 5], [21.6, 8], [22, 13], [18, 17], [11, 20], [5, 20.4], [2.4, 18]), { round: 5.4 });
    for (const x of [6.4, 11, 15.6]) p.part(0xfbd48c, (m) => m.line(x, 8.8 - (x - 6) * 0.16, x + 2.4, 14.4 - (x - 6) * 0.18, 2.4, 1.4), { round: 1.4, edge: false });
    p.fill(0x9c5420, (m) => m.line(9, 9, 11, 14.6, 0.9).line(13.6, 8, 15.4, 13.4, 0.9).line(18, 7.4, 19.6, 12, 0.9), { clip: true });
  },
  meat: (p) => {
    p.part(0xf5ead2, (m) => m.line(14, 14, 19.4, 19.4, 3).ellipse(21, 18.6, 2).ellipse(18.6, 21, 2), { round: 1.8 });
    p.part(0xc24a34, (m) => m.ellipse(9, 9, 7.4, 6.8).poly([9, 15.4], [15.6, 8], [17, 14.6], [15, 17]), { round: 5 });
    p.part(0xf59a7c, (m) => m.ellipse(7.4, 7.6, 3, 2.4), { round: 2, edge: false });
    p.dots(0xffe2cf, 6, 6, 7, 6);
    p.fill(0x7d2430, (m) => m.arc(9.4, 9.4, 5.2, 1, 10, 80), { clip: true });
  },
  leather: (p) => {
    // Gerolltes Leder mit Riemen.
    p.part(C.leather, (m) => m.poly([4, 12], [20, 12], [22, 20.6], [18, 22.4], [6, 22.4], [2, 20.6]), { round: 2 });
    p.fill(0xf2c184, (m) => { for (let x = 4; x < 21; x += 3) m.rect(x, 20, 2, 1); }, { clip: true });
    p.part(C.leather, (m) => m.line(5.6, 8.6, 18.4, 8.6, 9), { round: 4 });
    p.part(0xe5a566, (m) => m.ellipse(19, 8.6, 3, 4.4), { round: 1.4 });
    p.fill(0x7d4424, (m) => m.arc(19, 8.6, 1.7, 1, 0, 300), { clip: true });
    p.part(0x5f3524, (m) => m.rect(8, 4, 2, 10).rect(13, 4, 2, 10), { round: 1 });
    p.dots(C.gold, 8, 10, 9, 10, 13, 10, 14, 10);
  },
  glass: (p) => {
    // Bleiglasscheibe im Holzrahmen.
    p.part(C.wood, (m) => m.rect(4, 2, 16, 20).cut((k) => k.rect(7, 5, 10, 14)), { round: 1.6 });
    p.fill((x, y) => (x + y < 16 ? 0xc8f4ff : x + y < 24 ? 0x9be0f6 : 0x67bfe4), (m) => m.rect(7, 5, 10, 14));
    p.fill(0xffffff, (m) => m.line(8, 13, 14, 7, 1.5).line(12, 17, 16, 13, 1.1), { alpha: 0.9 });
    p.fill(0x8a5a30, (m) => m.rect(12, 5, 1, 14).rect(7, 11, 10, 1));
  },
  ale: (p) => {
    p.part(C.woodDark, (m) => m.arc(17, 14, 4.2, 2.4, -90, 90), { round: 1.6 });
    p.part(0xc27a34, (m) => m.poly([4, 7], [17, 7], [16.4, 22], [4.6, 22]), { round: 2.4 });
    p.fill(0x84491f, (m) => m.rect(8, 8, 1, 14).rect(12, 8, 1, 14), { clip: true });
    p.part(C.iron, (m) => m.rect(4, 11, 13, 2).rect(4, 18, 13, 2), { round: 1, edge: false });
    p.part(0xfff4d6, (m) => m.ellipse(6, 5.6, 3.2).ellipse(10.6, 4.4, 3.6).ellipse(15, 5.8, 3).rect(3, 5, 14, 3).ellipse(5.4, 9, 1.7, 3), { round: 2.6 });
  },
  weapons: (p) => {
    // Schwert und Speer gekreuzt vor einem Bogen.
    p.part(C.wood, (m) => m.line(4.6, 5, 20, 21, 2.2), { round: 1.4 });
    p.part(C.steel, (m) => m.poly([1.4, 1.6], [7.6, 4], [8.2, 8.2], [4, 7.6]), { round: 2 });
    p.part(C.red, (m) => m.line(6.6, 9.4, 9.4, 6.8, 2), { round: 1.2 });
    sword(p);
  },
  books: (p) => {
    const book = (x: number, y: number, w: number, tone: number) => {
      p.part(tone, (m) => m.rect(x, y, w, 6), { round: 2 });
      p.part(C.cream, (m) => m.rect(x + 3, y + 1, w - 3, 4), { round: 0 });
      p.fill(0xc4a678, (m) => m.rect(x + 4, y + 2, w - 4, 1).rect(x + 4, y + 4, w - 4, 1));
      p.fill(ramp(tone)[4], (m) => m.rect(x + 3, y, w - 3, 1));
      p.fill(ramp(tone)[2], (m) => m.rect(x + 3, y + 5, w - 3, 1));
    };
    book(3, 17, 18, 0x2f8a5a);
    book(5, 10, 17, C.navy);
    book(2, 3, 17, C.crimson);
    p.fill(C.gold, (m) => m.rect(3, 4, 1, 4).rect(6, 12, 1, 3).rect(4, 19, 1, 3), { clip: true });
    p.part(C.gold, (m) => m.poly([14, 8], [17, 8], [17, 13.4], [15.5, 12], [14, 13.4]), { round: 1 });
  },
  medicine: (p) => {
    p.part(0xd6eef4, (m) => m.rect(9, 3, 6, 8).ellipse(12, 15.2, 7.6, 7), { round: 3 });
    p.part(0xe0325a, (m) => m.ellipse(12, 15.2, 6.4, 5.9).cut((k) => k.rect(0, 0, 24, 12)), { round: 3, edge: false });
    p.part(C.wood, (m) => m.rect(9, 1, 6, 4), { round: 1.6 });
    p.part(0xeef8fb, (m) => m.rect(8, 6, 8, 2), { round: 1 });
    p.fill(0xffffff, (m) => m.rect(11, 13, 2, 6).rect(9, 15, 6, 2), { clip: true });
    p.fill(0xffd0dc, (m) => m.rect(6, 13, 1, 3), { clip: true });
  },
  marble: (p) => {
    p.isoBox(12, 22, 9.6, 9.6, 9, 0xe9eaf0);
    const vein = 0x9aa3bd;
    p.fill(vein, (m) => m.path(1, [3.4, 11.6], [6, 15], [8, 14.6], [11, 20]).path(1, [6, 15], [5, 18.6]), { clip: true });
    p.fill(0x7f88a6, (m) => m.path(1, [13, 14.6], [16, 16], [18, 13], [21, 13.6]), { clip: true });
    p.fill(0xbcc4d8, (m) => m.path(1, [7, 7.6], [11, 8.6], [14, 5.6], [17, 7]), { clip: true });
  },
  gems: (p) => {
    const gem = (x: number, y: number, s: number, tone: number) => {
      const r = ramp(tone);
      p.part(r, (m) => m.poly([x - 6 * s, y - 2 * s], [x - 3.4 * s, y - 5 * s], [x + 3.4 * s, y - 5 * s], [x + 6 * s, y - 2 * s], [x, y + 6 * s]), { round: 0 });
      p.fill(r[5], (m) => m.poly([x - 6 * s, y - 2 * s], [x - 3.4 * s, y - 5 * s], [x - 2 * s, y - 2 * s]));
      p.fill(r[4], (m) => m.poly([x - 3.4 * s, y - 5 * s], [x + 3.4 * s, y - 5 * s], [x + 2 * s, y - 2 * s], [x - 2 * s, y - 2 * s]));
      p.fill(r[2], (m) => m.poly([x + 2 * s, y - 2 * s], [x + 6 * s, y - 2 * s], [x, y + 6 * s]));
      p.fill(r[1], (m) => m.poly([x + 3.4 * s, y - 5 * s], [x + 6 * s, y - 2 * s], [x + 2 * s, y - 2 * s]));
      p.fill(r[3], (m) => m.poly([x - 2 * s, y - 2 * s], [x + 2 * s, y - 2 * s], [x, y + 6 * s]));
      p.dots(0xffffff, x - 3 * s, y - 4 * s);
    };
    gem(15.6, 8.6, 1.1, 0x3a7bf0);
    gem(8, 15.4, 1.12, 0xe62f4b);
    gem(18.6, 18.4, 0.7, 0x35c46a);
    glint(p, 5, 5, 1);
  },
  rare_herbs: (p) => {
    const leaf = (x0: number, y0: number, x1: number, y1: number, w: number, tone: number) => {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * w, ny = ((x1 - x0) / l) * w;
      p.part(tone, (m) => m.poly([x0, y0], [mx + nx * 0.8, my + ny * 0.8], [x1, y1], [mx - nx * 0.8, my - ny * 0.8]).ellipse(mx, my, w * 0.75), { round: 2 });
      p.fill(0xe0fff4, (m) => m.line(x0, y0, x1 - (x1 - x0) * 0.2, y1 - (y1 - y0) * 0.2, 0.8), { clip: true });
    };
    p.part(0x3f8f6a, (m) => m.line(12, 22.6, 12, 8, 1.8), { round: 1 });
    leaf(12, 19, 2, 14.6, 3, 0x3fb59a);
    leaf(12, 19, 22, 14.6, 3, 0x35a58c);
    leaf(12, 14, 4.4, 6.6, 2.6, 0x6fd6c4);
    leaf(12, 14, 19.6, 6.6, 2.6, 0x5cc4b4);
    p.part(0xb9a2ff, (m) => m.ellipse(12, 3.6, 2.2).ellipse(8.8, 6.6, 2.2).ellipse(15.2, 6.6, 2.2).ellipse(10.2, 9.8, 2.1).ellipse(13.8, 9.8, 2.1), { round: 2 });
    p.part(0xfff0a0, (m) => m.ellipse(12, 7, 1.8), { round: 1.6, edge: false });
  },
  jewelry: (p) => {
    // Kette mit Rubinanhänger.
    p.part(C.gold, (m) => m.path(2.2, [3, 2.4], [3.6, 8], [7, 12.4], [12, 14], [17, 12.4], [20.4, 8], [21, 2.4]), { round: 1.3 });
    p.dots(0x9c5d18, 3, 5, 5, 10, 9, 13, 14, 13, 18, 10, 20, 5);
    p.part(0x5ad0f0, (m) => m.ellipse(6, 12, 1.7), { round: 1.5 });
    p.part(0x5ad0f0, (m) => m.ellipse(18, 12, 1.7), { round: 1.5 });
    p.part(C.gold, (m) => m.ellipse(12, 17, 5.2), { round: 1.6 });
    p.part(0xe62f5b, (m) => m.poly([9, 15.4], [10.6, 14], [13.4, 14], [15, 15.4], [15, 18.4], [13.4, 20], [10.6, 20], [9, 18.4]), { round: 2 });
    p.dots(0xffffff, 10, 15, 11, 15);
    glint(p, 18, 19, 1);
  },
  crystals: (p) => {
    const shard = (bx: number, by: number, tx: number, ty: number, w: number, tone: number) => {
      const r = ramp(tone), l = Math.hypot(tx - bx, ty - by), ux = (tx - bx) / l, uy = (ty - by) / l, nx = -uy * w, ny = ux * w;
      const s: [number, number] = [tx - ux * w * 1.5, ty - uy * w * 1.5];
      p.part(r, (m) => m.poly([bx - nx, by - ny], [s[0] - nx, s[1] - ny], [tx, ty], [s[0] + nx, s[1] + ny], [bx + nx, by + ny]), { round: 0 });
      p.fill(r[4], (m) => m.poly([bx - nx, by - ny], [s[0] - nx, s[1] - ny], [tx, ty], [bx - nx * 0.1, by - ny * 0.1]).poly([bx + nx, by + ny], [s[0] + nx, s[1] + ny], [tx, ty]), { clip: true });
      const left = nx > 0 ? -1 : 1;
      p.fill(r[5], (m) => m.poly([bx + nx * left, by + ny * left], [s[0] + nx * left, s[1] + ny * left], [tx, ty], [bx + nx * left * 0.35, by + ny * left * 0.35]), { clip: true });
      p.fill(r[1], (m) => m.poly([bx - nx * left, by - ny * left], [s[0] - nx * left, s[1] - ny * left], [tx, ty], [bx - nx * left * 0.3, by - ny * left * 0.3]), { clip: true });
    };
    shard(15, 21, 20.6, 7.6, 2.6, 0x3fb4e0);
    shard(8, 21, 3, 9.6, 2.4, 0x3fb4e0);
    shard(12, 22, 11.6, 1.4, 3.8, 0x4fd6ea);
    shard(17.6, 22, 21.6, 15.6, 1.8, 0x7aa8ff);
    shard(6, 22, 2.6, 17, 1.7, 0x7aa8ff);
    glint(p, 18, 4, 1);
  },
  essence: (p) => {
    // Wirbelnde Lichtkugel.
    p.part(0x9a4df2, (m) => m.ellipse(12, 12.6, 8.4), { round: 7 });
    p.fill(0xe08bff, (m) => m.arc(12, 12.6, 5.6, 2, 120, 300), { clip: true });
    p.fill(0x5ce6ff, (m) => m.arc(12, 12.6, 5.4, 1.6, -50, 100), { clip: true });
    p.fill(0xffe8ff, (m) => m.ellipse(12, 12.6, 2.8), { clip: true });
    p.dots(0xffffff, 7, 8, 8, 7, 7, 9);
    glint(p, 12, 12, 3);
    glint(p, 20, 3, 1, 0xf0b8ff);
    glint(p, 3, 20, 1, 0x9af0ff);
    p.dots(0xf0b8ff, 3, 4, 21, 20, 22, 9);
  },
  artifacts: (p) => {
    // Goldene Maske mit Türkiseinlagen.
    p.part(C.gold, (m) => m.poly([4, 3], [8, 5], [12, 1.6], [16, 5], [20, 3], [20.6, 12], [17, 19], [12, 22.6], [7, 19], [3.4, 12]), { round: 3.4 });
    p.part(0x1fb5a5, (m) => m.poly([10, 5.4], [12, 3.6], [14, 5.4], [13.4, 9.4], [10.6, 9.4]), { round: 1.4 });
    p.fill(0x2a1530, (m) => m.poly([5.6, 10], [10.4, 11.4], [9.6, 13.4], [6.4, 12.8]).poly([18.4, 10], [13.6, 11.4], [14.4, 13.4], [17.6, 12.8]).rect(9, 17, 6, 2));
    p.dots(0x5ff5e0, 8, 11, 15, 11);
    p.part(0xd89a22, (m) => m.poly([12, 10], [13.4, 15.6], [10.6, 15.6]), { round: 1, edge: false });
    p.fill(0x1fb5a5, (m) => m.rect(6, 15, 2, 1).rect(16, 15, 2, 1).rect(7, 17, 1, 1).rect(16, 17, 1, 1));
    p.fill(0x9c5d18, (m) => m.path(1, [17, 5.6], [18, 8], [16.6, 9.4]), { clip: true });
  },
  regalia: (p) => {
    // Krone auf purpurnem Kissen, dahinter das Zepter.
    p.part(C.gold, (m) => m.line(4, 21, 20, 3.6, 2.2), { round: 1 });
    p.part(0x5ad0f0, (m) => m.ellipse(20.4, 3.2, 2.4), { round: 1.8 });
    p.part(0x7a2f9a, (m) => m.poly([2.6, 17], [12, 15], [21.4, 17], [22, 22], [12, 23], [2, 22]), { round: 3 });
    p.fill(0xffce52, (m) => m.rect(1, 21, 2, 2).rect(21, 21, 2, 2));
    p.part(C.gold, (m) => m.poly([4.6, 17], [3, 7], [7.6, 11], [12, 4], [16.4, 11], [21, 7], [19.4, 17]), { round: 2 });
    p.part(0xe62f5b, (m) => m.ellipse(12, 13.6, 2), { round: 1.6 });
    p.fill(0x58c8ff, (m) => m.rect(7, 14, 2, 2).rect(15, 14, 2, 2), { clip: true });
    p.fill(0xfff0b4, (m) => m.rect(3, 6, 1, 1).rect(12, 4, 1, 1).rect(20, 6, 1, 1));
    p.fill(0x9c5d18, (m) => m.rect(5, 17, 14, 1), { clip: true });
    glint(p, 12, 7, 1);
  },
};
