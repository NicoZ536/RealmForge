/** Selbst gezeichnete Pixelsymbole über den Gebäuden: Zustandsblasen, Stufenschild, Baubalken. */
import { context, createCanvas } from '../sprites';

const PAL: Readonly<Record<string, string>> = {
  k: '#2a2036', w: '#ffffff', c: '#fff6e0', C: '#e6d3ac', r: '#d9434a', R: '#a52c3a', g: '#5fb548', G: '#3a8a3c', y: '#ffd45c', Y: '#e09a2e',
  b: '#a8703e', B: '#74482a', s: '#c9c6cf', S: '#8d8a99', p: '#f2c39a', u: '#5b8fd6', U: '#3c62a6', v: '#a98be0', o: '#f08a3c',
};

const ICONS = {
  hammer: [
    '.kkkkkkk.',
    'kwssssssk',
    'ksssssSSk',
    'kSSSSSSSk',
    '.kkkbkkk.',
    '...kbk...',
    '...kbk...',
    '...kBk...',
    '...kkk...',
  ],
  hourglass: [
    'kkkkkkkkk',
    '.kbbbbbk.',
    '.kwyyywk.',
    '..kwywk..',
    '...kyk...',
    '..kwywk..',
    '.kwyyywk.',
    '.kbbbbbk.',
    'kkkkkkkkk',
  ],
  crate: [
    '.........',
    'kkkkkkkkk',
    'kC.....Ck',
    'k.C.r.C.k',
    'k...r...k',
    'k...r...k',
    'k.C...C.k',
    'kC..r..Ck',
    'kkkkkkkkk',
  ],
  worker: [
    '..kkkkk..',
    '.kyyyyyk.',
    'kkkkkkkkk',
    '.kpkpkpk.',
    '.kpppppk.',
    '..kpppk..',
    '.kuuuuuk.',
    'kuuUuUuuk',
    'kkkkkkkkk',
  ],
  full: [
    '..kkkkk..',
    '.kyYyYyk.',
    'kyyyyyyyk',
    'kkkkkkkkk',
    'kbbbkbbbk',
    'kbbkykbbk',
    'kbbbkbbbk',
    'kBBBBBBBk',
    'kkkkkkkkk',
  ],
  pause: [
    '.........',
    '.kkk.kkk.',
    '.kuk.kuk.',
    '.kuk.kuk.',
    '.kuk.kuk.',
    '.kUk.kUk.',
    '.kUk.kUk.',
    '.kkk.kkk.',
    '.........',
  ],
  idle: [
    'kkkkk....',
    'kvvvk....',
    '.kkvkkkk.',
    '.kvkkvvk.',
    'kvvvkkvk.',
    'kkkkkvkk.',
    '....kvvk.',
    '....kkkk.',
    '.........',
  ],
  up: [
    '....k....',
    '...kgk...',
    '..kgggk..',
    '.kgggggk.',
    'kkkgggkkk',
    '..kgggk..',
    '..kGGGk..',
    '..kkkkk..',
    '.........',
  ],
  star: [
    '....k....',
    '...kyk...',
    '.kkkykkk.',
    'kyyyyyyyk',
    '.kyyyyyk.',
    '..kyyyk..',
    '.kyyYyyk.',
    '.kYkkkYk.',
    '.kk...kk.',
  ],
} as const;
export type BadgeIcon = keyof typeof ICONS;

/** Ziffern 3×5. */
const GLYPHS: Readonly<Record<string, string>> = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  ':': '000010000010000', h: '100100111101101', m: '000000111111101', s: '000011010001110',
};

export function drawIcon(ctx: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, palette = PAL): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = palette[row[i]!];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  });
}

function drawDigits(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  for (let n = 0; n < text.length; n++) {
    const g = GLYPHS[text[n]!];
    if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + n * 4 + (i % 3), y + Math.floor(i / 3), 1, 1);
  }
}

export interface Badge { canvas: HTMLCanvasElement; width: number; height: number }

