import type { GatherId, HappinessFactorId, TalentBranch, TechBranch } from '../../game/types';
import { type Mask, type Pix, type Point } from '../pixel';
import { C, axe, coin, crownShape, disc, hammer, heart, house, openBook, parchment, pickaxe, shield, star, sword } from './objects';

type Painter = (p: Pix) => void;

// ───────────────────────────── Bausteine ─────────────────────────────

/** Massives Zeichen (Pfeil, Haken …) in einheitlicher Stärke. */
const glyph = (tone: number, draw: (m: Mask) => void): Painter => (p) => { p.part(tone, draw, { round: 1.8 }); };
const ARROW_UP: Point[] = [[12, 2.4], [21.6, 12.4], [16, 12.4], [16, 21.4], [8, 21.4], [8, 12.4], [2.4, 12.4]];
const turned = (pts: readonly Point[], quarter: 0 | 1 | 2 | 3): Point[] => pts.map(([x, y]) => (quarter === 0 ? [x, y] : quarter === 1 ? [24 - y, x] : quarter === 2 ? [x, 24 - y] : [y, x]));

function face(tone: number, mouth: Painter): Painter {
  return (p) => {
    p.part(tone, (m) => m.ellipse(12, 12, 10.2), { round: 6 });
    p.fill(0x3a2030, (m) => m.rect(7, 8, 2, 4).rect(15, 8, 2, 4));
    p.dots(0xffffff, 7, 8, 15, 8);
    mouth(p);
  };
}
function person(p: Pix, cx: number, top: number, cloth: number, hair: number, s = 1): void {
  p.part(cloth, (m) => m.ellipse(cx, top + 13.4 * s, 5.4 * s, 5.6 * s).cut((k) => k.rect(0, top + 15 * s, 24, 9)).rect(cx - 5.4 * s, top + 12.6 * s, 10.8 * s, 3 * s), { round: 3 });
  p.part(C.skin, (m) => m.ellipse(cx, top + 4.4 * s, 3.7 * s, 4 * s), { round: 3 });
  p.part(hair, (m) => m.ellipse(cx, top + 3.2 * s, 4.2 * s, 3.8 * s).cut((k) => k.rect(cx - 2.8 * s, top + 3.4 * s, 9, 9)), { round: 2, edge: false });
}
function note(p: Pix, tone: number): void {
  p.part(tone, (m) => m.rect(8, 4, 2, 14).rect(18, 2, 2, 13).poly([8, 4], [20, 1], [20, 6], [8, 9]).ellipse(6.6, 18.4, 3.6, 2.9).ellipse(16.6, 15.6, 3.6, 2.9), { round: 1.8 });
}
function speaker(p: Pix): void {
  p.part(C.silver, (m) => m.poly([2, 8.6], [6, 8.6], [12, 3], [12, 21], [6, 15.4], [2, 15.4]), { round: 2.2 });
}
function gear(p: Pix, cx: number, cy: number, r: number, tone: number, hub: number): void {
  p.part(tone, (m) => {
    m.ellipse(cx, cy, r * 0.76);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      m.line(cx, cy, cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9, r * 0.4);
    }
    m.cut((k) => k.ellipse(cx, cy, r * 0.3));
  }, { round: 2 });
  p.part(hub, (m) => m.arc(cx, cy, r * 0.42, r * 0.2), { round: 1, edge: false });
}
/** Umrundender Pfeil. */
function loop(p: Pix, tone: number, half: 0 | 1): void {
  const [a, b] = half === 0 ? [195, 330] : [15, 150];
  p.part(tone, (m) => {
    m.arc(12, 12, 7.4, 3, a, b);
    if (half === 0) m.poly([15.4, 9.4], [22.6, 10.6], [21.6, 3.6]);
    else m.poly([8.6, 14.6], [1.4, 13.4], [2.4, 20.4]);
  }, { round: 1.8 });
}
/** Holztruhe mit Goldbeschlag. */
function chest(p: Pix): void {
  p.part(C.wood, (m) => m.rect(3, 11, 18, 10), { round: 2 });
  p.part(C.wood, (m) => m.ellipse(12, 10.6, 9.2, 6.6).cut((k) => k.rect(0, 11, 24, 9)), { round: 3, bias: 0.05 });
  p.part(C.gold, (m) => m.rect(3, 10, 18, 2).rect(5, 5, 2, 16).rect(17, 5, 2, 16), { round: 1, edge: false, clip: true });
  p.part(C.gold, (m) => m.rect(10, 9, 4, 5), { round: 1.4 });
  p.fill(0x3a2030, (m) => m.rect(11, 11, 2, 2));
}
function tower(p: Pix, cx: number, top: number, w: number, bottom: number, wall: number, flag?: number): void {
  if (flag !== undefined) {
    p.part(C.woodDark, (m) => m.rect(cx - 0.5, top - 7, 1, 8), { round: 0 });
    p.part(flag, (m) => m.poly([cx + 0.5, top - 7], [cx + 6, top - 5], [cx + 0.5, top - 2.6]), { round: 1 });
  }
  p.part(wall, (m) => {
    m.rect(cx - w / 2, top + 3, w, bottom - top - 3).rect(cx - w / 2 - 1, top, w + 2, 4);
    m.cut((k) => { for (let x = cx - w / 2 + 1; x < cx + w / 2; x += 3) k.rect(x, top, 1, 2); });
  }, { round: 2 });
}
function castle(p: Pix, wall = 0xb9b6c4, flag: number = C.red): void {
  p.part(wall, (m) => m.rect(5, 12, 14, 10), { round: 2 });
  tower(p, 12, 7, 7, 22, wall, flag);
  tower(p, 4, 11, 5, 22, wall);
  tower(p, 20, 11, 5, 22, wall);
  p.part(0x4a2a30, (m) => m.ellipse(12, 18, 2.4, 2.6).rect(10, 18, 5, 4), { round: 0 });
  p.fill(0xffd76a, (m) => m.rect(11, 12, 2, 2).rect(4, 16, 1, 2).rect(19, 16, 1, 2));
}
function foldedMap(p: Pix): void {
  const top = 4, bottom = 19;
  p.part(0x9ccf6a, (m) => m.poly([1.6, top + 2], [8, top], [8, bottom], [1.6, bottom + 2]), { round: 1 });
  p.part(0x86bd5c, (m) => m.poly([8, top], [16, top + 2], [16, bottom + 2], [8, bottom]), { round: 1, edge: false });
  p.part(0x9ccf6a, (m) => m.poly([16, top + 2], [22.4, top], [22.4, bottom], [16, bottom + 2]), { round: 1, edge: false });
  p.fill(0x4fa3e0, (m) => m.path(2.2, [2, 9], [6, 10], [9, 14], [14, 15], [17, 21]), { clip: true });
  p.fill(0x5b7d3c, (m) => m.rect(7, top, 1, 16).rect(15, top + 1, 1, 17), { clip: true, alpha: 0.6 });
  p.fill(0xf3e3b8, (m) => m.poly([18, 14], [21, 11], [22, 17], [19, 19]), { clip: true });
}
function scales(p: Pix): void {
  p.part(C.gold, (m) => m.rect(11, 4, 2, 16).ellipse(12, 3.4, 1.8).rect(3, 6, 18, 2).poly([7, 22], [9, 19], [15, 19], [17, 22]), { round: 1.2 });
  p.fill(0xc07f1c, (m) => m.line(4, 8, 2, 14, 0.9).line(4.6, 8, 7.4, 14, 0.9).line(19.6, 8, 16.6, 14, 0.9).line(20, 8, 22, 14, 0.9));
  p.part(C.gold, (m) => m.ellipse(4.6, 14, 3.8, 3.4).ellipse(19.4, 14, 3.8, 3.4).cut((k) => k.rect(0, 9, 24, 5)), { round: 1.6 });
}
function compass(p: Pix): void {
  p.part(C.gold, (m) => m.ellipse(12, 12, 10.4), { round: 2 });
  p.part(0xf7edd2, (m) => m.ellipse(12, 12, 7.8), { round: 1.4 });
  for (const [x, y] of [[11, 5], [11, 18], [5, 11], [18, 11]] as const) p.fill(0x8a5f3c, (m) => m.rect(x, y, 2, 1));
  p.part(C.red, (m) => m.poly([16.8, 6.4], [13.6, 13], [10.4, 10.4]), { round: 0 });
  p.part(0x3f5f9c, (m) => m.poly([7.2, 17.6], [13.6, 13], [10.4, 10.4]), { round: 0, edge: false });
  p.dots(0xffffff, 12, 12, 11, 11);
}
function bag(p: Pix): void {
  p.part(C.leather, (m) => m.poly([9, 8], [15, 8], [20.4, 14], [21, 19], [17.6, 22.4], [6.4, 22.4], [3, 19], [3.6, 14]), { round: 5 });
  p.part(C.leather, (m) => m.poly([6.6, 2.4], [10, 3.6], [12, 2], [14, 3.6], [17.4, 2.4], [15, 8], [9, 8]), { round: 1.8 });
  p.part(C.gold, (m) => m.rect(8, 7, 8, 2), { round: 1 });
  p.part(C.gold, (m) => m.ellipse(12, 15.4, 3.6), { round: 1.6 });
  p.fill(0xa8641a, (m) => m.grid(11, 13, ['.#', '##', '.#', '.#', '##']));
}

