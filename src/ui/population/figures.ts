/**
 * Bürgerfiguren: Ganzkörper-Pixelfiguren je Beruf, im selben Farb- und Lichtstil wie die Brustbilder der Icons.
 * Reine Berechnung ohne DOM; die Anzeige übernimmt Figure.tsx.
 */
import type { ProfessionId } from '../../game/types';
import { C } from '../../gfx/icons/objects';
import { type PixelRaster, Pix, blend, scaleColor } from '../../gfx/pixel';

/** Berufe sowie Bürger ohne Arbeit (vier Trachten, eine davon ein Kind) und Truppen. */
export type FigureKind = ProfessionId | 'citizen' | 'citizen2' | 'citizen3' | 'child' | 'troop';
export const FIGURE_WIDTH = 22;
export const FIGURE_HEIGHT = 28;
/** Stand, linker Schritt, rechter Schritt. */
export const FIGURE_FRAMES = 3;

type Painter = (p: Pix, y: number) => void;
interface Look {
  cloth: number;
  skin?: number;
  /** Farbe des Haars; fehlt = verdeckt oder kahl. */
  hair?: number;
  long?: boolean;
  beard?: number;
  legs?: number;
  shoes?: number;
  /** Bodenlanges Gewand statt Beinen. */
  robe?: boolean;
  child?: boolean;
  /** Schürze, Gürtel, Kragen. */
  chest?: Painter;
  hat?: Painter;
  /** Gerät in der rechten Hand. */
  item?: Painter;
  behind?: Painter;
}

const FOOT = 27;
const pole = (x: number, top: number, bottom: number, tone: number = C.wood): Painter => (p, y) => {
  p.fill(tone, (m) => m.rect(x, top + y, 1, bottom - top));
  p.fill(scaleColor(tone, 0.68), (m) => m.rect(x + 1, top + y, 1, bottom - top));
};
const both = (...list: Painter[]): Painter => (p, y) => { for (const paint of list) paint(p, y); };

/** Kopfmitte (10, 8), Rumpf bis Zeile 19, Füße auf Zeile 26. `y` hebt den Oberkörper beim Gehen an. */
function paint(p: Pix, look: Look, frame: number): void {
  const { cloth, skin = C.skin, hair, long, beard, legs = 0x6a5140, shoes = 0x3a2820, robe, child } = look;
  const drop = child ? 5 : 0;
  const y = drop - (frame > 0 ? 1 : 0);
  look.behind?.(p, y);
  if (robe) {
    const sway = frame === 1 ? -1 : frame === 2 ? 1 : 0;
    p.fill(shoes, (m) => m.rect(7 + Math.min(0, sway), FOOT - 2, 3, 2).rect(11 + Math.max(0, sway), FOOT - 2, 3, 2));
    p.part(cloth, (m) => m.poly([7, 13 + y], [14, 13 + y], [15.4, FOOT - 2], [5.6, FOOT - 2]), { round: 2.6 });
  } else {
    const a = frame === 1 ? -1 : 0, b = frame === 2 ? 1 : 0;
    const top = 19 + (child ? 2 : 0);
    const foot = (lift: boolean) => (lift ? FOOT - 1 : FOOT);
    for (const [x, lift, dark] of [[7 + a, frame === 2, 1], [11 + b, frame === 1, 0.82]] as const) {
      p.fill(scaleColor(legs, dark), (m) => m.rect(x, top, 3, foot(lift) - 2 - top));
      p.fill(shoes, (m) => m.rect(x, foot(lift) - 2, 3, 2).px(x + 3, foot(lift) - 1));
    }
    p.part(cloth, (m) => m.poly([6.6, 13 + y], [14.4, 13 + y], [15, 20 + y - (child ? 1 : 0)], [6, 20 + y - (child ? 1 : 0)]), { round: 2.6 });
  }
  look.chest?.(p, y);
  // Arme: der hintere links, der vordere hält das Gerät.
  const swing = frame === 1 ? 1 : 0;
  p.part(cloth, (m) => m.rect(4, 14 + y, 2, 4).rect(15, 14 + y, 2, 4), { round: 1.2, bias: -0.12 });
  p.fill(skin, (m) => m.rect(4 + swing, 18 + y, 2, 2));
  // Kopf
  if (hair !== undefined) p.part(hair, (m) => { m.ellipse(10.4, 7.4 + y, 5.2, 4.9); if (long) m.rect(5, 7 + y, 3, 8); }, { round: 2.4 });
  p.part(skin, (m) => m.ellipse(10.9, 8.8 + y, 4, 4.2), { round: 3 });
  if (hair !== undefined) p.part(hair, (m) => m.poly([6, 9 + y], [6, 5 + y], [9, 2.8 + y], [13, 3 + y], [15.4, 5.6 + y], [15, 7.4 + y], [11, 6 + y], [8, 7 + y]), { round: 2, edge: false });
  p.fill(0x2a1a30, (m) => m.rect(10, 8 + y, 1, 2).rect(13, 8 + y, 1, 2));
  p.dots(0xe58f6a, 8, 10 + y, 14, 10 + y);
  if (beard !== undefined) p.part(beard, (m) => m.poly([7, 10 + y], [15, 10 + y], [14.6, 13 + y], [11.4, 15 + y], [8, 13 + y]), { round: 1.8, edge: false });
  look.hat?.(p, y);
  look.item?.(p, y);
  p.fill(skin, (m) => m.rect(15, 17 + y, 3, 2));
}

