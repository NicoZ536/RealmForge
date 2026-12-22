import { KINGDOM_MAP } from '../../game/data/kingdoms';
import type { KingdomDef, KingdomId } from '../../game/types';
import type { Mask, Pix } from '../pixel';

type Symbol = KingdomDef['crest']['symbol'];
type Shape = (m: Mask) => void;

/** Wappenbilder auf einem Feld von 18×18 Pixeln (Ursprung 7,6 im 32er-Raster). */
const LION = [
  '......##...........',
  '.....#####....##...',
  '....#######..#..#..',
  '...#.######.....#..',
  '..#########....##..',
  '...########...##...',
  '....#######...#....',
  '.#..########..##...',
  '.#####.######..#...',
  '..###..#######.#...',
  '...#..#########....',
  '.##..##########....',
  '..#####..######....',
  '...###....######...',
  '.........###.###...',
  '........###...##...',
  '........##....##...',
  '......####..####...',
];
const around = (r: number, a: number): [number, number] => [16 + Math.cos(a) * r, 15.4 + Math.sin(a) * r];
const SYMBOLS: Record<Symbol, Shape> = {
  lion: (m) => { m.grid(7, 6, LION); },
  ship: (m) => {
    m.rect(16, 6, 1, 15);
    m.poly([15, 7], [15, 17], [8, 17], [10, 11]);
    m.poly([18, 9], [24, 17], [18, 17]);
    m.poly([6.4, 19], [25.6, 19], [22, 24], [10, 24]);
    m.poly([17, 4], [21, 5.6], [17, 7]);
  },
  thorn: (m) => {
    // Verschlungener Dornenzweig mit Rose.
    m.arc(16, 16.2, 6.8, 1.7, 0, 360);
    for (let i = 0; i < 5; i++) m.ellipse(16 + Math.cos(i * 1.2566 - 1.57) * 2.4, 16.2 + Math.sin(i * 1.2566 - 1.57) * 2.4, 1.9);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.35;
      m.line(16 + Math.cos(a) * 7, 16.2 + Math.sin(a) * 7, 16 + Math.cos(a + 0.22) * 9.8, 16.2 + Math.sin(a + 0.22) * 9.8, 1.8, 0.8);
    }
    m.cut((k) => k.rect(15, 15, 2, 2));
  },
  sun: (m) => {
    m.ellipse(16, 15.4, 4.6);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, b = 0.24;
      m.poly(around(5.6, a - b * 1.7), around(i % 2 === 0 ? 10.4 : 9.2, a), around(5.6, a + b * 1.7));
    }
  },
  snow: (m) => {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a);
      m.line(16 - dx * 9, 16 - dy * 9, 16 + dx * 9, 16 + dy * 9, 1.7);
      for (const s of [-1, 1]) for (const t of [-0.95, 0.95]) {
        const b = a + t;
        m.line(16 + dx * s * 5, 16 + dy * s * 5, 16 + dx * s * 5 + Math.cos(b) * s * 3.4, 16 + dy * s * 5 + Math.sin(b) * s * 3.4, 1.4);
      }
    }
    m.ellipse(16, 16, 2);
  },
};

const FALLBACK: Record<KingdomId, { bg: number; fg: number; symbol: Symbol }> = {
  aldermark: { bg: 0xb52f35, fg: 0xf6c744, symbol: 'lion' },
  veyra: { bg: 0x2269a8, fg: 0xf4f0e2, symbol: 'ship' },
  thornwall: { bg: 0x2f6b3c, fg: 0xf08aa0, symbol: 'thorn' },
  sunhold: { bg: 0xe08a24, fg: 0xfff0a8, symbol: 'sun' },
  frostgard: { bg: 0x3d5a94, fg: 0xe6f6ff, symbol: 'snow' },
};
const hex = (value: string, fallback: number): number => (/^#[0-9a-f]{6}$/i.test(value) ? parseInt(value.slice(1), 16) : fallback);

/** Schildumriss, um k Pixel nach innen versetzt. */
const outer = (k: number): [number, number][] => [
  [3 + k, 2.4 + k], [10, 3.4 + k], [16, 1.4 + k], [22, 3.4 + k], [29 - k, 2.4 + k], [29 - k, 17], [26.4 - k * 0.8, 23 - k * 0.4], [16, 31 - k * 1.3], [5.6 + k * 0.8, 23 - k * 0.4], [3 + k, 17],
];

/** Wappenschild 32×32; Farben kommen aus den Reichsdaten. */
export function paintCrest(p: Pix, id: KingdomId): void {
  const own = FALLBACK[id], data = (KINGDOM_MAP[id] as KingdomDef | undefined)?.crest;
  const bg = data ? hex(data.bg, own.bg) : own.bg, fg = data ? hex(data.fg, own.fg) : own.fg, symbol = data?.symbol ?? own.symbol;
  p.part(0xe9b03a, (m) => m.poly(...outer(0)), { round: 2 });
  p.part(bg, (m) => m.poly(...outer(2.3)), { round: 4, edge: true });
  // Zarte Damaszierung im Feld.
  p.fill(0xffffff, (m) => m.where((x, y) => (Math.floor(x) + Math.floor(y)) % 6 === 0 && (Math.floor(x) - Math.floor(y) + 60) % 6 === 0, 6, 5, 26, 27).cut((k) => k.where((x, y) => !insidePoly(outer(4), x, y))), { alpha: 0.16 });
  p.part(fg, SYMBOLS[symbol], { round: 1.8 });
  if (symbol === 'lion') p.dots(0x3a1420, 11, 9);
  if (symbol === 'sun') p.dots(0x8a3a12, 14, 14, 17, 14, 14, 17, 15, 18, 16, 18, 17, 17);
  p.dots(0xfff2c0, 5, 4, 26, 4);
}

function insidePoly(pts: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
