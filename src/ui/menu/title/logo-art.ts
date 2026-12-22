/** Schriftzug „REALMFORGE“ als geschmiedete Pixelbuchstaben mit Krone und Pergamentband. */
import { type Mask, Pix, bayer, blend, noise, type Point, type Ramp } from '../../../gfx/pixel';

export const LOGO_W = 186;
export const LOGO_H = 66;
/** Mitte des Bandes, auf dem der Untertitel steht (Kunstpixel). */
export const RIBBON_Y = 57;

const H = 27;
type Glyph = { w: number; draw: (m: Mask, x: number, y: number) => void };

/** Senkrechter Stamm mit ausgestellten Füßen. */
const stem = (m: Mask, x: number, y: number, w = 6): void => {
  m.rect(x, y, w, H).rect(x - 1, y, w + 2, 3).rect(x - 2, y, w + 4, 2).rect(x - 1, y + H - 3, w + 2, 3).rect(x - 2, y + H - 2, w + 4, 2);
};
const poly = (m: Mask, x: number, y: number, ...pts: Point[]): void => { m.poly(...pts.map(([a, b]): Point => [a + x, b + y])); };
/** Querbalken mit keilförmigem Ende. */
const arm = (m: Mask, x: number, y: number, len: number, up: number, down: number): void => {
  m.rect(x, y, len, 5);
  poly(m, x + len - 4, y, [0, 0], [4, -up], [4, 5 + down], [0, 5]);
};

const E: Glyph = { w: 16, draw: (m, x, y) => { stem(m, x + 2, y); arm(m, x + 7, y, 8, 0, 3); arm(m, x + 7, y + 11, 6, 2, 2); arm(m, x + 7, y + H - 5, 9, 3, 0); } };
const R: Glyph = {
  w: 19,
  draw: (m, x, y) => {
    m.ellipse(x + 9.5, y + 8, 8, 8).rect(x + 4, y, 6, 16).cut((k) => k.rect(x + 8, y + 5, 2, 6).ellipse(x + 9.5, y + 8, 2.8, 3));
    stem(m, x + 2, y);
    poly(m, x, y, [8, 14], [13, 13], [19, H], [12, H]);
    m.rect(x + 12, y + H - 2, 8, 2);
  },
};
const GLYPHS: Record<string, Glyph> = {
  R, E,
  A: {
    w: 19,
    draw: (m, x, y) => {
      poly(m, x, y, [8, 0], [13, 0], [20, H], [13, H], [9.5, 9], [6.5, H], [1, H]);
      m.rect(x + 6, y + 15, 9, 4).rect(x - 1, y + H - 2, 9, 2).rect(x + 12, y + H - 2, 9, 2).rect(x + 6, y, 8, 2);
    },
  },
  L: { w: 14, draw: (m, x, y) => { stem(m, x + 2, y); arm(m, x + 7, y + H - 5, 8, 5, 0); } },
  M: {
    w: 25,
    draw: (m, x, y) => {
      stem(m, x + 1, y, 5);
      stem(m, x + 19, y, 6);
      poly(m, x, y, [1, 0], [8, 0], [13, 12], [18, 0], [25, 0], [15, 22], [11, 22]);
    },
  },
  F: { w: 15, draw: (m, x, y) => { stem(m, x + 2, y); arm(m, x + 7, y, 8, 0, 4); arm(m, x + 7, y + 11, 6, 2, 2); } },
  O: { w: 18, draw: (m, x, y) => { m.ellipse(x + 9.5, y + H / 2, 9.5, H / 2 + 0.4).cut((k) => k.ellipse(x + 9.5, y + H / 2, 3.4, 7.6)); } },
  G: {
    w: 18,
    draw: (m, x, y) => {
      m.ellipse(x + 9.5, y + H / 2, 9.5, H / 2 + 0.4).cut((k) => { k.ellipse(x + 10, y + H / 2, 3.8, 7.8); k.rect(x + 12, y + 8, 9, 6); });
      m.rect(x + 13, y + 14, 6, 11).rect(x + 10, y + 13, 10, 3).rect(x + 15, y + 1, 3, 8);
    },
  },
};
const WORD = 'REALMFORGE';

const GOLD: Ramp = [0x5a2a18, 0x9a5418, 0xd08a22, 0xf2b838, 0xffdc6a, 0xfff6c4];

