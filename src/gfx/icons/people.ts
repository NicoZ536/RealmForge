import type { ProfessionId, TroopId } from '../../game/types';
import type { Mask, Pix } from '../pixel';
import { C, coin, glint } from './objects';

type Painter = (p: Pix) => void;
interface Look {
  cloth: number;
  skin?: number;
  /** Farbe des Haupthaars; fehlt = kahl oder verdeckt. */
  hair?: number;
  beard?: number;
  /** Kleinteile zwischen Rumpf und Kopf (Kragen, Schürze …). */
  chest?: Painter;
  /** Kopfbedeckung über dem Gesicht. */
  hat?: Painter;
  /** Gerät in der rechten Bildhälfte, vor der Figur. */
  item?: Painter;
  /** Zeichnet hinter der Figur. */
  behind?: Painter;
  eyes?: number;
}

/** Brustbild: Kopfmitte (10, 11), Schultern bis zum unteren Rand. */
function bust(look: Look): Painter {
  const { cloth, skin = C.skin, hair, beard, chest, hat, item, behind, eyes = 0x2a1a30 } = look;
  return (p) => {
    behind?.(p);
    p.part(cloth, (m) => m.poly([1, 24], [1.6, 20], [5, 17], [15, 17], [18.4, 20], [19, 24]), { round: 3 });
    chest?.(p);
    if (hair !== undefined) p.part(hair, (m) => m.ellipse(10, 9.6, 6, 5.8).rect(4, 9, 12, 5), { round: 3 });
    p.part(skin, (m) => m.ellipse(10, 11.6, 4.9, 5.4), { round: 4 });
    if (hair !== undefined) p.part(hair, (m) => m.poly([4.6, 11], [4.6, 7], [8, 4.4], [13, 4.6], [15.4, 7.4], [15.4, 10.4], [13, 8.6], [8, 8.8]), { round: 2, edge: false });
    p.fill(eyes, (m) => m.rect(8, 11, 1, 2).rect(12, 11, 1, 2));
    p.dots(0xe58f6a, 7, 14, 13, 14);
    if (beard !== undefined) {
      p.part(beard, (m) => m.poly([5, 11.6], [6.4, 13.6], [13.6, 13.6], [15, 11.6], [15, 16], [12.6, 19.4], [7.4, 19.4], [5, 16]), { round: 2.4 });
      p.fill(0x7a3030, (m) => m.rect(9, 15, 3, 1));
    }
    hat?.(p);
    item?.(p);
  };
}

const pole = (p: Pix, top: number, tone: number = C.wood, x = 20): void => { p.part(tone, (m) => m.line(x, top, x, 23, 2), { round: 1.4 }); };
const hand = (p: Pix, y = 18, x = 20): void => { p.part(C.skin, (m) => m.ellipse(x, y, 2), { round: 1.8 }); };
const kettle = (tone: number): Painter => (p) => {
  p.part(tone, (m) => m.ellipse(10, 7.6, 5.4, 5).cut((k) => k.rect(0, 9, 24, 9)), { round: 4 });
  p.part(tone, (m) => m.ellipse(10, 9, 8.2, 1.9), { round: 1.6 });
};
const hood = (tone: number, open: (m: Mask) => Mask = (m) => m.ellipse(10, 11.8, 4, 4.4)): Painter => (p) => {
  p.part(tone, (m) => m.poly([9.6, 1.6], [14.6, 4.4], [17, 9.6], [16.6, 16], [14, 18.6], [6, 18.6], [3.4, 16], [3.2, 9.6], [5.6, 4.4]).cut((k) => { open(k); }), { round: 3 });
};