// ───────────────────────────── Themen ─────────────────────────────

export const GATHER_ICONS: Record<GatherId, Painter> = {
  wood: (p) => axe(p),
  stone: (p) => pickaxe(p),
  food: (p) => {
    // Beerenkorb mit Henkel
    p.part(0xc08443, (m) => m.arc(12, 12, 9, 2.2, 180, 360), { round: 1.3 });
    p.part(C.leaf, (m) => m.ellipse(5.6, 10.6, 3, 2).ellipse(18.6, 10.6, 3, 2), { round: 1.6 });
    for (const [x, y, c] of [[8, 10, 0xd8325a], [16, 10, 0xd8325a], [12, 9, 0x5a6be0], [10, 12, 0x5a6be0], [14.4, 12, 0xd8325a]] as const) {
      p.part(c, (m) => m.ellipse(x, y, 2.7), { round: 2.4 });
    }
    p.part(0xc08443, (m) => m.poly([2, 12.6], [22, 12.6], [19, 22], [5, 22]), { round: 2.6 });
    p.fill((x, y) => ((x + (y >> 1) * 2) % 4 < 2 ? 0x8f5a2b : 0xd9a05b), (m) => m.poly([4, 15.6], [20, 15.6], [18.4, 21], [5.6, 21]).cut((k) => k.rect(0, 17, 24, 1).rect(0, 19, 24, 1)), { clip: true });
  },
  gold: bag,
  clay: (p) => {
    // Spaten
    p.part(C.wood, (m) => m.line(17.4, 5, 10.4, 13, 2.6), { round: 1.6 });
    p.part(C.wood, (m) => m.line(15, 1.8, 21.4, 7.4, 2.6), { round: 1.6 });
    p.part(C.steel, (m) => m.poly([6.6, 9.6], [14, 16], [11, 20.4], [2.4, 22.2], [3.4, 13]), { round: 2.6 });
    p.part(0xc2703f, (m) => m.poly([2.2, 22.4], [2.6, 18], [6, 17], [8.6, 21.4]), { round: 1.6 });
  },
  fiber: (p) => {
    // Sichel
    p.part(C.steel, (m) => m.where((x, y) => (x - 12) ** 2 + (y - 10.6) ** 2 <= 92 && (x - 10.4) ** 2 + (y - 12.6) ** 2 > 60).cut((k) => k.rect(0, 0, 3, 24).poly([0, 12], [12, 24], [0, 24])), { round: 2 });
    p.part(C.wood, (m) => m.line(12.6, 19.4, 5.6, 22, 3.2), { round: 1.8 });
    p.part(C.gold, (m) => m.line(14.6, 18.4, 13.4, 19, 3), { round: 1.2 });
  },
};