const cache = new Map<string, Badge>();
function make(key: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Badge {
  let b = cache.get(key);
  if (!b) {
    const canvas = createCanvas(width, height);
    draw(context(canvas));
    cache.set(key, (b = { canvas, width, height }));
  }
  return b;
}

/** Sprechblase mit Zustandssymbol; `tone` färbt den Rand. */
export function bubble(icon: BadgeIcon, tone: 'warn' | 'info' | 'work'): Badge {
  return make(`b|${icon}|${tone}`, 15, 18, (ctx) => {
    const edge = tone === 'warn' ? '#a52c3a' : tone === 'work' ? '#8a5a26' : '#3f3a5c';
    ctx.fillStyle = '#2a2036';
    ctx.fillRect(1, 0, 13, 15);
    ctx.fillRect(0, 1, 15, 13);
    ctx.fillRect(5, 15, 5, 1);
    ctx.fillRect(6, 16, 3, 1);
    ctx.fillRect(7, 17, 1, 1);
    ctx.fillStyle = edge;
    ctx.fillRect(1, 1, 13, 13);
    ctx.fillStyle = tone === 'warn' ? '#ffe9e0' : '#fff6e0';
    ctx.fillRect(2, 2, 11, 11);
    ctx.fillStyle = tone === 'warn' ? '#ffd0c4' : '#eadcbc';
    ctx.fillRect(2, 12, 11, 1);
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(6, 14, 3, 1);
    ctx.fillRect(7, 15, 1, 1);
    drawIcon(ctx, ICONS[icon], 3, 3);
  });
}

/** Stufenschild; optional mit Pfeil (Ausbau möglich) oder Stern (Höchststufe). */
export function levelPill(level: number, mark: 'up' | 'star' | null): Badge {
  const digits = String(level);
  const body = digits.length * 4 + 5;
  const width = body + (mark ? 8 : 0);
  return make(`l|${level}|${mark}`, width, 11, (ctx) => {
    const y = 1;
    ctx.fillStyle = '#2a2036';
    ctx.fillRect(1, y, body - 2, 9);
    ctx.fillRect(0, y + 1, body, 7);
    ctx.fillStyle = mark === 'star' ? '#d99a2b' : '#c9a36a';
    ctx.fillRect(1, y + 1, body - 2, 7);
    ctx.fillStyle = mark === 'star' ? '#7a3f1d' : '#4a3a5e';
    ctx.fillRect(2, y + 2, body - 4, 5);
    ctx.fillRect(1, y + 2, body - 2, 5);
    drawDigits(ctx, digits, 3, y + 2, '#fff2cf');
    if (mark) drawIcon(ctx, ICONS[mark], width - 9, 1);
  });
}

/** Restzeit kompakt: 42s, 3:20, 2h. */
export function timeText(seconds: number): string {
  const s = Math.ceil(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return `${Math.round(s / 3600)}h`;
}

export const BAR_WIDTH = 32;
/** Baubalken: wird direkt gezeichnet, da er sich ständig ändert. `k` = Gerätepixel je Symbolpixel. */
export function drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, progress: number, seconds: number, waiting: boolean): void {
  const r = (color: string, px: number, py: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + px * k, y + py * k, w * k, h * k);
  };
  r('#2a2036', 1, 0, BAR_WIDTH - 2, 7);
  r('#2a2036', 0, 1, BAR_WIDTH, 5);
  r('#5b4b6e', 1, 1, BAR_WIDTH - 2, 5);
  const fill = Math.round((BAR_WIDTH - 2) * Math.max(0, Math.min(1, progress)));
  if (fill > 0) {
    r(waiting ? '#9a94a8' : '#f0a63a', 1, 1, fill, 5);
    r(waiting ? '#b9b4c4' : '#ffd77a', 1, 1, fill, 1);
    r(waiting ? '#7d778c' : '#c97722', 1, 5, fill, 1);
  }
  if (waiting) return;
  const label = timeText(seconds);
  const width = label.length * 4 + 3;
  const badge = make(`t|${label.length}`, width, 9, (c) => {
    c.fillStyle = '#2a2036';
    c.fillRect(1, 0, width - 2, 9);
    c.fillRect(0, 1, width, 7);
  });
  const bx = x + Math.round((BAR_WIDTH - width) / 2) * k, by = y + 8 * k;
  ctx.drawImage(badge.canvas, bx, by, width * k, 9 * k);
  ctx.fillStyle = '#fff2cf';
  for (let n = 0; n < label.length; n++) {
    const g = GLYPHS[label[n]!];
    if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(bx + (2 + n * 4 + (i % 3)) * k, by + (2 + Math.floor(i / 3)) * k, k, k);
  }
}