export const PROFESSION_ICONS: Record<ProfessionId, Painter> = {
  woodcutter: bust({
    cloth: 0xc2412f, hair: 0x9a4a22, beard: 0xb65a28,
    chest: (p) => p.fill(0x6d1f22, (m) => m.rect(4, 17, 1, 7).rect(15, 17, 1, 7).rect(1, 21, 18, 1), { clip: true }),
    hat: (p) => p.part(0x3f8a4c, (m) => m.ellipse(10, 6.6, 5.8, 4).cut((k) => k.rect(0, 8, 24, 5)).rect(4, 6, 12, 3), { round: 2.4 }),
    item: (p) => {
      pole(p, 5);
      p.part(C.steel, (m) => m.poly([19, 3.4], [15.6, 1.8], [13.8, 4], [13.6, 8], [15.6, 10], [19, 8.4]), { round: 2 });
      hand(p);
    },
  }),
  miner: bust({
    cloth: 0x5f6f8c, beard: 0x5a4036,
    hat: (p) => {
      p.part(0xe2a02c, (m) => m.ellipse(10, 8, 6, 5.6).cut((k) => k.rect(0, 9, 24, 9)).rect(3, 8, 14, 2), { round: 3 });
      p.part(0xfff2a8, (m) => m.ellipse(10, 6, 2), { round: 1.6 });
    },
    item: (p) => {
      pole(p, 4);
      p.part(C.steel, (m) => m.poly([13, 8.4], [14.6, 4], [18, 1.8], [22, 1.8], [23.8, 5], [23.8, 9], [22, 5.6], [18, 5.4]), { round: 1.6 });
      hand(p);
    },
  }),
  farmer: bust({
    cloth: 0x4f8fc4, hair: 0xc98a3a,
    chest: (p) => p.fill(0xf0e2c0, (m) => m.rect(8, 17, 4, 7), { clip: true }),
    hat: (p) => {
      p.part(C.straw, (m) => m.ellipse(10, 5.4, 4.6, 4), { round: 3 });
      p.part(C.straw, (m) => m.ellipse(10, 7.8, 9, 2.3), { round: 1.8 });
      p.part(C.red, (m) => m.rect(6, 5, 8, 2), { round: 1, edge: false });
    },
    item: (p) => {
      pole(p, 9);
      p.part(C.steel, (m) => m.rect(17, 7, 6, 2).rect(17, 2, 1, 6).rect(19.5, 2, 1, 6).rect(22, 2, 1, 6), { round: 0.8 });
      hand(p);
    },
  }),
  craftsman: bust({
    cloth: 0xe0c48a, hair: 0x5b3a24,
    chest: (p) => { p.part(0x8c5a34, (m) => m.rect(6, 18, 9, 6), { round: 1.6 }); p.fill(C.woodDark, (m) => m.rect(6, 17, 1, 2).rect(14, 17, 1, 2)); },
    hat: (p) => {
      p.part(0x2f9a8c, (m) => m.poly([4, 8.6], [4.6, 5], [9, 2.4], [14.4, 3], [16.4, 6], [16, 8.6]), { round: 2.6 });
      p.fill(0xf0a62e, (m) => m.line(14, 9, 18, 6.6, 1.2));
    },
    item: (p) => {
      // Säge
      p.part(C.steel, (m) => m.poly([18, 3], [22.4, 3], [22, 16], [19, 16]), { round: 1.2 });
      p.fill(0x4c5a72, (m) => { for (let y = 4; y < 15; y += 2) m.px(18, y); }, { clip: true });
      p.part(C.wood, (m) => m.rect(18, 16, 5, 5).cut((k) => k.rect(20, 18, 1, 1)), { round: 1.6 });
      hand(p, 20);
    },
  }),
  smith: bust({
    cloth: 0x6b4630, skin: 0xd99a68, beard: 0x3a2a30,
    chest: (p) => p.part(0x9a6038, (m) => m.rect(5, 18, 10, 6), { round: 1.6 }),
    hat: (p) => p.part(0xc2412f, (m) => m.rect(5, 7, 10, 2), { round: 1 }),
    item: (p) => {
      pole(p, 7);
      p.part(0x9fb0c6, (m) => m.rect(15, 3, 8, 6), { round: 2 });
      
      hand(p);
    },
  }),
  merchant: bust({
    cloth: 0x8a3fa8, hair: 0x3a2530, beard: 0x4a2c30,
    chest: (p) => p.part(C.gold, (m) => m.path(1.6, [5, 18], [10, 21], [15, 18]), { round: 1 }),
    hat: (p) => {
      p.part(0xa83a5c, (m) => m.poly([2.4, 8.4], [4, 4], [9, 2], [15, 3], [18, 8.4], [14, 9.4], [6, 9.4]), { round: 2.6 });
      p.part(0xf7efdc, (m) => m.poly([13.6, 6.4], [16, 1.4], [21.6, 0.8], [18.6, 4.6]), { round: 1.6 });
    },
    item: (p) => coin(p, 18.6, 17.4, 4.6),
  }),
  scholar: bust({
    cloth: 0x2f5fa8, hair: 0xb9bcc6,
    hat: (p) => {
      p.part(0x2c3f78, (m) => m.rect(5, 5, 10, 3), { round: 1.4 });
      p.part(0x2c3f78, (m) => m.poly([0.6, 4], [10, 0.6], [19.4, 4], [10, 7]), { round: 1.4 });
      p.fill(C.gold, (m) => m.rect(17, 4, 1, 5).rect(16, 9, 3, 2));
      p.fill(0x3b2a30, (m) => m.arc(8, 12, 2, 1).arc(12.6, 12, 2, 1));
      p.fill(0xd8f2ff, (m) => m.rect(7, 11, 2, 2).rect(12, 11, 2, 2));
      p.dots(0x2a1a30, 8, 12, 12, 12);
    },
    item: (p) => {
      p.part(C.crimson, (m) => m.rect(13, 15, 10, 8), { round: 1.6 });
      p.part(C.cream, (m) => m.rect(15, 20, 8, 2), { round: 0 });
      p.part(C.gold, (m) => m.ellipse(18.6, 17.8, 1.5), { round: 1, edge: false });
    },
  }),
  soldier: bust({
    cloth: 0x3a62b0,
    chest: (p) => p.fill(C.gold, (m) => m.poly([10, 18.6], [12, 21], [10, 23.4], [8, 21]), { clip: true }),
    hat: (p) => {
      p.part(C.steel, (m) => m.ellipse(10, 8.4, 6, 6.2).rect(4, 8, 12, 7).cut((k) => k.rect(6, 10, 8, 9)), { round: 3 });
      p.part(C.steel, (m) => m.rect(9, 9, 2, 5), { round: 1 });
      p.part(C.red, (m) => m.poly([8.6, 3], [10, 0.6], [15, 1.4], [17.4, 5], [13, 4]), { round: 1.6 });
    },
    item: (p) => {
      pole(p, 6);
      p.part(C.steel, (m) => m.poly([20, 0.6], [22.6, 5], [20, 8.6], [17.4, 5]), { round: 1.6 });
      hand(p);
    },
  }),
  priest: bust({
    cloth: 0xf0ead8,
    chest: (p) => { p.part(C.gold, (m) => m.rect(7, 17, 2, 7).rect(12, 17, 2, 7), { round: 1, edge: false }); },
    hat: (p) => { hood(0xf0ead8)(p); p.fill(C.gold, (m) => m.arc(10, 11.8, 4.7, 1, 180, 360), { clip: true }); },
    item: (p) => {
      pole(p, 8, C.gold);
      p.part(C.gold, (m) => m.arc(20, 5, 3, 1.8), { round: 1 });
      p.dots(0xffffff, 19, 4, 20, 4, 19, 5, 20, 5);
      hand(p);
    },
  }),
  steward: bust({
    cloth: 0x2f7a5a, hair: 0x6b4630,
    chest: (p) => { p.part(C.white, (m) => m.ellipse(10, 18, 5, 2), { round: 1.4 }); p.fill(C.gold, (m) => m.rect(9, 20, 2, 4)); },
    hat: (p) => {
      p.part(0x2f7a5a, (m) => m.poly([4, 8.4], [3.4, 4.4], [8, 2.6], [15, 3.4], [16.6, 6.4], [16, 8.4]), { round: 2.4 });
      p.part(C.gold, (m) => m.rect(4, 7, 12, 2), { round: 1 });
      p.fill(0x6b4630, (m) => m.rect(8, 14, 5, 1));
    },
    item: (p) => {
      // Großer Schlüssel
      p.part(C.gold, (m) => m.arc(19.6, 6, 2.7, 2), { round: 1.1 });
      p.part(C.gold, (m) => m.rect(19, 9, 2, 12).rect(21, 16, 2, 2).rect(21, 19, 2, 2), { round: 1 });
      hand(p, 13, 19.4);
    },
  }),
};