export const TECH_ICONS: Record<TechBranch, Painter> = {
  agriculture: (p) => {
    // Keimling aus der Ackerfurche
    p.part(0x8a5a34, (m) => m.poly([1.4, 20], [5, 16], [12, 14.6], [19, 16], [22.6, 20], [20, 22.4], [4, 22.4]), { round: 3 });
    p.fill(0x5b3824, (m) => m.line(6, 18, 9, 21, 1).line(12, 17, 14, 21, 1).line(17, 18, 19, 20.4, 1), { clip: true });
    p.part(C.leaf, (m) => m.line(12, 17, 12, 8, 2), { round: 1.2 });
    p.part(C.leaf, (m) => m.poly([12, 10.4], [9.6, 4.6], [3, 2.4], [4, 7.6], [7.6, 10.6]), { round: 2.6 });
    p.part(0x8fd44f, (m) => m.poly([12, 9], [14, 3.4], [21, 1.6], [20, 7], [16, 10]), { round: 2.6 });
  },
  mining: (p) => {
    p.part(C.stone, (m) => m.poly([1.6, 22.4], [3, 15], [9, 13], [14, 17], [15, 22.4]), { round: 3 });
    p.part(0x4fd6ea, (m) => m.poly([7, 15.6], [9.6, 18], [7, 20.6], [4.8, 18]), { round: 1 });
    pickaxe(p);
  },
  crafting: (p) => {
    // Amboss mit Hammer
    p.part(0x5d6b84, (m) => m.poly([1, 11.4], [22, 11.4], [22, 15], [16, 17], [15, 19], [18, 22.4], [5, 22.4], [8, 19], [7.6, 17], [4, 15]), { round: 2.4 });
    p.part(C.wood, (m) => m.line(20.6, 1.8, 13, 7, 2.4), { round: 1.4 });
    p.part(C.steel, (m) => m.poly([7.4, 4], [12.4, 2], [15.4, 8], [10.4, 10.4]), { round: 2 });
    p.dots(0xffd45a, 5, 9, 3, 7, 7, 10, 17, 10).dots(C.fire, 4, 5, 18, 8);
  },
  economy: scales,
  administration: (p) => {
    parchment(p);
    p.part(C.red, (m) => m.poly([13, 17], [15, 17], [14, 23.4], [12, 22]).poly([18, 17], [16, 17], [17, 23.4], [19, 22]), { round: 1 });
    p.part(C.red, (m) => m.ellipse(15.6, 15.8, 3.6), { round: 2.4 });
    p.dots(0xffb09a, 14, 14, 15, 16, 16, 16);
  },
  military: (p) => {
    sword(p);
    const back = p.rgba.slice();
    // Gespiegeltes zweites Schwert
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const o = (y * 24 + 23 - x) * 4;
      if (back[o + 3]! > 0 && (p.alpha(x, y) === 0 || x > y)) p.set(x, y, (back[o]! << 16) | (back[o + 1]! << 8) | back[o + 2]!);
    }
    shield(p, C.navy, C.steel, 12, 7, 0.62);
    p.part(C.gold, (m) => m.poly(...star(12, 12.6, 3)), { round: 1, edge: false });
  },
  science: (p) => {
    // Himmelsglobus
    p.part(C.wood, (m) => m.rect(11, 18, 2, 4).rect(7, 21, 10, 2), { round: 1.2 });
    p.part(0x2f5fb8, (m) => m.ellipse(12, 10.6, 7.4), { round: 6 });
    p.fill(0xffe9a0, (m) => m.rect(8, 8, 1, 1).rect(10, 11, 1, 1).rect(13, 7, 1, 1).rect(15, 12, 1, 1).rect(9, 14, 1, 1), { clip: true });
    p.fill(0x9cc4ff, (m) => m.line(8.5, 8.5, 10.5, 11.5, 0.7).line(10.5, 11.5, 13.5, 7.5, 0.7).line(13.5, 7.5, 15.5, 12.5, 0.7), { clip: true, alpha: 0.6 });
    p.part(C.gold, (m) => m.where((x, y) => {
      const u = (x - 12) * 0.86 + (y - 10.6) * 0.5, v = -(x - 12) * 0.5 + (y - 10.6) * 0.86, r = Math.hypot(u / 10.6, v / 3.6);
      return r <= 1 && r > 0.72 && (v > 0 || Math.hypot(x - 12, y - 10.6) > 7.6);
    }), { round: 1 });
  },
};

export const TALENT_ICONS: Record<TalentBranch, Painter> = {
  diligence: (p) => {
    // Hammer im Feuerkranz
    p.part(C.fire, (m) => m.poly([12, 0.8], [15, 5], [19.4, 4], [19, 9], [22.6, 13], [19.6, 19], [12, 22.8], [4.4, 19], [1.4, 13], [4.6, 9], [4.6, 4], [9, 5]), { round: 4 });
    p.part(0xffd45a, (m) => m.ellipse(12, 13.6, 6.4, 6.8), { round: 4, edge: false });
    p.part(C.wood, (m) => m.rect(11, 12, 3, 10), { round: 1.4 });
    p.part(C.steel, (m) => m.rect(6, 7, 12, 6), { round: 2 });
  },
  prosperity: (p) => {
    // Münzbaum
    p.part(C.woodDark, (m) => m.poly([10.4, 13], [13.6, 13], [14, 19], [17, 22.6], [7, 22.6], [10, 19]), { round: 1.6 });
    p.part(C.green, (m) => m.ellipse(7, 9.4, 5.4).ellipse(17, 9.4, 5.4).ellipse(12, 6.4, 5.8).ellipse(12, 12, 5.4, 4), { round: 4 });
    for (const [x, y] of [[7, 8], [12, 5], [17, 8.6], [12, 12]] as const) p.part(C.gold, (m) => m.ellipse(x, y, 2.2), { round: 1.6 });
  },
  wisdom: (p) => {
    // Eule
    p.part(0x7d5a9c, (m) => m.ellipse(12, 14, 7.6, 8.4).poly([4.6, 9], [4.6, 1.6], [10, 5.6]).poly([19.4, 9], [19.4, 1.6], [14, 5.6]).ellipse(12, 8.4, 7.6, 5), { round: 3.4 });
    p.part(0xd9c2ea, (m) => m.ellipse(12, 17, 4, 4.8), { round: 2.4, edge: false });
    p.fill(0x7d5a9c, (m) => m.rect(10, 15, 1, 1).rect(13, 15, 1, 1).rect(11, 17, 2, 1).rect(9, 18, 1, 1).rect(14, 18, 1, 1));
    p.part(0xfff4cf, (m) => m.ellipse(8.4, 9.4, 3.4).ellipse(15.6, 9.4, 3.4), { round: 1.6 });
    p.fill(0x2a1a30, (m) => m.rect(8, 8, 2, 3).rect(14, 8, 2, 3));
    p.dots(0xffffff, 8, 8, 14, 8);
    p.part(C.gold, (m) => m.poly([10.8, 10.6], [13.2, 10.6], [12, 14]), { round: 1 });
    p.part(C.gold, (m) => m.rect(8, 22, 3, 1).rect(13, 22, 3, 1), { round: 0 });
  },
};