const LOOKS: Record<FigureKind, Look> = {
  woodcutter: {
    cloth: 0xc2412f, hair: 0x9a4a22, beard: 0xb65a28, legs: 0x4e5a78,
    chest: (p, y) => p.fill(0x7d1f22, (m) => m.rect(8, 13 + y, 1, 7).rect(12, 13 + y, 1, 7).rect(6, 16 + y, 9, 1), { clip: true }),
    hat: (p, y) => p.part(0x3f8a4c, (m) => m.ellipse(10.4, 4.6 + y, 4.6, 3).cut((k) => k.rect(0, 6 + y, 22, 4)).rect(6, 4 + y, 9, 2), { round: 1.8 }),
    item: both(pole(17, 9, 23), (p, y) => p.part(C.steel, (m) => m.poly([17, 7 + y], [20.6, 6 + y], [21.4, 9 + y], [20.6, 13 + y], [17, 12 + y]), { round: 1.4 })),
  },
  miner: {
    cloth: 0x5f6f8c, beard: 0x5a4036, legs: 0x54463e,
    hat: (p, y) => {
      p.part(0xe2a02c, (m) => m.ellipse(10.6, 6 + y, 4.8, 4.2).cut((k) => k.rect(0, 7 + y, 22, 6)).rect(5, 6 + y, 11, 1), { round: 2.2 });
      p.fill(0xfff2a8, (m) => m.rect(12, 4 + y, 2, 2));
    },
    item: both(pole(17, 8, 23), (p, y) => p.part(C.steel, (m) => m.path(2, [12.8, 9.6 + y], [15, 7 + y], [18, 6.4 + y], [21, 8 + y], [21.4, 10.4 + y]), { round: 1.1 })),
  },
  farmer: {
    cloth: 0x4f8fc4, hair: 0xc98a3a, legs: 0x7a5a3c,
    chest: (p, y) => p.fill(0xf0e2c0, (m) => m.rect(8, 15 + y, 5, 5), { clip: true }),
    hat: (p, y) => {
      p.part(C.straw, (m) => m.ellipse(10.6, 4 + y, 3.6, 2.8), { round: 2 });
      p.part(C.straw, (m) => m.ellipse(10.6, 5.6 + y, 7, 1.6), { round: 1.2 });
      p.fill(C.red, (m) => m.rect(8, 4 + y, 6, 1));
    },
    item: both(pole(18, 8, 26), (p, y) => p.fill(C.steel, (m) => m.rect(16, 8 + y, 5, 1).rect(16, 4 + y, 1, 4).rect(18, 4 + y, 1, 4).rect(20, 4 + y, 1, 4))),
  },
  craftsman: {
    cloth: 0xe0c48a, hair: 0x5b3a24, legs: 0x5a6680,
    chest: (p, y) => p.part(0x8c5a34, (m) => m.rect(7, 15 + y, 7, 7), { round: 1.4 }),
    hat: (p, y) => p.part(0x2f9a8c, (m) => m.poly([5.6, 6.6 + y], [6, 3.6 + y], [10, 1.6 + y], [14.4, 2.6 + y], [16, 5 + y], [15.4, 6.6 + y]), { round: 2 }),
    item: (p, y) => {
      p.part(C.steel, (m) => m.poly([17, 7 + y], [20, 7 + y], [20, 16 + y], [18, 16 + y]), { round: 1 });
      p.fill(0x4c5a72, (m) => m.rect(17, 9 + y, 1, 1).rect(17, 11 + y, 1, 1).rect(18, 13 + y, 1, 1), { clip: true });
      p.part(C.wood, (m) => m.rect(17, 16 + y, 4, 3), { round: 1 });
    },
  },
  smith: {
    cloth: 0x7b8494, skin: 0xd99a68, beard: 0x3a2a30, legs: 0x4a4048,
    chest: (p, y) => p.part(0x9a6038, (m) => m.rect(7, 14 + y, 7, 8), { round: 1.4 }),
    hat: (p, y) => p.part(0xc2412f, (m) => m.rect(6, 5 + y, 10, 2).rect(5, 6 + y, 1, 3), { round: 0.9 }),
    item: both(pole(17, 11, 21), (p, y) => p.part(0x9fb0c6, (m) => m.rect(15, 7 + y, 6, 4), { round: 1.4 })),
  },
  merchant: {
    cloth: 0x8a3fa8, hair: 0x3a2530, beard: 0x4a2c30, legs: 0x4a3a5c,
    chest: (p, y) => { p.fill(C.gold, (m) => m.rect(6, 18 + y, 9, 1).rect(10, 14 + y, 1, 4), { clip: true }); },
    hat: (p, y) => {
      p.part(0xa83a5c, (m) => m.poly([4, 6.6 + y], [6, 3 + y], [10, 1.8 + y], [15, 3 + y], [17, 6.6 + y]), { round: 2 });
      p.fill(0xf7efdc, (m) => m.poly([14, 4 + y], [16, 0.4 + y], [19.6, 0 + y], [17, 3.4 + y]));
    },
    item: (p, y) => {
      p.part(0xc89a55, (m) => m.ellipse(18, 20 + y, 3, 3).rect(17, 16 + y, 2, 2), { round: 2 });
      p.fill(C.gold, (m) => m.rect(17, 19 + y, 2, 2));
    },
  },
  scholar: {
    cloth: 0x2f5fa8, hair: 0xb9bcc6, robe: true,
    chest: (p) => p.fill(0xe9c25a, (m) => m.rect(5, 23, 11, 1), { clip: true }),
    hat: (p, y) => {
      p.part(0x2c3f78, (m) => m.rect(7, 3 + y, 8, 3), { round: 1 });
      p.part(0x2c3f78, (m) => m.poly([2.6, 3 + y], [10.6, 0.4 + y], [18.4, 3 + y], [10.6, 5.4 + y]), { round: 1 });
      p.fill(C.gold, (m) => m.rect(17, 3 + y, 1, 4));
    },
    item: (p, y) => {
      p.part(C.crimson, (m) => m.rect(15, 14 + y, 6, 6), { round: 1.2 });
      p.fill(C.cream, (m) => m.rect(16, 18 + y, 5, 1));
      p.fill(C.gold, (m) => m.rect(18, 15 + y, 1, 2));
    },
  },
  priest: {
    cloth: 0xf0ead8, robe: true,
    chest: (p, y) => p.fill(C.gold, (m) => m.rect(8, 13 + y, 1, 12).rect(12, 13 + y, 1, 12), { clip: true }),
    hat: (p, y) => p.part(0xf0ead8, (m) => m.poly([5.4, 13.6 + y], [5, 6 + y], [8, 2.6 + y], [11, 1.4 + y], [14.6, 3 + y], [16.4, 7 + y], [16, 13.4 + y], [13.6, 14 + y]).cut((k) => k.ellipse(11.4, 9.2 + y, 3.6, 3.9)), { round: 1.8 }),
    item: both(pole(18, 7, 26, C.gold), (p, y) => { p.part(C.gold, (m) => m.arc(18.6, 5 + y, 2.2, 1.6), { round: 0.9 }); p.dots(0xffffff, 18, 4 + y); }),
  },
  soldier: {
    cloth: 0x3a62b0, legs: 0x6f7d90, shoes: 0x3a3a48,
    chest: (p, y) => p.fill(C.gold, (m) => m.poly([10.5, 14 + y], [12.4, 16.4 + y], [10.5, 19 + y], [8.6, 16.4 + y]), { clip: true }),
    hat: (p, y) => {
      p.part(C.steel, (m) => m.ellipse(10.6, 7 + y, 5, 5).rect(6, 7 + y, 10, 5).cut((k) => k.rect(8, 7 + y, 8, 7)), { round: 2.2 });
      p.part(C.red, (m) => m.poly([8.6, 2 + y], [10, 0 + y], [14.4, 0.8 + y], [15.4, 3.4 + y], [12, 2.6 + y]), { round: 1.2 });
    },
    item: both(pole(18, 5, 26), (p, y) => p.part(C.steel, (m) => m.poly([18.5, 0.6 + y], [20.6, 3.6 + y], [18.5, 7 + y], [16.4, 3.6 + y]), { round: 1.2 })),
  },
  steward: {
    cloth: 0x2f7a5a, hair: 0x6b4630, legs: 0xe6dcc4,
    chest: (p, y) => { p.fill(C.white, (m) => m.rect(7, 13 + y, 8, 1)); p.fill(C.gold, (m) => m.rect(10, 14 + y, 1, 6).rect(6, 19 + y, 9, 1), { clip: true }); },
    hat: (p, y) => {
      p.part(0x2f7a5a, (m) => m.poly([5.6, 6 + y], [5, 3.4 + y], [9, 1.6 + y], [15, 2.4 + y], [16.4, 4.6 + y], [15.6, 6 + y]), { round: 1.8 });
      p.fill(C.gold, (m) => m.rect(6, 5 + y, 10, 1));
    },
    item: (p, y) => {
      p.part(C.gold, (m) => m.arc(18.4, 10.6 + y, 1.9, 1.5), { round: 0.9 });
      p.fill(C.gold, (m) => m.rect(18, 13 + y, 1, 8).rect(19, 18 + y, 2, 1).rect(19, 20 + y, 2, 1));
    },
  },
  citizen: {
    cloth: 0x9cae54, hair: 0x7d5030, legs: 0x6e5236,
    chest: (p, y) => p.fill(0x5a3c22, (m) => m.rect(6, 18 + y, 9, 1), { clip: true }),
  },
  citizen2: {
    cloth: 0x5e86b8, hair: 0xa84e2c, long: true, robe: true,
    chest: (p, y) => p.part(0xf0e8d8, (m) => m.poly([8, 15 + y], [13, 15 + y], [14, 23], [7, 23]), { round: 1.2 }),
  },
  citizen3: {
    cloth: 0xe0a648, skin: 0xc08458, hair: 0x57382c, long: true, robe: true,
    chest: (p, y) => p.fill(0xf6eeda, (m) => m.rect(7, 13 + y, 8, 1).rect(6, 18 + y, 9, 1), { clip: true }),
    item: (p, y) => {
      p.part(0xb07a3e, (m) => m.rect(15, 18 + y, 6, 4), { round: 1.2 });
      p.dots(0xd23a4c, 16, 17 + y, 18, 17 + y); p.dots(0xe9b949, 17, 17 + y, 19, 17 + y);
    },
  },
  child: { cloth: 0x72a85a, hair: 0xd9a94e, legs: 0x7a5c3c, child: true },
  troop: {
    cloth: 0xa92638, legs: 0x6f7d90, shoes: 0x3a3a48,
    chest: (p, y) => p.part(C.steel, (m) => m.rect(7, 14 + y, 7, 5), { round: 1.4 }),
    hat: (p, y) => {
      p.part(C.iron, (m) => m.ellipse(10.6, 6 + y, 4.8, 4.6).cut((k) => k.rect(0, 7 + y, 22, 8)), { round: 2 });
      p.part(C.iron, (m) => m.ellipse(10.6, 7 + y, 6.4, 1.3), { round: 1 });
    },
    item: (p, y) => {
      p.part(C.steel, (m) => m.poly([18, 5 + y], [19.6, 7 + y], [19.6, 16 + y], [17, 16 + y], [17, 7 + y]), { round: 1 });
      p.fill(C.gold, (m) => m.rect(16, 16 + y, 5, 1));
    },
  },
};

export const FIGURE_KINDS = Object.keys(LOOKS) as FigureKind[];

const cache = new Map<string, PixelRaster>();

/** Einzelbild einer Figur. `ghost` = Schattenriss für unbesetzte Stellen und gesperrte Berufe. */
export function figureRaster(kind: FigureKind, frame = 0, ghost = false): PixelRaster {
  const key = `${kind}|${frame}|${ghost}`;
  let made = cache.get(key);
  if (!made) {
    const p = new Pix(FIGURE_WIDTH, FIGURE_HEIGHT);
    paint(p, LOOKS[kind], frame);
    p.outline();
    if (ghost) p.map((c) => blend(0xb39a68, 0xa58b5a, ((c >> 8) & 255) / 255));
    made = p;
    cache.set(key, made);
  }
  return made;
}

/** Alle Schrittbilder nebeneinander: Stand, links, Stand, rechts. */
export function figureStrip(kind: FigureKind): PixelRaster {
  const strip = new Pix(FIGURE_WIDTH * 4, FIGURE_HEIGHT);
  [0, 1, 0, 2].forEach((frame, i) => strip.stamp(figureRaster(kind, frame), i * FIGURE_WIDTH, 0));
  return strip;
}
