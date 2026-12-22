import type { IllustrationId } from '../../game/types';
import { type Pix, bayer, blend, noise, scaleColor, wave } from '../pixel';
import {
  H, W, branch, building, cloud, figure, fire, flecks, foreground, glow, hill, nature, peak, pineLine, rain, rays, sky, smoke, stars, sun, tower, vignette, wallSpan, water,
} from './kit';

type Scene = (p: Pix) => void;

/** Planwagen in Seitenansicht; (x,y) = Boden unter der Mitte. */
function wagon(p: Pix, x: number, y: number, s: number, canvas: number): void {
  p.fill(0x1a1030, (m) => m.ellipse(x, y, 15 * s, 2 * s), { alpha: 0.32 });
  p.part(canvas, (m) => m.ellipse(x, y - 11 * s, 11.5 * s, 9.5 * s).cut((k) => k.rect(0, y - 9 * s, W, 40)), { round: 5 * s });
  p.fill(scaleColor(canvas, 0.76), (m) => { for (const i of [-6, 0, 6]) m.arc(x + i * s, y - 9 * s, 9 * s, 1, i < 0 ? 200 : 255, i > 0 ? 340 : 285); }, { clip: true });
  p.part(0xa36a38, (m) => m.poly([x - 12.5 * s, y - 9.4 * s], [x + 12.5 * s, y - 9.4 * s], [x + 11 * s, y - 4 * s], [x - 11 * s, y - 4 * s]), { round: 1.6 });
  for (const wx of [-7, 7]) {
    p.part(0x6b4226, (m) => m.arc(x + wx * s, y - 3.8 * s, 3.5 * s, 1.7 * s), { round: 1 });
    p.fill(0x8f5f36, (m) => m.line(x + (wx - 3) * s, y - 3.8 * s, x + (wx + 3) * s, y - 3.8 * s, 1).line(x + wx * s, y - 6.8 * s, x + wx * s, y - 0.8 * s, 1));
  }
}
/** Lasttier in Seitenansicht, Blick nach rechts. */
function beast(p: Pix, x: number, y: number, s: number, tone: number, kind: 'horse' | 'camel' | 'ox', load?: number): void {
  p.fill(0x1a1030, (m) => m.ellipse(x, y, 10 * s, 1.6 * s), { alpha: 0.3 });
  const back = scaleColor(tone, 0.72);
  for (const [lx, c] of [[-5, back], [4.4, back], [-6.6, tone], [6, tone]] as const) p.part(c, (m) => m.line(x + lx * s, y - 7 * s, x + (lx + 0.3) * s, y - 0.8 * s, 1.9 * s, 1.5 * s), { round: 1 });
  p.part(tone, (m) => {
    m.ellipse(x, y - 9.4 * s, 8 * s, 4 * s);
    if (kind === 'camel') m.ellipse(x - 2.4 * s, y - 13 * s, 3 * s, 3.6 * s).ellipse(x + 3 * s, y - 12.8 * s, 2.6 * s, 3 * s).line(x + 6 * s, y - 9 * s, x + 10.6 * s, y - 10.6 * s, 3 * s).line(x + 10.4 * s, y - 10.4 * s, x + 11.4 * s, y - 17 * s, 2.6 * s).ellipse(x + 13 * s, y - 17.6 * s, 2.8 * s, 1.7 * s);
    if (kind === 'horse') m.line(x + 6 * s, y - 11 * s, x + 10.4 * s, y - 16.6 * s, 4.4 * s, 3 * s).ellipse(x + 12.4 * s, y - 16.6 * s, 3.2 * s, 1.9 * s).line(x + 10 * s, y - 18 * s, x + 10.4 * s, y - 20 * s, 1.4 * s);
    if (kind === 'ox') m.ellipse(x + 9.6 * s, y - 10.6 * s, 3.4 * s, 3 * s).ellipse(x + 12 * s, y - 9.6 * s, 1.8 * s, 1.6 * s);
  }, { round: 3 * s });
  p.part(back, (m) => m.line(x - 7.6 * s, y - 10.6 * s, x - 9.6 * s, y - 5 * s, 1.4 * s), { round: 1 });
  if (kind === 'horse') p.part(back, (m) => m.line(x + 5 * s, y - 13.6 * s, x + 9 * s, y - 18.6 * s, 1.8 * s), { round: 1, edge: false });
  if (kind === 'ox') p.fill(0xf3e9d2, (m) => m.line(x + 9 * s, y - 13 * s, x + 11.6 * s, y - 15 * s, 1.2 * s));
  p.set(x + (kind === 'ox' ? 11 : 12) * s, y - (kind === 'ox' ? 11.4 : 17.6) * s, 0x201428);
  if (load !== undefined) {
    p.part(load, (m) => m.poly([x - 5 * s, y - 14.6 * s], [x + 4.6 * s, y - 14.6 * s], [x + 5.6 * s, y - 7 * s], [x - 6 * s, y - 7 * s]), { round: 1.8 * s });
    p.fill(0xf5c04a, (m) => m.rect(x - 5.6 * s, y - 8.4 * s, 11 * s, 1).rect(x - 5 * s, y - 12.6 * s, 9.6 * s, 1), { clip: true });
  }
}
/** Segelschiff, Bug nach rechts; (x,y) = Wasserlinie Mitte. */
function galleon(p: Pix, x: number, y: number, s: number): void {
  const mast = (mx: number, h: number) => p.part(0x6b4226, (m) => m.rect(x + mx * s, y - h * s, 1.8 * s, h * s), { round: 1 });
  mast(-15, 38); mast(0, 50); mast(15, 40);
  const sail = (mx: number, top: number, w: number, h: number, stripe: boolean) => {
    p.part(0xf4ead0, (m) => m.poly([x + (mx - w / 2) * s, y - top * s], [x + (mx + w / 2) * s, y - top * s], [x + (mx + w / 2 + 3.4) * s, y - (top - h * 0.6) * s], [x + (mx + w / 2 + 1) * s, y - (top - h) * s], [x + (mx - w / 2 + 0.4) * s, y - (top - h) * s], [x + (mx - w / 2 + 2.4) * s, y - (top - h * 0.55) * s]), { round: 3.4 * s });
    if (stripe) p.fill(0xc83a40, (m) => m.rect(x + (mx - 1.4) * s, y - (top - 1.5) * s, 4 * s, (h - 3) * s), { clip: true });
    p.fill(0x6b4226, (m) => m.rect(x + (mx - w / 2 - 1) * s, y - (top + 0.6) * s, (w + 2) * s, 1.2 * s));
  };
  sail(-14, 34, 13, 11, false); sail(-14, 21, 15, 12, false);
  sail(16, 36, 13, 11, false); sail(16, 23, 15, 12, false);
  sail(1, 46, 15, 13, false); sail(1, 31, 19, 17, true);
  p.part(0xd8392f, (m) => m.poly([x + 1 * s, y - 55 * s], [x + 11 * s, y - 53 * s], [x + 1 * s, y - 50 * s]), { round: 1.4 });
  p.part(0x8f5530, (m) => m.poly([x - 27 * s, y - 14 * s], [x - 17 * s, y - 14 * s], [x - 15 * s, y - 8.4 * s], [x + 18 * s, y - 8.4 * s], [x + 31 * s, y - 13 * s], [x + 24 * s, y + 1.6 * s], [x - 22 * s, y + 1.6 * s]), { round: 3 * s });
  p.part(0x6b4226, (m) => m.line(x + 28 * s, y - 11.4 * s, x + 39 * s, y - 17 * s, 1.6 * s), { round: 1 });
  p.fill(0xf0b83c, (m) => m.path(1.2 * s, [x - 27 * s, y - 13 * s], [x - 17 * s, y - 13 * s], [x - 15 * s, y - 7.6 * s], [x + 18 * s, y - 7.6 * s], [x + 30 * s, y - 12 * s]), { clip: true });
  p.fill(0x4b2c20, (m) => { m.path(1, [x - 24 * s, y - 2.6 * s], [x + 25 * s, y - 2.6 * s]); for (let i = -12; i < 18; i += 6) m.rect(x + i * s, y - 5.6 * s, 2 * s, 2 * s); }, { clip: true });
  p.fill(0xffd76a, (m) => m.rect(x - 25 * s, y - 10.6 * s, 2, 2).rect(x - 21 * s, y - 10.6 * s, 2, 2));
}
/** Wirbelnde Garbenpuppe auf dem Stoppelfeld. */
function sheaf(p: Pix, x: number, y: number, s = 1): void {
  p.fill(0x3a2030, (m) => m.ellipse(x + 2, y, 5 * s, 1.3 * s), { alpha: 0.35 });
  p.part(0xf0bb42, (m) => m.poly([x - 4.6 * s, y], [x - 1.4 * s, y - 6 * s], [x - 4 * s, y - 11 * s], [x + 4 * s, y - 11 * s], [x + 1.4 * s, y - 6 * s], [x + 4.6 * s, y]), { round: 2 * s });
  p.fill(0xa86a24, (m) => m.rect(x - 1.8 * s, y - 6.6 * s, 3.6 * s, 1.4 * s));
}