export function paintLogo(): Pix {
  const p = new Pix(LOGO_W, LOGO_H), y = 15;
  const width = [...WORD].reduce((s, c) => s + GLYPHS[c]!.w, 0);
  let x = Math.round((LOGO_W - width) / 2);
  const word = (m: Mask, dx = 0, dy = 0): void => {
    let at = x;
    for (const c of WORD) { GLYPHS[c]!.draw(m, at + dx, y + dy); at += GLYPHS[c]!.w; }
  };
  // Schwerer Sockel: dieselben Buchstaben nach unten gezogen und dunkel gefasst.
  const solid = p.mask((m) => { for (let d = 0; d <= 4; d++) word(m, 0, d); });
  p.fill(0x1c0f1c, (m) => m.where((px, py) => {
    const X = Math.floor(px), Y = Math.floor(py);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4 && solid.has(X + i, Y + j)) return true;
    return false;
  }));
  p.fill((px, py) => (noise(px >> 1, py, 2) > 0.7 ? 0x7a3a1c : 0x662e1a), (m) => { for (let d = 1; d <= 4; d++) word(m, 0, d); });
  const face = p.mask((m) => word(m));
  for (const c of WORD) {
    p.part(GOLD, (m) => GLYPHS[c]!.draw(m, x, y), { round: 2.6, edge: true });
    x += GLYPHS[c]!.w;
  }
  // Glanz oben, Glut unten: das Metall kommt frisch aus der Esse.
  for (let j = y; j < y + H; j++) for (let i = 0; i < LOGO_W; i++) {
    if (!face.has(i, j)) continue;
    const t = (j - y) / H, b = bayer(i, j);
    if (t > 0.52 + b * 0.4) p.set(i, j, blend(p.color(i, j), 0xe0561c, 0.42));
    else if (t < 0.26 - b * 0.2) p.set(i, j, blend(p.color(i, j), 0xffffff, 0.3));
  }
  crown(p, LOGO_W / 2, 13);
  ribbon(p);
  return p;
}

function crown(p: Pix, cx: number, by: number): void {
  p.fill(0x1c0f1c, (m) => m.poly([cx - 13, by + 2], [cx - 15, by - 11], [cx - 6, by - 7], [cx, by - 14], [cx + 6, by - 7], [cx + 15, by - 11], [cx + 13, by + 2]));
  p.part(GOLD, (m) => m.poly([cx - 10, by], [cx - 12, by - 8], [cx - 5, by - 4], [cx, by - 11], [cx + 5, by - 4], [cx + 12, by - 8], [cx + 10, by]), { round: 2, edge: false });
  p.fill(GOLD[2], (m) => m.rect(cx - 10, by - 2, 20, 1));
  for (const [dx, tone] of [[-6, 0x3f8ae0], [0, 0xd8344c], [6, 0x3f8ae0]] as const) p.fill(tone, (m) => m.rect(cx + dx - 1, by - 4, 2, 2)).set(cx + dx - 1, by - 4, 0xffffff, 0.7);
}

function ribbon(p: Pix): void {
  const cx = LOGO_W / 2, y = RIBBON_Y - 7, half = 56, dark: Ramp = [0x3a0f1c, 0x5a1624, 0x74202c, 0x8a2a34, 0xa03a40, 0xb85050], red: Ramp = [0x4a1220, 0x7a1f2c, 0xa02e38, 0xbe3c42, 0xd8584e, 0xee8a70];
  for (const s of [-1, 1]) {
    p.part(dark, (m) => m.poly([cx + s * (half - 8), y + 4], [cx + s * (half + 16), y + 4], [cx + s * (half + 10), y + 9.5], [cx + s * (half + 16), y + 15], [cx + s * (half - 8), y + 15]), { round: 1.6 });
    p.fill(0x3a0f1c, (m) => m.poly([cx + s * (half - 8), y + 12], [cx + s * half, y + 12], [cx + s * (half - 8), y + 15.5]));
  }
  p.part(red, (m) => m.rect(cx - half, y, half * 2, 13), { round: 2.4 });
  p.fill(0xf2c14a, (m) => m.rect(cx - half + 2, y + 1, half * 2 - 4, 1).rect(cx - half + 2, y + 11, half * 2 - 4, 1));
  p.outline();
}