export const HAPPY_ICONS: Record<HappinessFactorId, Painter> = {
  food: (p) => {
    // Dampfende Suppenschüssel
    p.fill(0xf6efe0, (m) => m.path(1.2, [8, 9], [7, 6.6], [9, 4.6], [8, 2]).path(1.2, [13, 9], [12, 6.6], [14, 4.6], [13, 2]).path(1.2, [17.6, 9], [16.6, 7], [18.4, 5]), { alpha: 0.76 });
    p.part(C.wood, (m) => m.ellipse(12, 12.6, 10, 9.4).cut((k) => k.rect(0, 0, 24, 12.6)), { round: 4 });
    p.part(0xe8863a, (m) => m.ellipse(12, 12.6, 10, 2.9), { round: 1.4 });
    p.dots(C.leaf, 7, 12, 8, 12, 14, 13, 17, 12).dots(0xfff0b0, 10, 13, 12, 11);
    p.part(C.woodDark, (m) => m.rect(8, 21, 8, 2), { round: 1 });
  },
  housing: (p) => house(p),
  taxes: (p) => {
    for (const y of [22, 19]) disc(p, 6.6, y, 5);
    for (const y of [22, 19, 16]) disc(p, 17.4, y, 5);
    coin(p, 10, 8.4, 6.8);
    p.fill(0x9a5512, (m) => m.rect(7, 5, 2, 2).rect(11, 10, 2, 2).line(12.6, 5.4, 7.4, 11.6, 1));
  },
  security: (p) => {
    tower(p, 12, 6, 9, 22.4, 0xb9b6c4, C.red);
    p.fill(0x3a2a40, (m) => m.rect(11, 12, 2, 4).rect(11, 19, 2, 4));
    p.fill(0x8d8a9c, (m) => m.rect(8, 12, 2, 1).rect(14, 15, 2, 1).rect(8, 18, 2, 1), { clip: true });
  },
  religion: (p) => {
    // Kerze mit Lichtkranz
    p.fill(0xffe08a, (m) => m.arc(12, 6.4, 6, 1, 0, 360), { alpha: 0.5 });
    p.part(C.gold, (m) => m.ellipse(12, 20.6, 7.4, 2.4).arc(19, 18, 2.4, 1.4), { round: 1.6 });
    p.part(0xf8efd8, (m) => m.rect(9, 10, 6, 10), { round: 2 });
    p.part(0xf8efd8, (m) => m.rect(8, 10, 2, 5).rect(14, 10, 2, 3), { round: 1, edge: false });
    p.part(C.fire, (m) => m.poly([12, 0.8], [15, 5.6], [14, 9], [10, 9], [9, 5.6]), { round: 2.4 });
    p.fill(0xfff2b0, (m) => m.poly([12, 4], [13.4, 7], [12, 8.6], [10.6, 7]));
  },
  entertainment: (p) => {
    // Laute
    p.part(C.wood, (m) => m.ellipse(8.4, 15.6, 6.6).ellipse(12, 11.6, 4.6), { round: 4 });
    p.part(C.woodDark, (m) => m.line(12, 11.6, 19, 4.6, 2.8), { round: 1.4 });
    p.part(C.red, (m) => m.poly([17, 4.4], [19.6, 1.4], [22.8, 4.4], [19.8, 7]), { round: 1.6 });
    p.fill(0x3a2030, (m) => m.ellipse(9.4, 14.4, 2));
    p.fill(0xffeec0, (m) => m.line(5.6, 18.4, 18.6, 5.4, 0.8));
    p.part(C.woodDark, (m) => m.line(4.6, 16.4, 7.6, 19.4, 1.6), { round: 0 });
  },
  health: (p) => {
    heart(p, C.red, 12, 12.4, 1.12);
    p.part(C.white, (m) => m.rect(10, 6, 4, 11).rect(6, 9, 12, 4), { round: 1.2 });
  },
  work: (p) => {
    gear(p, 12.5, 12, 11.4, 0xe0a33a, C.gold);
    hammer(p);
  },
};

export const NAV_ICONS: Record<'kingdom' | 'economy' | 'population' | 'research' | 'map', Painter> = {
  kingdom: (p) => castle(p),
  economy: (p) => {
    scales(p);
    coin(p, 4.6, 11.4, 2.6);
    coin(p, 19.4, 11.4, 2.6);
  },
  population: (p) => {
    person(p, 5.4, 6, C.green, 0x6b4226, 0.86);
    person(p, 18.6, 6, C.blue, 0xc98a3a, 0.86);
    person(p, 12, 3.4, C.crimson, 0x4a2c30, 1.24);
  },
  research: (p) => {
    openBook(p, C.navy, 8);
    p.part(0xffd45a, (m) => m.poly(...star(12, 5.4, 4.6)), { round: 1.6 });
  },
  map: (p) => {
    foldedMap(p);
    p.part(C.red, (m) => m.ellipse(13, 6, 4).poly([9.4, 7.4], [16.6, 7.4], [13, 14.6]), { round: 2.6 });
    p.fill(0xfff4e0, (m) => m.ellipse(13, 6, 1.5));
  },
};