const scythe = (q: Pix, x: number, y: number, s: number): void => {
  q.part(0x8a5a30, (m) => m.line(x - 3 * s, y + 7 * s, x + 2.6 * s, y - 9 * s, 1.3 * s), { round: 1 });
  q.part(0xdfe9f2, (m) => m.poly([x - 3.4 * s, y + 7.6 * s], [x - 12 * s, y + 6 * s], [x - 8 * s, y + 9.6 * s], [x - 2.6 * s, y + 9 * s]), { round: 1 });
};
/** Mittelpunkt einer Bodenscholle */
const cell = (cx: number, cy: number): [number, number] => [cx + (noise(cx, cy, 21) - 0.5) * 0.9, cy + (noise(cx, cy, 22) - 0.5) * 0.9];
const dagger = (q: Pix, x: number, y: number, s: number): void => { q.part(0xe4eefa, (m) => m.line(x, y, x + 2 * s, y - 6 * s, 1.5 * s, 0.7 * s), { round: 1 }); q.fill(0xd0a040, (m) => m.line(x - s, y - 0.6 * s, x + 1.6 * s, y, 1)); };

export const LAND_SCENES: Partial<Record<IllustrationId, Scene>> = {
  harvest: (p) => {
    sky(p, [[0, 0x6fa8d8], [22, 0xf3c98c], [50, 0xffb35c]]);
    sun(p, 128, 31, 8, 0xffe49a, 0xffb04a, 52);
    cloud(p, 40, 20, 46, 0xffe2c0, 2, 0.22);
    cloud(p, 92, 12, 30, 0xffe8cc, 5, 0.2);
    hill(p, 46, 0x9a9f64, { amp: 9, scale: 50, seed: 3 });
    const mid = hill(p, 52, 0x7f9a44, { amp: 7, scale: 46, seed: 6 });
    pineLine(p, mid, 0x4c6b3a, { seed: 2, from: 96, to: 176, size: 8, gap: 6 });
    building(p, 'mill', 1, 36, 62);
    // Kornfeld in Reihen
    for (let y = 56; y < H; y++) for (let x = 0; x < W; x++) {
      const edge = 60 - 5 * wave(x / 50, 8);
      if (y < edge) continue;
      const t = (y - 54) / 42, row = Math.floor(Math.sqrt(t) * 11 + wave(x / 26, 3) * 0.8), n = noise(x + row * 7, Math.floor(y / 2), 4);
      const c = blend(0xf2b63a, 0xa8661f, (Math.sqrt(t) * 11 + wave(x / 26, 3) * 0.8) % 1);
      p.set(x, y, n > 0.78 ? 0xffe28a : n < 0.16 ? scaleColor(c, 0.8) : c);
    }
    // Abgeernteter Weg
    p.fill((x, y) => (noise(x, y, 6) > 0.72 ? 0xb8803c : bayer(x, y) > 0.5 ? 0xd9a758 : 0xcf9a4c), (m) => m.poly([104, 58], [116, 58], [176, 84], [176, 96], [70, 96]));
    sheaf(p, 118, 72, 0.9); sheaf(p, 134, 78, 1.1); sheaf(p, 156, 90, 1.4);
    figure(p, 96, 90, { s: 1.75, cloth: 0x4f7fc4, hair: 0x7a4424, hat: 'straw', hatTone: 0xf0cc68, legs: 0x6b4a34, face: -1, left: [-3, 3.4], right: [0.4, 3.6], itemBack: scythe, walk: true });
    figure(p, 142, 75, { s: 1.1, cloth: 0xc8503c, hair: 0xb87a34, hat: 'kerchief', hatTone: 0xf4ead0, robe: true, face: -1, left: [-2.6, 2], right: [1, 3], itemBack: (q, x, y, s) => sheaf(q, x - s, y + 3 * s, 0.6 * s) });
    figure(p, 62, 74, { s: 1.05, cloth: 0x5f9a50, hair: 0x4a2c20, hat: 'straw', hatTone: 0xe6bf5c, face: 1, right: [3, 3] });
    // Halme im Vordergrund
    for (let x = 0; x < 62; x += 2) {
      const h = 13 + noise(x, 1, 7) * 9 - x * 0.12;
      p.fill(0xd9962c, (m) => m.line(x, H, x + 2, H - h, 1));
      p.fill(0xffd45a, (m) => m.ellipse(x + 2.4, H - h, 1.3, 3));
    }
    flecks(p, 26, [0xfff0b0, 0xffd878], [0, 30, W, 50], 11, 0.6);
    vignette(p, 0x4a1c28, 0.35);
  },

  drought: (p) => {
    sky(p, [[0, 0xe07a3c], [24, 0xf7b45a], [50, 0xffe09a]]);
    sun(p, 122, 20, 12, 0xfff3b8, 0xffd070, 74);
    peak(p, 26, 30, 52, 30, 0xc48a62, { haze: 0xf0b878, seed: 2 });
    peak(p, 64, 36, 52, 24, 0xc48a62, { haze: 0xf0b878, seed: 5 });
    hill(p, 53, 0xd99c58, { amp: 5, scale: 60, seed: 4, tufts: 0.02 });
    // Rissiger Boden mit perspektivischem Zellmuster
    for (let y = 52; y < H; y++) for (let x = 0; x < W; x++) {
      const depth = 34 / (y - 40), gx = (x - 88) * depth * 0.085, gy = depth * 5.2;
      let a = 9, b = 9, id = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const [px, py] = cell(Math.floor(gx) + i, Math.floor(gy) + j), d = Math.hypot(px + 0.5 - gx, py + 0.5 - gy);
        if (d < a) { b = a; a = d; id = noise(Math.floor(gx) + i, Math.floor(gy) + j, 5); } else if (d < b) b = d;
      }
      const crack = b - a;
      const c = crack < 0.1 ? 0x6b3524 : crack < 0.17 ? 0x9a5a34 : crack < 0.26 ? 0xf2c684 : blend(0xd69a58, 0xc0803f, id);
      p.set(x, y, blend(0xd99c58, c, Math.min(1, 0.12 + (y - 52) / 16)));
    }
    // Verdorrter Baum
    p.fill(0x7a3f28, (m) => m.ellipse(44, 80, 20, 2.4), { alpha: 0.4 });
    p.part(0x6e4c3c, (m) => m.poly([26, 80], [30, 66], [28, 50], [34, 50], [35, 62], [38, 80]).line(31, 54, 20, 38, 3.4, 1.2).line(32, 52, 38, 34, 3.4, 1.2).line(35, 44, 48, 34, 2, 1).line(24, 44, 12, 42, 1.8, 0.9).line(37, 38, 34, 24, 1.6, 0.8).line(21, 40, 20, 28, 1.6, 0.8).line(44, 37, 46, 26, 1.4, 0.8), { round: 2 });
    p.fill(0x2e2030, (m) => m.ellipse(48.4, 30, 2.6, 1.8).poly([46, 29], [42, 33], [46, 32]).rect(50, 27, 2, 2)); // Krähe
    p.dots(0xf0a030, 52, 28);
    building(p, 'well', 0, 124, 80);
    figure(p, 100, 86, { s: 1.75, cloth: 0xb0724a, hair: 0x5a3a28, hat: 'straw', hatTone: 0xe0ba60, legs: 0x5a4036, face: 1, left: [-1.6, 4], right: [2.6, 3.4], mood: 'grim', item: (q, x, y, s) => { q.part(0x8a5a34, (m) => m.poly([x - 2 * s, y + s], [x + 2.6 * s, y + s], [x + 2 * s, y + 5 * s], [x - 1.4 * s, y + 5 * s]), { round: s }); q.fill(0x3a2030, (m) => m.rect(x - 1.4 * s, y + s, 3.4 * s, 1)); } });
    // Tierschädel
    p.part(0xf6ead0, (m) => m.ellipse(152, 86, 5, 3.4).poly([154, 84], [163, 87], [162, 90], [154, 89]).line(149, 83, 144, 78, 1.8, 0.9).line(153, 83, 156, 77, 1.8, 0.9), { round: 2 });
    p.fill(0x4a2838, (m) => m.ellipse(153, 85.6, 1.5));
    for (const [x, y] of [[12, 90], [74, 93], [128, 92]] as const) p.fill(0x9a6a34, (m) => m.line(x, y, x - 3, y - 6, 1).line(x, y, x + 1, y - 8, 1).line(x, y, x + 4, y - 5, 1));
    vignette(p, 0x5a1c18, 0.4);
  },

  settlers: (p) => {
    sky(p, [[0, 0x7f9fd8], [20, 0xf0b9b0], [48, 0xffe0a8]]);
    sun(p, 142, 37, 7, 0xfff4c8, 0xffd080, 60);
    cloud(p, 38, 18, 52, 0xffe6d8, 3, 0.22); cloud(p, 104, 11, 30, 0xfff0e2, 6, 0.2);
    peak(p, 30, 24, 54, 34, 0x8791b8, { snow: 0.3, haze: 0xe8c0b8, seed: 3 });
    peak(p, 72, 32, 54, 28, 0x8c95b8, { snow: 0.22, haze: 0xe8c0b8, seed: 8 });
    const far = hill(p, 54, 0x86a860, { amp: 7, scale: 44, seed: 5 });
    pineLine(p, far, 0x4f7a52, { seed: 4, from: 0, to: 76, size: 9, gap: 5 });
    hill(p, 58, 0x7cb04a, { amp: 7, scale: 60, seed: 9 });
    building(p, 'tent', 0, 156, 90); building(p, 'hut', 0, 130, 79);
    smoke(p, 130, 42, 6, 0xfaf0ec, 0.5, 2, 0.6);
    // Weg ins Tal
    p.fill((x, y) => (noise(x, y, 3) > 0.8 ? 0xa8865a : bayer(x, y) > 0.55 ? 0xe0c492 : 0xd2b27c), (m) => m.poly([134, 80], [142, 82], [130, 89], [136, 96], [0, 96], [0, 86], [60, 82], [108, 80]));
    nature(p, 'oak', 1, 170, 74); nature(p, 'birch', 1, 8, 74);
    beast(p, 47, 89, 1, 0x9a6844, 'ox');
    wagon(p, 18, 90, 1.12, 0xf6ead0);
    p.fill(0x6b4226, (m) => m.line(32, 82, 42, 80, 1));
    figure(p, 74, 90, { s: 1.75, cloth: 0x3f7f5a, hair: 0x6b3f24, beard: 0x7a4a2a, hat: 'cap', hatTone: 0x9a4a30, legs: 0x5a4036, walk: true, right: [2.4, 3], left: [-2, 4], item: (q, x, y, s) => q.part(0x8a5a30, (m) => m.line(x, y - 8 * s, x, y + 7 * s, 1.3 * s), { round: 1 }) });
    figure(p, 94, 89, { s: 1.6, cloth: 0xc8564a, robe: true, hair: 0xb87430, face: 1, right: [1.6, 3], left: [-1, 3], belt: 0xf0d8a0, item: (q, x, y, s) => { q.part(0xf4e6cc, (m) => m.ellipse(x - 1.4 * s, y - 0.4 * s, 2.6 * s, 1.7 * s), { round: s }); q.part(0xf0bb8a, (m) => m.ellipse(x + 0.6 * s, y - 1.4 * s, 1.2 * s), { round: 1 }); } });
    figure(p, 110, 90, { s: 1.05, cloth: 0x4a7fd0, hair: 0xd8a040, legs: 0x6b4a34, walk: true, right: [3, -1], left: [-1.6, 3] });
    foreground(p, 0x3c5f34, 4, 7);
    vignette(p, 0x2c1c40, 0.32);
  },

  caravan: (p) => {
    sky(p, [[0, 0x5a3f86], [20, 0xd8637c], [40, 0xffa85c], [54, 0xffd58a]]);
    sun(p, 60, 40, 15, 0xffe6a0, 0xff9a4a, 80);
    stars(p, 18, 16, 5);
    for (const [x, w, h] of [[118, 26, 17], [146, 20, 12]] as const) { // ferne Pyramiden
      p.fill(0xd98a5c, (m) => m.poly([x, 54 - h], [x + w / 2, 54], [x - w / 2, 54]));
      p.fill(0xa85a58, (m) => m.poly([x, 54 - h], [x + w / 2, 54], [x + w * 0.12, 54]));
    }
    const dune = (base: number, amp: number, seed: number, lit: number, shade: number): void => {
      for (let x = 0; x < W; x++) {
        const f = (q: number): number => base - amp * (Math.sin(q / 23 + seed) * 0.5 + Math.sin(q / 11 + seed * 2.3) * 0.18 + 0.5), y0 = Math.round(f(x)), slope = Math.max(0, Math.min(1, 0.5 - (f(x + 2) - f(x - 2)) * 0.45));
        for (let y = y0; y < H; y++) {
          const t = (y - y0) / 30, dark = bayer(x, y) > slope + t * 0.9;
          const ripple = (y + Math.floor(wave(x / 12, seed) * 5)) % 5 === 0 && noise(x >> 1, y, seed) > 0.4;
          p.set(x, y, y === y0 ? blend(lit, 0xffffff, 0.35) : dark ? blend(shade, 0x5a2a5a, 0.15) : ripple ? blend(lit, shade, 0.5) : lit);
        }
      }
    };
    dune(57, 8, 1.2, 0xeaa35e, 0xb8655a);
    dune(70, 9, 3.4, 0xf0b266, 0xc06f52);
    nature(p, 'bush', 2, 160, 70);
    // Palmen
    for (const [x, y, h] of [[154, 74, 24], [165, 77, 18]] as const) {
      p.part(0x7a4a30, (m) => m.path(2, [x, y], [x + 2, y - h * 0.5], [x + 1, y - h]), { round: 1 });
      p.part(0x4a7a44, (m) => { for (const [dx, dy] of [[-10, 1], [-8, -5], [0, -7], [8, -5], [11, 1], [6, 6], [-6, 6]] as const) m.line(x + 1, y - h, x + 1 + dx, y - h + dy, 2.6, 1); }, { round: 1.2 });
    }
    dune(86, 7, 5.6, 0xf6c27a, 0xc47a54);
    beast(p, 26, 84, 1, 0xc8915a, 'camel', 0x9a3f6a);
    beast(p, 62, 86, 1.12, 0xd09a62, 'camel', 0x2f7f8a);
    beast(p, 104, 88, 1.25, 0xd8a468, 'camel', 0xc23f3a);
    p.fill(0x6b3f30, (m) => m.line(40, 68, 54, 74, 0.9).line(78, 68, 94, 74, 0.9));
    figure(p, 134, 91, { s: 1.7, cloth: 0xf0e4cc, robe: true, skin: 0xb87a4e, beard: 0x3a2420, hat: 'turban', hatTone: 0x3a78c0, belt: 0xc83a40, right: [2.6, 2.6], item: (q, x, y, s) => q.part(0x8a5a30, (m) => m.line(x, y - 9 * s, x, y + 7 * s, 1.3 * s), { round: 1 }) });
    flecks(p, 40, [0xffe0a0, 0xffc880], [0, 58, W, 36], 4, 0.6);
    vignette(p, 0x35123c, 0.45);
  },

  storm: (p) => {
    sky(p, [[0, 0x1f2340], [30, 0x3d4668], [56, 0x74809a]]);
    for (const [x, y, w, c, s] of [[20, 20, 74, 0x3a4060, 1], [84, 15, 90, 0x474e70, 2], [152, 22, 70, 0x363b5a, 3], [58, 28, 58, 0x565e80, 6], [120, 30, 50, 0x5a6284, 8]] as const) cloud(p, x, y, w, c, s, 0.5);
    glow(p, 116, 34, 60, 0xbcd0ff, 0.55);
    const bolt = [[112, 16], [106, 29], [113, 30], [103, 44], [109, 45], [98, 62]] as const;
    p.fill(0x9ab8ff, (m) => m.path(3.4, ...bolt), { alpha: 0.5 });
    p.fill(0xfdfdff, (m) => m.path(1.4, ...bolt).path(0.9, [106, 29], [96, 36], [98, 41]).path(0.9, [103, 44], [93, 50]));
    const back = hill(p, 60, 0x3f5a50, { amp: 9, scale: 42, seed: 7, rim: 0.1 });
    pineLine(p, back, 0x24403e, { seed: 6, from: 0, to: W, size: 9, gap: 6 });
    hill(p, 72, 0x4a6a48, { amp: 6, scale: 54, seed: 2, rim: 0.1 });
    building(p, 'woodhouse', 1, 58, 82, { lit: 1 });
    building(p, 'hut', 1, 24, 88, { lit: 1 });
    // Vom Sturm gebeugte Bäume
    const bent = (x: number, y: number, s: number): void => {
      p.part(0x4a3230, (m) => m.path(2.6 * s, [x, y], [x + 1 * s, y - 9 * s], [x - 5 * s, y - 19 * s]).line(x + 1, y - 9 * s, x - 8 * s, y - 13 * s, 1.6 * s), { round: 1.4 });
      p.part(0x3d6a44, (m) => m.ellipse(x - 9 * s, y - 21 * s, 8 * s, 5 * s).ellipse(x - 15 * s, y - 17 * s, 7 * s, 3.6 * s).ellipse(x - 3 * s, y - 24 * s, 5 * s, 4 * s).ellipse(x - 21 * s, y - 14 * s, 4 * s, 2 * s), { round: 3, dither: true });
      flecks(p, 14 * s, [0x6a9a50, 0x4f7f48], [x - 48 * s, y - 30 * s, 36 * s, 22 * s], Math.round(x), 1);
    };
    bent(122, 80, 1); bent(160, 88, 1.35);
    // Fliegende Schindeln
    p.fill(0xb5663a, (m) => m.poly([34, 40], [38, 39], [39, 42], [35, 43]).poly([22, 46], [25, 44], [27, 47], [24, 48]).poly([44, 48], [47, 47], [47, 50]));
    figure(p, 92, 89, { s: 1.55, cloth: 0x7a4a5a, cape: 0x3a5a8a, hat: 'hood', hatTone: 0x3a5a8a, legs: 0x3a3040, face: 1, walk: true, left: [-0.4, 1], right: [3.4, 0], mood: 'grim', item: (q, x, y, s) => { q.fill(0x2a2030, (m) => m.rect(x, y, 1, 3 * s)); q.part(0xffc85a, (m) => m.rect(x - s, y + 2.4 * s, 2.6 * s, 3 * s), { round: 1 }); } });
    glow(p, 98, 74, 17, 0xffb04a, 0.6);
    p.fill(0x6f88a8, (m) => m.ellipse(120, 92, 16, 1.8).ellipse(60, 94, 12, 1.4), { alpha: 0.75 });
    rain(p, 330, 0xc4d6f4, 3, 0.62, 8, 0.6);
    vignette(p, 0x0c0c22, 0.5);
  },

  discovery: (p) => {
    sky(p, [[0, 0x4f8fd0], [28, 0x9fd0e8], [52, 0xfbeec4]]);
    sun(p, 108, 20, 7, 0xfffbe0, 0xfff0b0, 58);
    cloud(p, 30, 24, 40, 0xffffff, 4, 0.2); cloud(p, 156, 16, 40, 0xffffff, 7, 0.2);
    peak(p, 138, 16, 58, 40, 0x7f8fb4, { snow: 0.34, haze: 0xc8dcdc, seed: 4 });
    peak(p, 174, 26, 58, 34, 0x8494b4, { snow: 0.26, haze: 0xc8dcdc, seed: 9 });
    peak(p, 84, 30, 58, 30, 0x8fa0bc, { snow: 0.24, haze: 0xd8e4d8, seed: 6 });
    const far = hill(p, 60, 0x7fb07a, { amp: 7, scale: 40, seed: 2 });
    pineLine(p, far, 0x4f8a66, { seed: 9, from: 60, to: W, size: 8, gap: 5 });
    // Verfallener Tempel im Tal
    const stone = 0xe6dcc0;
    p.part(scaleColor(stone, 0.9), (m) => m.rect(104, 62, 48, 5).rect(107, 58, 42, 5), { round: 1 });
    for (const [x, h] of [[110, 20], [118, 20], [126, 20], [134, 13], [143, 18]] as const) p.part(stone, (m) => m.rect(x, 59 - h, 4, h).rect(x - 1, 58 - h, 6, 2), { round: 2 });
    p.part(stone, (m) => m.poly([106, 39], [133, 39], [131, 35], [119, 29]), { round: 1.6 });
    p.part(0x6fa05a, (m) => m.line(111, 40, 112, 48, 1.6).line(126, 38, 128, 46, 1.4).ellipse(136, 47, 3, 1.6), { round: 1 });
    glow(p, 122, 52, 24, 0xffe88a, 0.6);
    // Wasserfall und Fluss
    p.fill((x, y) => (noise(x, y >> 2, 3) > 0.5 ? 0xffffff : 0xb4e4f4), (m) => m.rect(157, 44, 4, 22));
    hill(p, 76, 0x6aa850, { amp: 7, scale: 56, seed: 11 });
    p.fill((x, y) => (noise(x >> 1, y, 3) > 0.7 ? 0xd8f4fc : 0x5fb4dc), (m) => m.poly([160, 66], [171, 66], [152, 76], [140, 84], [132, 96], [104, 96], [122, 82], [146, 73]));
    nature(p, 'pine', 0, 86, 82); nature(p, 'oak', 2, 166, 90); nature(p, 'pine', 3, 74, 88); nature(p, 'flowers', 1, 90, 92); nature(p, 'bush', 1, 150, 92);
    rays(p, 108, 20, 0xfff6c8, [1.2, 1.55, 1.95, 2.35], 0.05, 90, 0.16);
    // Felskanzel mit Kundschaftern
    p.part(0x8f8a92, (m) => m.poly([0, 62], [20, 58], [50, 60], [68, 63], [62, 70], [50, 78], [44, 96], [0, 96]), { round: 5, dither: true });
    p.part(0x74ac4a, (m) => m.poly([0, 59], [20, 56], [50, 58], [69, 62], [60, 65], [44, 64], [30, 67], [14, 64], [0, 68]), { round: 1.6 });
    p.fill(0x625e72, (m) => m.path(1, [12, 74], [20, 80], [18, 90]).path(1, [38, 70], [34, 80], [38, 88]), { clip: true });
    figure(p, 48, 62, { s: 1.75, cloth: 0xa8493a, cape: 0x2f6f5a, hat: 'feather', hatTone: 0x3f7a5a, hair: 0x7a4424, legs: 0x5a4036, face: 1, right: [4.6, -0.6], left: [-1.6, 3.4], belt: 0xe8b84a });
    figure(p, 22, 60, { s: 1.55, cloth: 0x5a7ab8, hair: 0xd8a04a, hat: 'cap', hatTone: 0xb0703a, legs: 0x4a3a40, face: 1, left: [0.6, 3], right: [2.2, 3], item: (q, x, y, s) => { q.part(0xf4e2b0, (m) => m.poly([x - 4 * s, y - 2 * s], [x + 2 * s, y - 3 * s], [x + 2.4 * s, y + 2 * s], [x - 3.6 * s, y + 3 * s]), { round: 1 }); q.fill(0xc8503c, (m) => m.path(1, [x - 2.6 * s, y + s], [x - s, y - 0.4 * s], [x + s, y - s]), { clip: true }); } });
    branch(p, false, 0x3f7a3c, 5, 34);
    vignette(p, 0x1c2a48, 0.3);
  },

  comet: (p) => {
    sky(p, [[0, 0x0e1030], [34, 0x252a66], [58, 0x5a4a92], [66, 0x8a68a4]]);
    stars(p, 150, 60, 7);
    for (let i = 0; i < 220; i++) { // Milchstraße
      const t = noise(i, 1, 31), x = t * W, y = 46 - t * 34 + (noise(i, 2, 31) - 0.5) * 16;
      p.set(x, y, 0xb0b4f0, 0.35);
    }
    // Komet mit zweigeteiltem Schweif
    const hx = 62, hy = 38;
    for (let y = 0; y < 60; y++) for (let x = 40; x < W; x++) {
      const u = (x - hx) * 0.93 - (y - hy) * 0.38, v = (x - hx) * 0.38 + (y - hy) * 0.93;
      if (u < 0) continue;
      const width = 3 + u * 0.13, d = Math.abs(v + Math.sin(u / 17) * 1.2) / width, d2 = Math.abs(v + 3 + u * 0.09) / (1.6 + u * 0.05), fade = Math.max(0, 1 - u / 124);
      const a = Math.max((1 - d) * fade, (1 - d2) * fade * 0.8), q = Math.floor(a * 6 + bayer(x, y)) / 6;
      if (q > 0) p.set(x, y, d < 0.35 ? 0xeafcff : d2 < d ? 0x8fa4ff : 0x7fdcff, Math.min(0.92, q));
    }
    glow(p, hx, hy, 34, 0x8fe0ff, 0.95);
    p.fill(0xbff2ff, (m) => m.ellipse(hx, hy, 5.4));
    p.fill(0xffffff, (m) => m.ellipse(hx - 0.6, hy, 3.6));
    peak(p, 24, 50, 74, 32, 0x3a3f78, { haze: 0x5a5090, seed: 3 }); peak(p, 152, 46, 74, 38, 0x3a3f78, { haze: 0x5a5090, seed: 5, snow: 0.2 });
    const h = hill(p, 74, 0x2c4a5e, { amp: 6, scale: 46, seed: 4, rim: 0.12 });
    pineLine(p, h, 0x1c3148, { seed: 8, from: 60, to: 120, size: 8, gap: 5 });
    hill(p, 86, 0x25464c, { amp: 9, scale: 50, seed: 8, rim: 0.14 });
    building(p, 'observatory', 1, 138, 90, { tint: 0x1c2458, amount: 0.42, lit: 1 });
    const night = { tint: 0x222a66, amount: 0.26 };
    figure(p, 58, 90, { s: 1.65, cloth: 0x5a4fb0, robe: true, beard: 0xe8e8f4, hat: 'wizard', hatTone: 0x5a4fb0, face: 1, right: [4, -2.4], left: [-1.4, 4], ...night });
    figure(p, 80, 90, { s: 1.6, cloth: 0xa84a50, hair: 0x5a3a2a, legs: 0x4a3a44, face: -1, left: [-3.6, -2], right: [1.4, 4], ...night });
    figure(p, 36, 92, { s: 1.05, cloth: 0xd09a3a, hair: 0x8a5a30, legs: 0x4a3a44, face: 1, right: [2.6, -3], left: [-2, 3.6], ...night });
    foreground(p, 0x10203a, 6, 8);
    vignette(p, 0x050512, 0.45);
  },

  ship: (p) => {
    sky(p, [[0, 0x3f7fc4], [26, 0x9fd4ec], [54, 0xfdeec8]]);
    sun(p, 34, 28, 8, 0xfffbe0, 0xffe8a0, 56);
    cloud(p, 70, 20, 48, 0xffffff, 3, 0.22); cloud(p, 150, 13, 46, 0xffffff, 6, 0.22); cloud(p, 18, 47, 40, 0xfff6e4, 9, 0.18);
    peak(p, 160, 40, 56, 30, 0x86a0a8, { haze: 0xcfe0dc, seed: 4 });
    water(p, 55, H, 0x2f86bc, 0xe8fbff, 3, 40);
    // Leuchtturm auf der Klippe
    p.part(0x8f8a8a, (m) => m.poly([138, 66], [146, 54], [176, 50], [176, 70], [150, 71]), { round: 3 });
    p.part(0x74ac4a, (m) => m.poly([144, 56], [150, 52], [176, 48], [176, 53], [156, 56]), { round: 1.4 });
    p.part(0xf4f0e4, (m) => m.poly([155, 54], [157, 27], [164, 27], [166, 54]), { round: 3 });
    p.fill(0xd2453c, (m) => m.poly([156, 46], [156.6, 40], [164.8, 40], [165.4, 46]).rect(157, 29, 7, 4), { clip: true });
    p.part(0x46404e, (m) => m.rect(155, 25, 11, 2), { round: 0 }); p.fill(0xffe98a, (m) => m.rect(158, 20, 5, 5)); p.part(0xc23c38, (m) => m.poly([160.5, 14], [166, 20.4], [155, 20.4]), { round: 1.4 });
    glow(p, 160, 22, 20, 0xffe070, 0.7);
    galleon(p, 78, 76, 1.12);
    // Bugwelle und Brandung
    p.fill(0xf4fdff, (m) => { for (let i = 0; i < 46; i++) m.ellipse(48 + i * 1.55, 78 + Math.sin(i * 0.9) * 1, 1.7, 1.1); m.ellipse(110, 76, 4, 1.8).ellipse(114, 78, 5, 1.4); });
    p.fill(0x9fd8f0, (m) => { for (let i = 0; i < 20; i++) m.rect(44 + i * 4, 80 + (i % 3), 5, 1); });
    for (let k = 0; k < 3; k++) p.fill(k === 0 ? 0x2673a8 : 0x1f6298, (m) => m.where((x, y) => y > 86 + k * 4 + Math.sin(x / 7 + k * 2) * 1.6 && y < 88 + k * 4 + Math.sin(x / 7 + k * 2) * 1.2 + 1));
    p.fill(0xeafbff, (m) => { for (let i = 0; i < 14; i++) m.rect(noise(i, 1, 4) * W, 84 + noise(i, 2, 4) * 11, 4, 1); }, { alpha: 0.8 });
    const gull = (x: number, y: number, s: number): void => { p.fill(0x4a5a78, (m) => m.path(1.1, [x - 4 * s, y - 1.6 * s], [x - 1.6 * s, y - 2.6 * s], [x, y], [x + 1.6 * s, y - 2.6 * s], [x + 4 * s, y - 1.6 * s])); };
    gull(118, 26, 1.2); gull(130, 34, 0.9); gull(24, 14, 1); gull(108, 12, 0.8);
    vignette(p, 0x14244a, 0.3);
  },

  castle: (p) => {
    sky(p, [[0, 0x4a5ab0], [22, 0xc88ac0], [40, 0xffb58a], [58, 0xffe4ac]]);
    sun(p, 60, 48, 10, 0xfff6cc, 0xffc878, 84);
    cloud(p, 26, 22, 50, 0xffd8d0, 2, 0.24); cloud(p, 150, 16, 46, 0xffccd0, 5, 0.24); cloud(p, 160, 42, 40, 0xffe6d0, 8, 0.2);
    peak(p, 18, 34, 66, 34, 0x7a78ac, { haze: 0xe8b0a8, snow: 0.2, seed: 2 }); peak(p, 166, 30, 66, 38, 0x7a78ac, { haze: 0xe8b0a8, snow: 0.24, seed: 7 });
    const far = hill(p, 66, 0x7a9a68, { amp: 6, scale: 40, seed: 5 });
    pineLine(p, far, 0x4c7058, { seed: 3, from: 0, to: 60, size: 8, gap: 5 }); pineLine(p, far, 0x4c7058, { seed: 5, from: 136, to: W, size: 8, gap: 5 });
    // Burgfels
    p.part(0x86808e, (m) => m.poly([62, 80], [66, 66], [74, 58], [134, 56], [142, 64], [150, 80], [146, 96], [60, 96]), { round: 6, dither: true });
    p.fill(0x5f5a72, (m) => m.path(1.2, [76, 66], [80, 74], [76, 86]).path(1.2, [104, 70], [108, 80]).path(1.2, [132, 64], [128, 76], [134, 88]), { clip: true });
    p.part(0x74a84e, (m) => m.poly([68, 62], [80, 57], [132, 55], [144, 63], [128, 60], [110, 62], [92, 60], [78, 64]), { round: 1.4 });
    const wall = 0xd8d0cc, roof = 0x3f66b8;
    tower(p, 91, 50, 9, 24, wall, roof, { windows: 1 }); tower(p, 122, 50, 9, 28, wall, roof, { windows: 2 });
    tower(p, 106, 52, 14, 36, wall, roof, { flag: 0xe0453c, windows: 2 });
    p.part(wall, (m) => m.rect(94, 34, 25, 22), { round: 1 });
    p.part(roof, (m) => m.poly([92, 35], [96, 27], [117, 27], [121, 35]), { round: 2 });
    for (const x of [98, 104, 110, 115]) { p.fill(0x3a2838, (m) => m.rect(x - 1, 39, 3, 6)); p.fill(0xffd76a, (m) => m.rect(x, 40, 1, 4)); }
    wallSpan(p, 76, 62, 62, 13, 0xcac2c2);
    tower(p, 77, 64, 10, 21, wall, roof, { flag: 0xf2c14a, windows: 1 }); tower(p, 138, 64, 10, 22, wall, roof, { flag: 0xf2c14a, windows: 1 });
    p.part(0xbab2b8, (m) => m.rect(99, 45, 17, 18), { round: 1 });
    p.fill(0xe8e0d8, (m) => { for (let x = 99; x < 116; x += 4) m.rect(x, 43, 2, 3); });
    p.fill(0x3a2430, (m) => m.ellipse(107.5, 55, 4.4, 4.6).rect(103, 55, 9, 8)); p.fill(0x8a5a34, (m) => { for (let x = 104; x < 112; x += 2) m.rect(x, 56, 1, 7); });
    // Zugbrücke und Weg
    p.part(0xa06c3c, (m) => m.poly([102, 63], [113, 63], [108, 74], [92, 74]), { round: 1 });
    p.fill(0x6b4226, (m) => m.rect(96, 66, 16, 1).rect(94, 69, 16, 1).rect(92, 72, 16, 1), { clip: true });
    p.fill((x, y) => (noise(x, y, 3) > 0.78 ? 0xb8946a : 0xe2c698), (m) => m.poly([92, 74], [108, 74], [92, 82], [66, 88], [58, 96], [24, 96], [44, 85], [78, 79]));
    const near = hill(p, 92, 0x5f9a48, { amp: 7, scale: 34, seed: 12, bottom: H });
    p.fill((x, y) => (noise(x, y, 3) > 0.78 ? 0xb8946a : 0xdcbe90), (m) => m.poly([70, 85], [80, 84], [62, 96], [26, 96]));
    nature(p, 'pine', 0, 14, near(14) + 4); nature(p, 'pine', 2, 28, near(28) + 6); nature(p, 'oak', 1, 160, 90); nature(p, 'pine', 3, 146, 92); nature(p, 'bush', 1, 118, 94);
    figure(p, 60, 91, { s: 1.05, cloth: 0xc23a40, cape: 0xf0c04a, hat: 'helm', hatTone: 0xc8d4e4, legs: 0x4a4a68, walk: true, right: [2.6, 1], item: (q, x, y, s) => q.part(0xe8b84a, (m) => m.line(x, y - 10 * s, x, y + 6 * s, 1.1 * s), { round: 1 }) });
    figure(p, 48, 94, { s: 1.05, cloth: 0x3a62b0, hat: 'helm', hatTone: 0xc8d4e4, legs: 0x4a4a68, walk: true });
    const birds = (x: number, y: number): void => { p.fill(0x4a3a68, (m) => m.path(1, [x - 3, y - 1], [x - 1, y - 2], [x, y], [x + 1, y - 2], [x + 3, y - 1])); };
    birds(52, 18); birds(60, 23); birds(44, 26); birds(134, 12);
    vignette(p, 0x2a1440, 0.34);
  },

  bandits: (p) => {
    sky(p, [[0, 0x1c2348], [34, 0x3f3f78], [60, 0x8a5a78]]);
    stars(p, 40, 34, 3);
    p.fill(0xf0ecd8, (m) => m.ellipse(99, 21, 7)); glow(p, 99, 21, 34, 0x9fb0ff, 0.6);
    // Tiefer Wald: gestaffelte Stämme
    const trunks = (tone: number, n: number, w: number, base: number, seed: number): void => {
      for (let i = 0; i < n; i++) {
        const x = ((i + noise(i, 1, seed) * 0.8) / n) * W, k = w * (0.7 + noise(i, 2, seed) * 0.6);
        if (Math.abs(x - 98) < 16 + w * 2) continue;
        p.fill((px) => (px < x ? blend(tone, 0xa8b4e8, 0.16) : tone), (m) => m.poly([x - k / 2, 0], [x + k / 2, 0], [x + k * 0.6, base - 4], [x + k, base], [x - k, base], [x - k * 0.6, base - 4]).line(x, 22 + i * 2, x + k * 2.4, 12 + i * 2, k * 0.36, 1));
      }
    };
    trunks(0x343a68, 15, 4, 58, 3);
    for (let i = 0; i < 90; i++) p.fill(i % 2 ? 0x232c54 : 0x2a3560, (m) => m.ellipse(noise(i, 1, 9) * W, noise(i, 2, 9) * 18 * (0.5 + Math.abs(noise(i, 1, 9) - 0.56) * 2.4), 6, 3.4));
    hill(p, 62, 0x33505a, { amp: 4, scale: 50, seed: 6, rim: 0.1 });
    p.fill((x, y) => (noise(x, y, 3) > 0.8 ? 0x4f4660 : bayer(x, y) > 0.5 ? 0x80708a : 0x74647e), (m) => m.poly([94, 58], [104, 58], [136, 96], [46, 96]));
    trunks(0x232748, 9, 8, 74, 8);
    for (const [x, y, v] of [[20, 78, 0], [162, 78, 2], [146, 70, 1]] as const) nature(p, 'bush', v, x, y, { tint: 0x1c2450, amount: 0.5 });
    // Laterne am Wegesrand
    const night = { tint: 0x1f2456, amount: 0.16 };
    figure(p, 62, 82, { s: 1.55, cloth: 0x6a5040, cape: 0x3f4a3c, hat: 'hood', hatTone: 0x4a5a44, legs: 0x3a3040, face: 1, right: [3, 1.6], left: [-1.6, 3.4], belt: 0xa8783c, mood: 'grim', item: (q, x, y, s) => { q.part(0x8a5a30, (m) => m.arc(x - 3 * s, y, 5.4 * s, 1.2 * s, -58, 58), { round: 1 }); q.fill(0xf0f0f0, (m) => m.line(x - 0.4 * s, y - 4.6 * s, x - 0.4 * s, y + 4.6 * s, 0.8)); }, ...night });
    figure(p, 140, 84, { s: 1.65, cloth: 0x5a3f4a, cape: 0x4a2f3a, hat: 'hood', hatTone: 0x5a3440, legs: 0x3a3040, face: -1, left: [-2.6, 3], right: [2, 0], mood: 'grim', itemBack: (q, x, y, s) => { q.part(0x8a6a48, (m) => m.line(x, y + 2 * s, x - 2 * s, y - 8 * s, 1.4 * s, 2.8 * s), { round: 1 }); }, ...night });
    figure(p, 101, 92, { s: 2.15, cloth: 0x7a2f38, cape: 0x2f2a44, hat: 'hood', hatTone: 0x3a3454, legs: 0x33304a, face: 0, right: [3.4, 1.8], left: [-3.4, 1.8], belt: 0xd0a040, mood: 'grim', item: dagger, itemBack: (q, x, y, s) => { q.part(0xe4eefa, (m) => m.line(x, y, x - 2 * s, y - 6 * s, 1.5 * s, 0.7 * s), { round: 1 }); q.fill(0xd0a040, (m) => m.line(x + s, y - 0.6 * s, x - 1.6 * s, y, 1)); }, ...night });
    // Augen im Dickicht
    for (const [x, y] of [[24, 56], [40, 62], [160, 58], [170, 68], [12, 70]] as const) p.dots(0xffd84a, x, y, x + 3, y);
    foreground(p, 0x0f1430, 2, 10);
    branch(p, true, 0x18204a, 4, 40);
    vignette(p, 0x06061a, 0.5);
  },

  festival: (p) => {
    sky(p, [[0, 0x141640], [36, 0x3a2f78], [62, 0x8a4a88]]);
    stars(p, 60, 40, 9);
    const burst = (x: number, y: number, r: number, c: number, c2: number): void => {
      glow(p, x, y, r * 1.8, c, 0.6);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        for (let k = 3; k < r; k += 2) p.set(x + Math.cos(a) * k, y + Math.sin(a) * k + (k * k) / 90, k > r * 0.7 ? c2 : c, k > r * 0.8 ? 0.7 : 1);
        p.set(x + Math.cos(a) * r, y + Math.sin(a) * r + (r * r) / 90, 0xffffff);
      }
    };
    burst(36, 18, 15, 0xff6a7a, 0xffd0a0); burst(98, 14, 12, 0x6ad8ff, 0xe0ffff); burst(146, 21, 16, 0xffc84a, 0xfff2c0);
    hill(p, 62, 0x3f4a78, { amp: 7, scale: 44, seed: 5, rim: 0.12 });
    const dusk = { tint: 0x3a2a68, amount: 0.24, lit: 1 };
    building(p, 'woodhouse', 1, 18, 70, dusk); building(p, 'burgherhouse', 1, 58, 66, dusk); building(p, 'tavern', 1, 124, 68, dusk); building(p, 'stonehouse', 1, 164, 70, dusk);
    for (let y = 66; y < H; y++) for (let x = 0; x < W; x++) {
      const row = Math.floor((y - 66) / 4), n = noise(Math.floor((x + (row % 2) * 4) / 8), row, 4), top = 68 - 3 * wave(x / 30, 2);
      if (y >= top) p.set(x, y, (y - 66) % 4 === 3 || (x + (row % 2) * 4) % 8 === 7 ? 0x5a4668 : blend(0x8a7088, 0x9f8492, n));
    }
    // Lichterketten
    const garland = (x0: number, y0: number, x1: number, y1: number, sag: number): void => {
      const cols = [0xff5a5a, 0xffd04a, 0x5ad07a, 0x5ab4ff, 0xf07ae0], n = Math.round((x1 - x0) / 7);
      let px = x0, py = y0;
      for (let i = 1; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
        p.fill(0x2a1f3a, (m) => m.line(px, py, x, y, 0.8));
        const c = cols[i % 5]!;
        if (i < n) { glow(p, x, y + 2, 7, c, 0.6); p.fill(c, (m) => m.rect(Math.round(x) - 1, Math.round(y), 3, 3)); p.set(Math.round(x), Math.round(y) + 1, 0xffffff); }
        px = x; py = y;
      }
    };
    garland(-4, 22, 104, 26, 16); garland(74, 28, 182, 22, 18);
    fire(p, 88, 84, 1.35);
    figure(p, 48, 88, { s: 1.75, cloth: 0xd8455a, robe: true, hair: 0xc87a30, face: 1, left: [-3.4, -1.6], right: [3.4, -2], belt: 0xffd76a });
    figure(p, 66, 91, { s: 1.75, cloth: 0x3f8a5a, hair: 0x4a2c20, hat: 'feather', hatTone: 0xa83a4a, legs: 0x4a3a50, face: -1, walk: true, left: [-2.8, -1.6], right: [3, -3] });
    figure(p, 114, 91, { s: 1.75, cloth: 0xe0a83a, robe: true, hair: 0x6b3424, hat: 'kerchief', hatTone: 0xf4ead0, face: -1, left: [-3.4, -2.4], right: [3.2, -1] });
    figure(p, 136, 89, { s: 1.75, cloth: 0x4a6ac0, hair: 0x3a2420, hat: 'cap', hatTone: 0x2f8a7a, legs: 0x5a4036, face: -1, left: [-0.4, 2.6], right: [1.6, 2.4], item: (q, x, y, s) => { q.part(0xb5743c, (m) => m.ellipse(x - 1.4 * s, y + s, 2.8 * s, 2.4 * s).line(x, y, x + 5 * s, y - 4 * s, 1.3 * s), { round: s }); } });
    figure(p, 20, 91, { s: 1.6, cloth: 0x7a4aa8, hair: 0x2a2028, beard: 0x3a2420, legs: 0x3a3040, face: 1, right: [3, -1.6], item: (q, x, y, s) => { q.part(0xc08040, (m) => m.rect(x - s, y - 3 * s, 3 * s, 3.4 * s), { round: 1 }); q.fill(0xfff4d6, (m) => m.rect(x - s, y - 4 * s, 3 * s, 1.4 * s)); } });
    figure(p, 156, 92, { s: 1.05, cloth: 0x5ac0a0, hair: 0xd8a040, legs: 0x5a4036, face: -1, left: [-2.6, -3], right: [2.6, -3], walk: true });
    flecks(p, 70, [0xff6a7a, 0xffd04a, 0x6ad8ff, 0x8ae07a, 0xf0a0f0], [0, 26, W, 62], 8);
    glow(p, 88, 80, 74, 0xff9a3a, 0.3, 30);
    vignette(p, 0x0c0824, 0.42);
  },
};

export { beast };