export const TROOP_ICONS: Record<TroopId, Painter> = {
  militia: bust({
    cloth: 0x9a7a4a, hair: 0x7d4c28,
    chest: (p) => p.part(C.leather, (m) => m.line(4, 18, 14, 24, 2), { round: 1, edge: false, clip: true }),
    hat: (p) => p.part(0xb0662f, (m) => m.ellipse(10, 7.8, 5.8, 5).cut((k) => k.rect(0, 8, 24, 9)).rect(4, 7, 12, 2), { round: 2.6 }),
    item: (p) => {
      // Knüppel und Holzschild
      p.part(C.wood, (m) => m.line(20.4, 3.4, 19.4, 15, 4.4, 2), { round: 2 });
      p.dots(C.iron, 19, 3, 21, 5, 19, 7);
      p.part(0xb5773c, (m) => m.ellipse(17.6, 18, 5.2), { round: 2 });
      p.fill(C.woodDark, (m) => m.rect(15, 13, 1, 11).rect(19, 13, 1, 11), { clip: true });
      p.part(C.iron, (m) => m.ellipse(17.6, 18, 1.8), { round: 1.6 });
    },
  }),
  spearman: bust({
    cloth: C.red, hair: 0x5b3a24,
    chest: (p) => p.part(C.iron, (m) => m.rect(5, 18, 10, 6), { round: 2 }),
    hat: kettle(C.steel),
    behind: (p) => {
      p.part(C.wood, (m) => m.line(20, 6, 20, 24, 2), { round: 1.4 });
      p.part(C.steel, (m) => m.poly([20, 0.4], [23, 6], [20, 10], [17, 6]), { round: 1.8 });
      p.part(C.red, (m) => m.rect(18, 9, 4, 2), { round: 1 });
    },
    item: (p) => hand(p, 17),
  }),
  archer: bust({
    cloth: 0x3f7a3a, hat: (p) => hood(0x4a8f40)(p),
    chest: (p) => p.part(C.leather, (m) => m.line(4, 18, 14, 24, 2), { round: 1, edge: false, clip: true }),
    item: (p) => {
      p.fill(0xf4f3ee, (m) => m.line(18.5, 3, 18.5, 22, 0.9));
      p.part(C.wood, (m) => m.arc(12, 12.4, 10.6, 2, -58, 58), { round: 1.3 });
      p.part(C.woodLight, (m) => m.line(12, 18.4, 21, 18.4, 1.2), { round: 0.6 });
      p.part(C.steel, (m) => m.poly([20.4, 16], [23.8, 18.5], [20.4, 21]), { round: 1 });
      p.part(C.skin, (m) => m.ellipse(14, 19, 1.9), { round: 1.6 });
    },
  }),
  knight: (p) => {
    p.part(C.steel, (m) => m.poly([1, 24], [1.6, 20], [5, 17], [15, 17], [18.4, 20], [19, 24]), { round: 3 });
    p.part(C.navy, (m) => m.poly([6, 18], [14, 18], [15, 24], [5, 24]), { round: 2 });
    p.fill(C.gold, (m) => m.rect(9, 18, 2, 6).rect(7, 20, 6, 1), { clip: true });
    p.part(C.red, (m) => m.poly([9, 4], [7.6, 0.8], [13, 0.4], [18.6, 3.6], [19, 10], [16.6, 12], [15, 6]), { round: 2 });
    p.part(C.steel, (m) => m.ellipse(10, 9.6, 6.2, 6.6).poly([4, 9], [16, 9], [15.4, 15.6], [10, 19], [4.6, 15.6]), { round: 4 });
    p.fill(0x20162e, (m) => m.rect(5, 10, 10, 2).rect(9, 10, 1, 6));
    p.part(C.gold, (m) => m.rect(9, 3, 2, 7), { round: 1, edge: false });
    p.dots(0x3f4a62, 7, 14, 7, 16, 12, 14, 12, 16);
    p.part(C.steel, (m) => m.poly([20, 1.4], [21.8, 4], [21.8, 15], [18.2, 15], [18.2, 4]), { round: 1.6 });
    p.part(C.gold, (m) => m.rect(16, 15, 8, 2), { round: 1 });
    p.part(C.crimson, (m) => m.rect(19, 17, 2, 4), { round: 1 });
    p.part(C.gold, (m) => m.ellipse(20, 22, 1.6), { round: 1.4 });
  },
  battlemage: bust({
    cloth: 0x5a3aa8, skin: 0xe8c0a0, beard: 0xe6e6f2, eyes: 0x37d6ff,
    chest: (p) => p.fill(C.gold, (m) => m.rect(1, 22, 18, 1), { clip: true }),
    hat: (p) => {
      p.part(0x6b46c8, (m) => m.poly([4, 9], [6.6, 4.4], [12.6, 0.6], [15, 2], [13.6, 4], [16, 9]), { round: 2.6 });
      p.part(0x6b46c8, (m) => m.ellipse(10, 9, 8.4, 2), { round: 1.6 });
      p.fill(C.gold, (m) => m.rect(5, 7, 10, 1), { clip: true });
      p.dots(0xfff0a0, 9, 4, 11, 5);
    },
    item: (p) => {
      pole(p, 7, C.woodDark, 20.4);
      p.part(0x4fd6ff, (m) => m.ellipse(20.4, 5, 3), { round: 2.6 });
      glint(p, 19, 4, 2, 0xd8fbff);
      hand(p, 17, 20.4);
    },
  }),
};