// ───────────────────────────── Oberfläche ─────────────────────────────

export const UI_ICONS: Record<string, Painter> = {
  population: (p) => {
    person(p, 17, 3.4, C.green, 0xc98a3a, 1.05);
    person(p, 8.4, 4, C.blue, 0x6b4226, 1.22);
  },
  level: (p) => {
    shield(p, C.purple, C.gold);
    p.part(0xffe27a, (m) => m.poly([12, 5.4], [17.4, 11], [14, 11], [14, 16.6], [10, 16.6], [10, 11], [6.6, 11]), { round: 1.4 });
  },
  happiness: (p) => heart(p, 0xf0506a, 12, 12.4, 1.12),
  security: (p) => {
    shield(p, C.blue, C.steel);
    p.part(C.white, (m) => m.path(2.8, [7.8, 11], [11, 14.4], [16.4, 7.8]), { round: 1.3, edge: false });
  },
  storage: chest,
  builder: (p) => {
    // Bauhelm mit Kelle: geschulterter Hammer über Mauerstein
    p.isoBox(12, 22.6, 8, 8, 5, 0xcf5236);
    hammer(p);
  },
  time: (p) => {
    p.part(0xd9f1fa, (m) => m.poly([5, 4], [19, 4], [18, 8.4], [13.4, 12], [18, 15.6], [19, 20], [5, 20], [6, 15.6], [10.6, 12], [6, 8.4]), { round: 2.4 });
    p.fill(0xf3c65a, (m) => m.poly([7, 7], [17, 7], [12.4, 11.6], [11.6, 11.6]).rect(12, 11, 1, 5).poly([12.4, 14.6], [17.4, 19], [6.8, 19]), { clip: true });
    p.part(C.wood, (m) => m.rect(3, 2, 18, 3).rect(3, 19, 18, 3), { round: 1.4 });
  },
  up: glyph(0x5fc24a, (m) => m.poly(...ARROW_UP)),
  down: glyph(0xe2503c, (m) => m.poly(...turned(ARROW_UP, 2))),
  'arrow-right': glyph(C.straw, (m) => m.poly(...turned(ARROW_UP, 1))),
  'arrow-left': glyph(C.straw, (m) => m.poly(...turned(ARROW_UP, 3))),
  plus: glyph(0x5fc24a, (m) => m.rect(9, 3, 6, 18).rect(3, 9, 18, 6)),
  minus: glyph(0xe2503c, (m) => m.rect(3, 9, 18, 6)),
  close: glyph(0xe2503c, (m) => m.line(5.4, 5.4, 18.6, 18.6, 5).line(18.6, 5.4, 5.4, 18.6, 5)),
  check: glyph(0x5fc24a, (m) => m.path(5, [4.6, 12.6], [9.8, 18], [19.6, 6.4])),
  lock: (p) => {
    p.part(C.steel, (m) => m.arc(12, 8.6, 5, 2.8, 180, 360).rect(5.6, 8, 2.8, 5).rect(15.6, 8, 2.8, 5), { round: 1.4 });
    p.part(C.gold, (m) => m.rect(4, 11, 16, 11), { round: 2.4 });
    p.fill(0x3a2030, (m) => m.ellipse(12, 15.4, 1.9).rect(11, 16, 2, 4));
  },
  warning: (p) => {
    p.part(0xf7b52c, (m) => m.poly([12, 1.2], [23, 21.4], [1, 21.4]), { round: 2 });
    p.fill(0x3a1c22, (m) => m.rect(11, 8, 3, 7).rect(11, 17, 3, 2));
  },
  info: (p) => {
    p.part(C.blue, (m) => m.ellipse(12, 12, 10.2), { round: 3 });
    p.fill(0xffffff, (m) => m.rect(11, 5, 3, 3).rect(10, 10, 4, 2).rect(11, 10, 3, 8).rect(9, 17, 7, 2));
  },
  star: (p) => { p.part(0xffcb3a, (m) => m.poly(...star(12, 12.8, 11.4, 0.46)), { round: 3 }); },
  crown: (p) => crownShape(p),
  gear: (p) => gear(p, 12, 12, 11, 0x9aa9c0, C.gold),
  quest: (p) => {
    parchment(p, false);
    p.part(C.red, (m) => m.rect(10, 7, 4, 6).rect(10, 14, 4, 3), { round: 1.2 });
  },
  event: (p) => {
    // Alarmglocke
    p.part(C.gold, (m) => m.ellipse(12, 3.6, 2.2), { round: 1.4 });
    p.part(C.woodDark, (m) => m.ellipse(12, 20.4, 2.6), { round: 2 });
    p.part(C.gold, (m) => m.ellipse(12, 10, 6.6, 6.4).poly([5.4, 10], [18.6, 10], [21.6, 19], [2.4, 19]), { round: 4 });
    p.part(C.gold, (m) => m.rect(2, 17, 20, 3), { round: 1.4 });
  },
  gift: (p) => {
    p.part(C.red, (m) => m.rect(4, 11, 16, 11), { round: 2 });
    p.part(C.red, (m) => m.rect(2, 7, 20, 5), { round: 1.6 });
    p.part(C.gold, (m) => m.rect(10, 7, 4, 15), { round: 1.2, edge: false });
    p.part(C.gold, (m) => m.arc(8, 4.6, 2.6, 2.2).arc(16, 4.6, 2.6, 2.2), { round: 1.2 });
    p.part(C.gold, (m) => m.rect(10, 4, 4, 4), { round: 1.4 });
  },
  trade: (p) => {
    p.part(C.gold, (m) => m.poly([2, 6], [14, 6], [14, 2], [22.6, 8], [14, 14], [14, 10], [2, 10]), { round: 1.6 });
    p.part(0x4fb0e8, (m) => m.poly([22, 14], [10, 14], [10, 10.4], [1.4, 16.4], [10, 22.4], [10, 18], [22, 18]), { round: 1.6 });
  },
  route: (p) => {
    // Planwagen
    p.part(C.cream, (m) => m.ellipse(11, 9.4, 8.6, 7.4).cut((k) => k.rect(0, 11, 24, 9)), { round: 4 });
    p.fill(0xcfae7c, (m) => m.arc(11, 10, 5, 1, 180, 360).rect(11, 2, 1, 9), { clip: true });
    p.part(C.wood, (m) => m.poly([2, 11], [20, 11], [19, 17], [3, 17]).rect(18, 14, 5.4, 2), { round: 1.6 });
    for (const x of [6.4, 15.6]) {
      p.part(C.woodDark, (m) => m.ellipse(x, 18, 4.2), { round: 1.4 });
      p.part(C.woodLight, (m) => m.arc(x, 18, 2.2, 1), { round: 0, edge: false });
      p.dots(C.gold, x, 18);
    }
  },
  move: (p) => {
    p.part(0x5fb7ea, (m) => m.rect(10, 4, 4, 16).rect(4, 10, 16, 4)
      .poly([12, 0.8], [17, 6.4], [7, 6.4]).poly([12, 23.2], [17, 17.6], [7, 17.6]).poly([0.8, 12], [6.4, 7], [6.4, 17]).poly([23.2, 12], [17.6, 7], [17.6, 17]), { round: 1.6 });
  },
  rotate: (p) => { loop(p, 0x5fb7ea, 0); loop(p, 0x5fb7ea, 1); },
  demolish: (p) => {
    // Geborstene Mauer mit Spitzhacke
    p.part(0xcf5236, (m) => m.poly([1.6, 22.4], [1.6, 12], [5, 14], [7, 10.6], [10, 15], [13, 14], [14.6, 18], [18, 19], [18.6, 22.4]), { round: 1.6 });
    p.fill(0xf0c0a0, (m) => m.rect(2, 18, 15, 1).rect(6, 15, 1, 3).rect(9, 19, 1, 3).rect(4, 19, 1, 3).rect(14, 19, 1, 3), { clip: true });
    pickaxe(p);
  },
  upgrade: (p) => {
    p.part(0x5fc24a, (m) => m.poly([12, 1.4], [21.6, 10], [21.6, 14], [12, 6.6], [2.4, 14], [2.4, 10]).poly([12, 9.6], [21.6, 18.2], [21.6, 22.2], [12, 14.8], [2.4, 22.2], [2.4, 18.2]), { round: 1.6 });
  },
  pause: glyph(C.straw, (m) => m.rect(4, 3, 6, 18).rect(14, 3, 6, 18)),
  play: glyph(0x5fc24a, (m) => m.poly([5, 2], [21.6, 12], [5, 22])),
  priority: (p) => {
    // Wimpel
    p.part(C.wood, (m) => m.rect(4, 2, 2, 21), { round: 1 });
    p.part(C.gold, (m) => m.ellipse(5, 2.6, 1.8), { round: 1.4 });
    p.part(C.red, (m) => m.poly([6, 4], [21.6, 4], [17.4, 9.6], [21.6, 15.4], [6, 15.4]), { round: 2.4 });
    p.part(C.gold, (m) => m.poly(...star(11.4, 9.8, 4)), { round: 1, edge: false });
  },
  cheer: (p) => {
    // Fanfare mit Banner
    p.part(C.crimson, (m) => m.poly([6.6, 14], [14.6, 8.4], [17, 18.4], [13.4, 17], [10.6, 21.6]), { round: 2 });
    p.fill(0xffd45a, (m) => m.line(9.4, 15, 11.4, 19, 1).line(12.4, 13, 14.4, 16, 1), { clip: true });
    p.part(C.gold, (m) => m.line(2.6, 17.6, 14, 8.6, 2.2, 3.4).poly([11.6, 8], [14.6, 4.6], [16, 0.8], [23, 9.6], [18.6, 10.4], [14.6, 12]), { round: 1.8 });
    p.part(0x9c5d18, (m) => m.poly([16.6, 2], [22.2, 9.2], [19, 8.4], [16.4, 5]), { round: 0, edge: false });
    p.part(C.gold, (m) => m.ellipse(2.8, 17.6, 1.7), { round: 1.4 });
  },
  save: (p) => {
    // Siegel-Truhe → klares Zeichen: Pfeil in die Lade
    p.part(C.wood, (m) => m.poly([2, 14], [6, 14], [7, 17], [17, 17], [18, 14], [22, 14], [22, 22.4], [2, 22.4]), { round: 2 });
    p.part(0x5fb7ea, (m) => m.poly([9.4, 1.6], [14.6, 1.6], [14.6, 8], [19, 8], [12, 15.4], [5, 8], [9.4, 8]), { round: 1.6 });
  },
  export: (p) => {
    p.part(C.paper, (m) => m.rect(3, 8, 14, 14), { round: 1.6 });
    p.fill(0x8a5f3c, (m) => m.rect(6, 14, 6, 1).rect(6, 17, 8, 1));
    p.part(0x5fc24a, (m) => m.poly([8, 13.6], [14, 7.4], [10.4, 4], [22, 2], [20, 13.6], [16.8, 10.4], [11, 16.6]), { round: 1.6 });
  },
  import: (p) => {
    p.part(C.paper, (m) => m.rect(3, 8, 14, 14), { round: 1.6 });
    p.fill(0x8a5f3c, (m) => m.rect(11, 19, 4, 1).rect(6, 11, 3, 1));
    p.part(0x5fb7ea, (m) => m.poly([21.6, 4.6], [15.4, 10.6], [18.6, 13.8], [7, 16], [9, 4.4], [12.4, 7.6], [18.6, 1.6]), { round: 1.6 });
  },
  trash: (p) => {
    p.part(0x8fa0b8, (m) => m.poly([5, 8], [19, 8], [17.6, 22.4], [6.4, 22.4]), { round: 2.4 });
    p.fill(0x4c5a72, (m) => m.rect(8, 11, 1, 9).rect(12, 11, 1, 9).rect(15, 11, 1, 9), { clip: true });
    p.part(0xb8c8d8, (m) => m.rect(3, 5, 18, 3).rect(9, 2, 6, 4).cut((k) => k.rect(11, 4, 2, 1)), { round: 1.4 });
  },
  music: (p) => note(p, 0xb77df0),
  sound: (p) => {
    speaker(p);
    p.part(0x5fb7ea, (m) => m.arc(11, 12, 5.4, 2, -48, 48).arc(11, 12, 9.8, 2.2, -48, 48), { round: 1 });
  },
  haptics: (p) => {
    p.part(0x4a5470, (m) => m.rect(7, 2, 10, 20), { round: 2 });
    p.fill(0x9be0f6, (m) => m.rect(9, 5, 6, 12));
    p.fill(0xd6f6ff, (m) => m.poly([9, 5], [13, 5], [9, 10]));
    p.dots(0xdfe6f4, 11, 19, 12, 19);
    p.part(C.gold, (m) => m.path(1.6, [4.6, 7], [3, 10], [4.6, 13], [3, 16]).path(1.6, [20, 7], [21.6, 10], [20, 13], [21.6, 16]), { round: 0.8 });
  },
  sword: (p) => sword(p),
  shield: (p) => {
    shield(p, C.crimson, C.steel);
    p.fill(0xf2e6d0, (m) => m.rect(11, 5, 2, 15).rect(5, 10, 14, 2), { clip: true });
    p.part(C.gold, (m) => m.ellipse(12, 11, 3), { round: 2 });
  },
  legacy: (p) => {
    // Krone auf Samtkissen
    p.part(0x8447d6, (m) => m.poly([2, 15.4], [12, 14], [22, 15.4], [20.6, 18.6], [22.4, 22], [12, 21.4], [1.6, 22], [3.4, 18.6]), { round: 3 });
    p.part(C.gold, (m) => m.ellipse(2.4, 15.6, 1.6).ellipse(21.6, 15.6, 1.6).ellipse(2.4, 21.6, 1.6).ellipse(21.6, 21.6, 1.6), { round: 1.4 });
    p.part(C.gold, (m) => m.poly([4, 4.6], [8, 8.4], [12, 1.8], [16, 8.4], [20, 4.6], [18.4, 16], [5.6, 16]), { round: 2 });
    p.part(C.gold, (m) => m.ellipse(4.4, 4, 1.4).ellipse(12, 2, 1.6).ellipse(19.6, 4, 1.4), { round: 1.3 });
    p.part(C.red, (m) => m.ellipse(12, 11.6, 1.8), { round: 1.5 });
    p.dots(0x4d8ef0, 7, 13, 8, 13, 15, 13, 16, 13);
  },
  scroll: (p) => parchment(p),
  trophy: (p) => {
    p.part(C.gold, (m) => m.arc(6.4, 7.6, 3.6, 2, 60, 300).arc(17.6, 7.6, 3.6, 2, -120, 120), { round: 1.2 });
    p.part(C.gold, (m) => m.poly([5.6, 2], [18.4, 2], [17.6, 9.6], [14, 14], [10, 14], [6.4, 9.6]), { round: 3 });
    p.part(C.gold, (m) => m.rect(11, 13, 2, 5), { round: 1 });
    p.part(C.woodDark, (m) => m.poly([8, 17], [16, 17], [18, 22.4], [6, 22.4]), { round: 1.6 });
    p.part(0xfff0b0, (m) => m.poly(...star(12, 7.6, 3)), { round: 0, edge: false });
  },
  calendar: (p) => {
    p.part(C.cream, (m) => m.rect(3, 4, 18, 18), { round: 2 });
    p.part(C.red, (m) => m.rect(3, 4, 18, 6), { round: 1.6, edge: false });
    p.part(C.steel, (m) => m.rect(7, 1, 2, 6).rect(15, 1, 2, 6), { round: 1 });
    for (const [x, y] of [[6, 12], [11, 12], [16, 12], [6, 17], [16, 17]] as const) p.fill(0xa88a64, (m) => m.rect(x, y, 2, 2));
    p.fill(C.red, (m) => m.rect(10, 16, 4, 4));
  },
  search: (p) => {
    p.part(C.wood, (m) => m.line(15, 15, 20.6, 20.6, 4), { round: 1.8 });
    p.part(C.gold, (m) => m.ellipse(9.6, 9.6, 8.2), { round: 2 });
    p.fill((x, y) => (x + y < 17 ? 0xdff7ff : 0xa6e0f4), (m) => m.ellipse(9.6, 9.6, 5.6));
    p.fill(0xffffff, (m) => m.arc(9.6, 9.6, 3.8, 1.2, 180, 270));
  },
  sort: (p) => {
    [[3, 18], [9, 13], [15, 8]].forEach(([y, w]) => p.part(C.straw, (m) => m.rect(3, y!, w!, 5), { round: 1.6 }));
  },
  coins: (p) => {
    for (const y of [22, 19, 16, 13]) disc(p, 16.4, y, 5.4);
    for (const y of [22, 19]) disc(p, 6.6, y, 5);
    coin(p, 7.4, 9, 5.6);
    p.fill(0x9a5512, (m) => m.rect(7, 7, 1, 5).rect(6, 7, 1, 1));
  },
  menu: (p) => { for (const y of [3, 10, 17]) p.part(C.straw, (m) => m.rect(3, y, 18, 4), { round: 1.6 }); },
  hammer: (p) => hammer(p),
  home: (p) => house(p, 0xf0dcb4, 0x3f74c0),
  sparkle: (p) => {
    p.part(0xffd95a, (m) => m.poly(...star(10, 12.6, 9.6, 0.3, 4)), { round: 2.4 });
    p.part(0xffeaa0, (m) => m.poly(...star(19, 5, 4.4, 0.32, 4)), { round: 1.4 });
    p.part(0xffeaa0, (m) => m.poly(...star(19, 19.6, 3.4, 0.36, 4)), { round: 1.2 });
  },
  road: (p) => {
    p.part(0x7fae4d, (m) => m.rect(2, 4, 20, 18), { round: 2 });
    p.part(0xc9b48a, (m) => m.poly([10, 4], [14, 4], [15, 9], [12, 13], [18, 22], [6, 22], [7.6, 13], [11, 9]), { round: 1.4 });
    p.fill(0x97805a, (m) => m.rect(12, 6, 1, 1).rect(11, 11, 1, 1).rect(9, 14, 2, 1).rect(12, 17, 2, 1).rect(9, 19, 2, 1).rect(14, 20, 2, 1), { clip: true });
    p.part(C.wood, (m) => m.rect(18, 7, 1, 8), { round: 0 });
    p.part(C.woodLight, (m) => m.poly([15, 5], [21, 5], [23.4, 7], [21, 9], [15, 9]), { round: 1 });
  },
  outpost: (p) => {
    // Palisadenturm
    p.part(C.woodDark, (m) => m.line(7, 12, 4.4, 22.4, 2).line(17, 12, 19.6, 22.4, 2).line(6, 15, 18.6, 21, 1.4).line(18, 15, 5.4, 21, 1.4), { round: 1 });
    p.part(C.wood, (m) => m.rect(4, 8, 16, 5), { round: 1.4 });
    p.fill(C.woodDark, (m) => { for (let x = 7; x < 20; x += 3) m.rect(x, 8, 1, 5); }, { clip: true });
    p.part(C.red, (m) => m.poly([12, 0.8], [22, 7.6], [2, 7.6]), { round: 2 });
    p.fill(0x3a2030, (m) => m.rect(6, 7, 12, 1));
  },
  expedition: compass,
  treaty: (p) => {
    parchment(p);
    p.part(C.white, (m) => m.poly([21.6, 2.4], [23, 7], [16, 15.6], [12.4, 18.6], [14, 13]), { round: 1.8 });
    p.fill(0x8f98b4, (m) => m.line(21.6, 4, 13, 18, 0.9), { clip: true });
    p.dots(0x3a2030, 12, 18, 11, 18, 10, 17);
  },
  alliance: (p) => {
    // Zwei gekreuzte Banner
    p.part(C.wood, (m) => m.line(6, 22, 16.6, 3, 2), { round: 1.2 });
    p.part(C.wood, (m) => m.line(18, 22, 7.4, 3, 2), { round: 1.2 });
    p.part(C.blue, (m) => m.poly([1, 3.4], [8, 2.6], [12, 11.4], [8, 11.6], [7, 14.6], [4, 11.4], [1, 12]), { round: 2.2 });
    p.part(C.red, (m) => m.poly([23, 3.4], [16, 2.6], [12, 11.4], [16, 11.6], [17, 14.6], [20, 11.4], [23, 12]), { round: 2.2 });
    p.part(C.gold, (m) => m.poly(...star(12, 9, 4.6)), { round: 1.4 });
  },
  chat: (p) => {
    p.part(C.cream, (m) => m.ellipse(12, 10, 10.2, 7.6).poly([5, 14], [11, 16], [4, 22.4]), { round: 2.6 });
    p.fill(0x7d5a44, (m) => m.rect(7, 9, 2, 2).rect(11, 9, 2, 2).rect(15, 9, 2, 2));
  },
  queue: (p) => {
    [[2, C.gold], [9, 0x5fb7ea], [16, 0x9aa9c0]].forEach(([y, c]) => {
      p.part(c!, (m) => m.rect(3, y!, 5, 5), { round: 1.6 });
      p.part(C.cream, (m) => m.rect(10, y! + 1, 11, 3), { round: 1.2 });
    });
  },
  happy: face(0xffcf4a, (p) => { p.fill(0x7a2436, (m) => m.ellipse(12, 14, 5.4, 4.6).cut((k) => k.rect(0, 0, 24, 14))); p.fill(0xff8a8a, (m) => m.rect(10, 17, 4, 1)); p.dots(0xf59a5a, 5, 13, 18, 13); }),
  neutral: face(0xf0c878, (p) => { p.fill(0x5a3040, (m) => m.rect(7, 15, 10, 2)); }),
  sad: face(0x8fb0e6, (p) => { p.fill(0x3a2a50, (m) => m.arc(12, 20, 4.6, 2, 205, 335)); p.part(0x4fc3ff, (m) => m.poly([17, 12], [19, 15.4], [17, 17.4], [15.2, 15.4]), { round: 1.4 }); }),
  moon: (p) => {
    p.part(0xffe08a, (m) => m.ellipse(11, 12.4, 9.8).cut((k) => k.ellipse(15.6, 9, 8)), { round: 3 });
    p.part(0xfff4c0, (m) => m.poly(...star(18, 7, 3.6, 0.36, 4)), { round: 1 });
    p.dots(0xfff4c0, 21, 14);
  },
  offline: (p) => {
    // Schlafende Burg unter dem Mond
    p.part(0xffe08a, (m) => m.ellipse(18, 5.6, 4.6).cut((k) => k.ellipse(20.4, 4, 4)), { round: 1.8 });
    tower(p, 9, 9, 7, 22.4, 0x7f86b8);
    p.part(0x7f86b8, (m) => m.rect(2, 15, 17, 7).cut((k) => k.rect(4, 15, 2, 1).rect(15, 15, 2, 1)), { round: 1.8 });
    p.fill(0xffd76a, (m) => m.rect(8, 13, 2, 2));
    p.fill(0x2f2a50, (m) => m.rect(8, 18, 3, 4));
    p.fill(0x7f9cff, (m) => m.grid(1, 2, ['####', '..#.', '.#..', '####']).grid(8, 1, ['###', '.#.', '###']), { alpha: 0.78 });
  },
};

/** Ersatzbild für unbekannte Namen. */
export const FALLBACK_ICON: Painter = (p) => {
  p.part(C.purple, (m) => m.rect(3, 3, 18, 18), { round: 2.4 });
  p.fill(0xffffff, (m) => m.grid(8, 6, ['.######.', '##....##', '......##', '....###.', '...##...', '...##...', '........', '...##...', '...##...']));
};

