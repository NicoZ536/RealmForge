/** Landschaftsbilder der Regionen und Hofansichten der Nachbarreiche (176×96, reine Berechnung). */
import type { KingdomId, RegionId } from '../../game/types';
import {
  H, W, banner, branch, building, cloud, figure, flecks, foreground, fire, glow, hill, moon, nature, peak, pineLine, rays, releaseSprites, sky, stars, sun, tower, vignette, wallSpan, water,
} from '../../gfx/illustrations/kit';
import { Pix, bayer, blend, noise, scaleColor } from '../../gfx/pixel';

type Scene = (p: Pix) => void;

/** Weg vom vorderen Bildrand zum Horizont. */
function path(p: Pix, x0: number, x1: number, y0: number, tone = 0xdcbe90): void {
  p.fill((x, y) => (noise(x, y, 3) > 0.78 ? scaleColor(tone, 0.84) : tone), (m) => {
    for (let y = y0; y < H; y++) { const t = (y - y0) / (H - y0), c = x0 + (x1 - x0) * t ** 1.4 + Math.sin(t * 5) * 6; m.rect(c - 1 - t * 9, y, 2 + t * 18, 1); }
  });
}
function spike(p: Pix, x: number, y: number, h: number, w: number, tone: number, lean = 0): void {
  glow(p, x, y - h * 0.5, h * 0.9, tone, 0.34);
  p.fill(scaleColor(tone, 0.6), (m) => m.poly([x - w, y], [x + w, y], [x + w + lean, y - h * 0.8], [x + lean, y - h], [x - w + lean, y - h * 0.8]));
  p.fill(blend(tone, 0xffffff, 0.3), (m) => m.poly([x - w, y], [x + w * 0.2, y], [x + lean + w * 0.1, y - h], [x - w + lean, y - h * 0.8]));
  p.fill(0xffffff, (m) => m.line(x - w * 0.6 + lean * 0.9, y - h * 0.78, x - w * 0.6, y - 3, 1), { alpha: 0.8 });
}
function pillar(p: Pix, x: number, y: number, h: number, broken: boolean): void {
  const tone = 0xd8cfb8;
  p.part(tone, (m) => m.rect(x - 3, y - h, 7, h), { round: 3 });
  p.fill(scaleColor(tone, 0.8), (m) => m.rect(x - 1, y - h + 2, 1, h - 3).rect(x + 2, y - h + 2, 1, h - 3));
  p.part(tone, (m) => m.rect(x - 5, y - 3, 11, 3), { round: 1 });
  if (broken) p.fill(blend(tone, 0xffffff, 0.3), (m) => m.poly([x - 3, y - h], [x + 1, y - h - 3], [x + 4, y - h + 1]));
  else p.part(tone, (m) => m.rect(x - 5, y - h - 3, 11, 3), { round: 1 });
}

/** Dattelpalme; (x, y) = Fuß des Stamms. */
function palm(p: Pix, x: number, y: number, h: number, lean: number): void {
  p.part(0x9a6a3e, (m) => { for (let i = 0; i < 6; i++) { const t = i / 6, u = (i + 1) / 6; m.line(x + lean * t * t, y - h * t, x + lean * u * u, y - h * u, 3.4 - t * 1.4, 3 - t * 1.4); } }, { round: 1.6 });
  p.fill(0x6f4628, (m) => { for (let i = 1; i < h; i += 3) m.rect(x + lean * (i / h) ** 2 - 1, y - i, 3, 1); }, { clip: true });
  const tx = x + lean, ty = y - h;
  for (const [dx, dy, tone] of [[-13, 5, 0x3a7a42], [13, 6, 0x35703c], [-14, -3, 0x4f9a4a], [14, -2, 0x47904a], [-7, -9, 0x6fb552], [8, -9, 0x5fa64e], [-6, 10, 0x35703c], [7, 11, 0x35703c]] as const) {
    p.part(tone, (m) => m.line(tx, ty, tx + dx * 0.55, ty + dy * 0.4 - 2.4, 2.4, 3).line(tx + dx * 0.55, ty + dy * 0.4 - 2.4, tx + dx, ty + dy, 3, 1), { round: 1.4 });
  }
  p.part(0xc8763a, (m) => m.ellipse(tx - 1.6, ty + 2, 1.7).ellipse(tx + 1.8, ty + 2.4, 1.7), { round: 1.4 });
}
function cactus(p: Pix, x: number, y: number, h: number): void {
  p.part(0x4f8a4a, (m) => m.line(x, y, x, y - h, 5).path(3.2, [x - 1, y - h * 0.36], [x - 7, y - h * 0.4], [x - 7, y - h * 0.72]).path(3, [x + 1, y - h * 0.5], [x + 7, y - h * 0.54], [x + 7, y - h * 0.84]), { round: 2 });
  p.fill(0x8fc06a, (m) => { for (let i = 2; i < h; i += 3) m.rect(x - 1, y - i, 1, 1); }, { clip: true });
  p.part(0xf07a8a, (m) => m.ellipse(x, y - h - 2, 2), { round: 1.4 });
}
/** Handelsschiff, Bug nach rechts; (x, y) = Mitte der Wasserlinie. */
function vessel(p: Pix, x: number, y: number, stripe: number): void {
  p.fill(0x123a54, (m) => m.ellipse(x, y + 2, 24, 2.4), { alpha: 0.4 });
  p.part(0x6b4226, (m) => m.rect(x - 1, y - 42, 2, 38).rect(x + 13, y - 32, 1.8, 26), { round: 1 });
  p.part(0xf4ead0, (m) => m.poly([x - 13, y - 37], [x + 9, y - 37], [x + 13, y - 24], [x + 10, y - 12], [x - 14, y - 12], [x - 10, y - 24]), { round: 4 });
  p.fill(stripe, (m) => m.rect(x - 5, y - 36, 4, 23).rect(x + 3, y - 36, 4, 23), { clip: true });
  p.part(0xf4ead0, (m) => m.poly([x + 15, y - 31], [x + 24, y - 12], [x + 15, y - 12]), { round: 2.6 });
  p.part(stripe, (m) => m.poly([x + 1, y - 46], [x + 10, y - 43.6], [x + 1, y - 41]), { round: 1.4 });
  p.part(0x8f5530, (m) => m.poly([x - 23, y - 14], [x - 14, y - 14], [x - 12, y - 8], [x + 15, y - 8], [x + 25, y - 12], [x + 18, y + 2], [x - 17, y + 2]), { round: 3 });
  p.fill(0xf0b83c, (m) => m.path(1.3, [x - 23, y - 13], [x - 14, y - 13], [x - 12, y - 7.2], [x + 15, y - 7.2], [x + 24, y - 11]), { clip: true });
  p.fill(0x4b2c20, (m) => { m.path(1, [x - 20, y - 2], [x + 20, y - 2]); for (let i = -10; i < 15; i += 6) m.rect(x + i, y - 5, 2, 2); }, { clip: true });
}
function snowPine(p: Pix, x: number, y: number, h: number): void {
  p.fill(0x1c1c40, (m) => m.ellipse(x + 4, y, h * 0.3, 2), { alpha: 0.25 });
  p.part(0x5a3a28, (m) => m.rect(x - 1, y - 4, 3, 4), { round: 1 });
  for (let i = 3; i >= 0; i--) { const t = i / 4, top = y - h + t * h * 0.78, w = h * (0.12 + t * 0.26); p.part(0x3f6f70, (m) => m.poly([x + 0.5, top], [x + w + 1, top + h * 0.3], [x - w, top + h * 0.3]), { round: 2 }); p.fill(0xf6fbff, (m) => m.poly([x + 0.5, top], [x + w * 0.6, top + h * 0.15], [x, top + h * 0.12], [x - w * 0.8, top + h * 0.24])); }
}
/** Langhaus mit verschneitem Dach und Drachenköpfen; (x, y) = Bodenmitte. */
function longhall(p: Pix, x: number, y: number, k: number, roof: number): void {
  const w = 33 * k, h = 22 * k;
  p.part(0x8a5c3c, (m) => m.rect(x - w, y - h, w * 2, h), { round: 2 });
  p.fill(0x6b4630, (m) => { for (let i = x - w + 4; i < x + w; i += 6) m.rect(i, y - h, 1, h); });
  p.part(roof, (m) => m.poly([x - w - 8 * k, y - h + 2], [x - w + 6 * k, y - h * 2.3], [x + w - 6 * k, y - h * 2.3], [x + w + 8 * k, y - h + 2]), { round: 3 });
  p.fill(scaleColor(roof, 0.76), (m) => { for (let j = 5; j < h * 1.3; j += 5) { const t = j / (h * 1.3), e = w - 6 * k + t * 13 * k; m.rect(x - e, y - h * 2.3 + j, e * 2, 1); } });
  p.part(0xf4faff, (m) => m.poly([x - w + 2 * k, y - h * 1.92], [x - w + 6 * k, y - h * 2.36], [x + w - 6 * k, y - h * 2.36], [x + w - 2 * k, y - h * 1.92], [x + w * 0.5, y - h * 2.1], [x + w * 0.2, y - h * 1.88], [x - w * 0.2, y - h * 2.1], [x - w * 0.6, y - h * 1.88]), { round: 2 });
  p.part(0xc89a5a, (m) => m.line(x - w + 6 * k, y - h * 2.2, x - w - 2 * k, y - h * 2.8, 2.6 * k, 1.4).line(x + w - 6 * k, y - h * 2.2, x + w + 2 * k, y - h * 2.8, 2.6 * k, 1.4), { round: 1 });
  glow(p, x, y - 8 * k, 26 * k, 0xffa84a, 0.5);
  p.fill(0xffc86a, (m) => m.rect(x - 5 * k, y - 15 * k, 10 * k, 15 * k)); p.fill(0x8a4a2a, (m) => m.rect(x - 5 * k, y - 15 * k, 2, 15 * k).rect(x + 5 * k - 2, y - 15 * k, 2, 15 * k));
  for (const o of [-22, -14, 14, 22]) p.fill(0xffd76a, (m) => m.rect(x + o * k - 1.5, y - 15 * k, 3 * k + 0.5, 4 * k + 0.5));
}

const REGION_SCENES: Record<RegionId, Scene> = {
  green_valley: (p) => {
    sky(p, [[0, 0x5aa6e0], [40, 0xbfe6ec], [58, 0xfdf3cc]]); sun(p, 138, 20, 8, 0xfff8d0, 0xffe29a);
    cloud(p, 36, 22, 52, 0xffffff, 3, 0.2); cloud(p, 104, 14, 34, 0xffffff, 6, 0.2);
    const far = hill(p, 58, 0x8fbf74, { seed: 3, amp: 10 }); pineLine(p, far, 0x5f9668, { size: 7, gap: 9 });
    hill(p, 70, 0x79b454, { seed: 6, amp: 8, scale: 52 });
    p.fill((x, y) => (bayer(x, y) > 0.72 ? 0xb6ecee : (x + y * 2) % 13 === 0 ? 0xd9f8f4 : 0x4fa6cc), (m) => { for (let y = 62; y < H; y++) { const t = (y - 62) / 34, c = 98 - Math.sin(t * 4.2) * 34; m.rect(c - 2 - t * 10, y, 4 + t * 20, 1); } });
    building(p, 'woodhouse', 1, 34, 72); building(p, 'hut', 1, 70, 76); building(p, 'stonehouse', 1, 44, 92);
    nature(p, 'oak', 1, 158, 82); nature(p, 'oak', 3, 14, 88); nature(p, 'bush', 0, 60, 90);
    flecks(p, 40, [0xffffff, 0xffe066, 0xf08aa8], [0, 78, 176, 18], 4);
  },
  dark_forest: (p) => {
    sky(p, [[0, 0x24483e], [46, 0x5a8a5e], [66, 0xb8c878]]); rays(p, 128, -10, 0xf2f0a8, [1.7, 1.95, 2.2], 0.07);
    const a = hill(p, 64, 0x3f6f4a, { seed: 4, amp: 8 }); pineLine(p, a, 0x2c5a44, { size: 26, gap: 7, seed: 2 });
    const b = hill(p, 76, 0x35623c, { seed: 9, amp: 6 }); pineLine(p, b, 0x1f4634, { size: 34, gap: 14, seed: 5 });
    path(p, 96, 60, 70, 0xa88a5c); hill(p, 92, 0x2c5434, { seed: 12, amp: 5 });
    for (const [x, y, v] of [[14, 88, 0], [38, 82, 2], [150, 86, 1], [168, 92, 3], [128, 80, 2]] as const) nature(p, 'pine', v, x, y, { tint: 0x1a3428, amount: 0.2 });
    // Laterne am Weg
    glow(p, 84, 70, 26, 0xffb04a, 0.6); p.fill(0x3a2820, (m) => m.rect(84, 70, 1, 16)); p.fill(0xffe08a, (m) => m.rect(83, 67, 3, 4));
    for (const [x, y] of [[112, 88], [118, 90], [30, 92]] as const) { p.part(0xc8453a, (m) => m.ellipse(x, y - 3, 3, 2), { round: 1.4 }); p.fill(0xf4ead0, (m) => m.rect(x - 1, y - 2, 2, 3)); }
  },
  mountains: (p) => {
    sky(p, [[0, 0x6f9ac8], [52, 0xd4e2e4], [66, 0xf4ecd0]]); cloud(p, 30, 26, 44, 0xffffff, 2, 0.24); cloud(p, 150, 34, 50, 0xffffff, 4, 0.24);
    peak(p, 38, 18, 78, 48, 0x8a90a8, { snow: 0.34, seed: 2, haze: 0xc8d0d0 }); peak(p, 132, 8, 80, 58, 0x7d8298, { snow: 0.36, seed: 5, haze: 0xc8d0d0 }); peak(p, 86, 30, 80, 40, 0x9a9a9e, { snow: 0.2, seed: 8 });
    const a = hill(p, 78, 0x8a9268, { seed: 7, amp: 6 }); pineLine(p, a, 0x4f7352, { size: 10, gap: 11 });
    // Stollen
    p.part(0x7f7a80, (m) => m.ellipse(132, 84, 24, 16), { round: 6, dither: true }); p.fill(0x241a26, (m) => m.ellipse(132, 80, 7, 8).rect(125, 80, 15, 12)); p.part(0x8a5a34, (m) => m.rect(123, 72, 3, 20).rect(139, 72, 3, 20).rect(121, 70, 23, 3), { round: 1 });
    path(p, 132, 90, 90); hill(p, 95, 0x77834f, { seed: 3, amp: 3 });
    nature(p, 'bigrock', 0, 42, 90); nature(p, 'pine', 1, 16, 90); nature(p, 'pine', 3, 62, 86);
  },
  fertile_plains: (p) => {
    sky(p, [[0, 0x4f9ad8], [40, 0xb9e0e6], [54, 0xfff0c0]]); sun(p, 34, 24, 9, 0xfff6c8, 0xffdc8a); cloud(p, 120, 24, 60, 0xffffff, 5, 0.18);
    hill(p, 56, 0xc4c46a, { seed: 2, amp: 4, scale: 60 });
    for (let y = 56; y < H; y++) for (let x = 0; x < W; x++) {
      const t = (y - 54) / 42, u = (x - 88) / (0.35 + t * 1.6), field = Math.floor(u / 40 + 20), row = Math.floor(u / 4 + 200) % 2;
      const base = [0xe2b84a, 0xb9bc52, 0xeccb62, 0xd09a3a][((field % 4) + 4) % 4]!;
      p.set(x, y, noise(x, y, 6) > 0.86 ? 0xfff0a0 : row ? base : scaleColor(base, 0.88));
    }
    building(p, 'mill', 1, 128, 70);
    for (const [x, y] of [[24, 84], [48, 91], [152, 90]] as const) { p.fill(0x1a1030, (m) => m.ellipse(x + 3, y, 10, 2), { alpha: 0.3 }); p.part(0xe0a93a, (m) => m.ellipse(x, y - 4, 9, 8).cut((k) => k.rect(0, y, W, 20)), { round: 4 }); p.fill(0xb87e24, (m) => m.line(x - 5, y - 1, x - 3, y - 9, 1).line(x + 3, y - 1, x + 2, y - 10, 1), { clip: true }); }
    nature(p, 'oak', 2, 84, 68); nature(p, 'bush', 1, 166, 78);
  },
  coast: (p) => {
    sky(p, [[0, 0x3f8fd0], [44, 0xa8e0ea], [56, 0xfdeec4]]); sun(p, 60, 22, 8, 0xfff8d0, 0xffe6a0); cloud(p, 130, 20, 50, 0xffffff, 8, 0.18);
    water(p, 52, H, 0x3c98b8, 0xe8fbf6, 3, 60); vessel(p, 84, 68, 0xc83a40);
    p.part(0xc8b89a, (m) => m.poly([116, 96], [120, 60], [132, 50], [176, 46], [176, 96]), { round: 5, dither: true }); p.part(0x86b45c, (m) => m.poly([118, 58], [132, 48], [176, 44], [176, 54], [140, 57]), { round: 2 });
    tower(p, 150, 48, 10, 30, 0xf4efe6, 0xc8453a, { windows: 2 }); glow(p, 150, 20, 22, 0xffe08a, 0.4);
    p.fill((x, y) => (noise(x, y, 3) > 0.8 ? 0xe0c890 : 0xf3dfae), (m) => m.poly([0, 78], [30, 80], [70, 90], [92, 96], [0, 96])); p.fill(0xffffff, (m) => m.path(1.4, [0, 77], [30, 79], [70, 89], [94, 95]), { alpha: 0.85 });
    flecks(p, 14, [0xe8962a, 0xffc85a], [4, 84, 60, 10], 5); nature(p, 'bush', 0, 14, 90);
  },
  desert: (p) => {
    sky(p, [[0, 0xe07a4a], [36, 0xffb868], [58, 0xffe6a8]]); sun(p, 120, 26, 13, 0xfff4c0, 0xffb84a);
    peak(p, 24, 40, 66, 30, 0xb8603c, { haze: 0xffc888, seed: 3 }); peak(p, 58, 48, 66, 20, 0xc87048, { haze: 0xffc888, seed: 6 });
    for (const [b, c, s, a] of [[66, 0xf0b468, 3, 10], [78, 0xe29c50, 6, 10], [90, 0xd0843e, 9, 8]] as const) hill(p, b, c, { seed: s, amp: a, scale: 48, tufts: 0.02 });
    cactus(p, 152, 90, 24); cactus(p, 18, 92, 17);
    p.fill(0x4fb0c0, (m) => m.ellipse(78, 84, 16, 4)); p.fill(0xc8f2ee, (m) => m.rect(68, 83, 14, 1)); palm(p, 64, 84, 28, -5); palm(p, 94, 86, 24, 6);
  },
  northlands: (p) => {
    sky(p, [[0, 0x24305a], [40, 0x5c7ab0], [60, 0xd8dcea]]); stars(p, 40, 36, 4);
    for (let x = 0; x < W; x++) { const y = 16 + Math.sin(x / 17) * 6 + Math.sin(x / 7) * 2; for (let k = 0; k < 16; k++) if (bayer(x, k) > k / 16) p.set(x, y + k, k < 6 ? 0x7ff0c0 : 0x6fb0e0, 0.34); }
    peak(p, 40, 24, 78, 46, 0x7f92bc, { snow: 0.7, seed: 2, haze: 0xd0dcec }); peak(p, 138, 16, 78, 50, 0x7488b4, { snow: 0.7, seed: 7, haze: 0xd0dcec });
    const a = hill(p, 76, 0xe4eef8, { seed: 5, amp: 7, dark: 0xb9cce6 }); pineLine(p, a, 0x3f6476, { size: 12, gap: 8 });
    hill(p, 90, 0xf4f9ff, { seed: 8, amp: 6, dark: 0xc2d3ec });
    longhall(p, 90, 82, 0.62, 0x7a4a36);
    for (const [x, y, v] of [[12, 80, 0], [26, 84, 1], [150, 82, 2], [166, 86, 3]] as const) snowPine(p, x, y + 4, 26 + v * 3);
    flecks(p, 60, [0xffffff], [0, 0, 176, 96], 9, 0.8);
  },
  ruins: (p) => {
    sky(p, [[0, 0x4a3f6e], [38, 0xb07a94], [58, 0xf0c49a]]); cloud(p, 40, 20, 56, 0xd8a8b4, 3, 0.3); cloud(p, 144, 30, 44, 0xe4b8b4, 6, 0.3);
    peak(p, 150, 42, 70, 34, 0x7a7090, { haze: 0xd8a890, seed: 3 }); hill(p, 68, 0x8f8a64, { seed: 2, amp: 7 });
    for (const [x, h, b] of [[36, 34, false], [58, 34, false], [80, 20, true], [122, 30, true], [146, 38, false]] as const) pillar(p, x, 80, h, b);
    p.part(0xcabfa6, (m) => m.rect(28, 40, 39, 5), { round: 1 });
    p.part(0xb8ae98, (m) => m.poly([24, 88], [70, 88], [66, 80], [28, 80]), { round: 1 });
    // Wächterkopf
    p.part(0xb2a890, (m) => m.ellipse(104, 82, 11, 12).rect(94, 84, 20, 12), { round: 5 }); p.fill(0x3a3040, (m) => m.rect(99, 80, 4, 2).rect(106, 80, 4, 2).rect(102, 89, 6, 1)); p.fill(0x7a7060, (m) => m.rect(104, 81, 2, 6));
    hill(p, 94, 0x7c8654, { seed: 7, amp: 5 }); branch(p, false, 0x5f7a44, 2, 34);
    for (const x of [20, 76, 132, 160]) nature(p, 'bush', x % 3, x, 92);
    glow(p, 104, 80, 16, 0x7fe3c8, 0.3);
  },
  magic_highlands: (p) => {
    sky(p, [[0, 0x1f1a4a], [36, 0x5a3f96], [58, 0xc27ac0]]); stars(p, 70, 50, 2); moon(p, 138, 22, 9);
    peak(p, 30, 34, 72, 34, 0x54408a, { haze: 0xa070b8, seed: 4 }); peak(p, 112, 40, 72, 36, 0x5e4896, { haze: 0xa070b8, seed: 8 });
    hill(p, 72, 0x6a5aa8, { seed: 3, amp: 8 });
    p.fill((x, y) => (bayer(x, y) > 0.7 ? 0xd8fff8 : 0x58d8e0), (m) => { for (let y = 70; y < H; y++) { const t = (y - 70) / 26; m.rect(92 + Math.sin(t * 4) * 18 - 1 - t * 8, y, 3 + t * 16, 1); } }); glow(p, 92, 80, 34, 0x58d8ff, 0.3);
    spike(p, 28, 84, 34, 5, 0x7fe0ff, 3); spike(p, 38, 86, 20, 4, 0xb48aff, 6); spike(p, 18, 88, 18, 4, 0xff8ad8, -5); spike(p, 146, 86, 30, 5, 0xc48aff, -4); spike(p, 158, 88, 18, 4, 0x7fe0ff, 5);
    hill(p, 94, 0x54468c, { seed: 11, amp: 4 });
    for (const [x, y, w] of [[70, 38, 12], [96, 28, 8]] as const) { p.part(0x7a68b0, (m) => m.poly([x - w, y], [x + w, y], [x + w * 0.3, y + w * 0.9], [x - w * 0.4, y + w * 0.7]), { round: 2 }); p.part(0x8fd0a0, (m) => m.rect(x - w, y - 2, w * 2, 3), { round: 1 }); }
    flecks(p, 40, [0x9ff0ff, 0xffc0f0, 0xffffff], [0, 40, 176, 50], 6, 0.9);
  },
};

/** Hof eines Reiches: Burg in Landschaft und Bauart des Landes, davor Banner und Wache. */
const COURTS: Record<KingdomId, Scene> = {
  aldermark: (p) => {
    sky(p, [[0, 0x4f90d0], [40, 0xf0dca8], [60, 0xffeec0]]); sun(p, 28, 34, 9, 0xfff6c8, 0xffd480); cloud(p, 140, 22, 48, 0xffffff, 4, 0.2);
    hill(p, 64, 0xb8b85a, { seed: 3, amp: 7 }); const wall = 0xe0d6c4, roof = 0x9a2f3a;
    tower(p, 70, 60, 10, 28, wall, roof, { windows: 2 }); tower(p, 110, 60, 10, 32, wall, roof, { windows: 2 }); tower(p, 90, 60, 16, 40, wall, roof, { flag: 0xf2c14e, windows: 2 });
    wallSpan(p, 54, 72, 72, 15, 0xd2c8b8); tower(p, 54, 74, 11, 24, wall, roof, { flag: 0xf2c14e }); tower(p, 126, 74, 11, 24, wall, roof, { flag: 0xf2c14e });
    p.fill(0x3a2430, (m) => m.ellipse(90, 65, 5, 5).rect(85, 65, 11, 8)); path(p, 90, 96, 72);
    for (let x = 0; x < W; x += 2) if (Math.abs(x - 92) > 14 + noise(x, 1) * 8) p.fill(noise(x, 2) > 0.5 ? 0xf0c850 : 0xd8a83a, (m) => m.line(x, H, x + (noise(x, 3) - 0.5) * 4, 82 - noise(x, 4) * 8, 1.3));
  },
  veyra: (p) => {
    sky(p, [[0, 0x2f6fa8], [40, 0xf0b890], [54, 0xffe2b0]]); sun(p, 88, 48, 11, 0xfff4cc, 0xffc07a, 70); cloud(p, 34, 20, 44, 0xffd8c0, 2, 0.2);
    water(p, 54, H, 0x2f86a4, 0xffe6b4, 5, 88); const wall = 0xf0e6d8, roof = 0x1f6f8b;
    p.part(0x7a5030, (m) => { m.rect(22, 68, 88, 4); for (let x = 25; x < 110; x += 8) m.rect(x, 70, 2, 12); }, { round: 1 });
    tower(p, 34, 68, 13, 26, wall, roof, { windows: 2 }); tower(p, 62, 68, 18, 38, wall, roof, { windows: 3, flag: 0xf4c14a }); tower(p, 92, 68, 13, 30, wall, 0xc8693a, { windows: 2 }); wallSpan(p, 38, 68, 52, 13, wall);
    for (let x = 42; x < 88; x += 9) p.fill(0x3a4a68, (m) => m.ellipse(x + 2.5, 62, 2.4, 2.6).rect(x, 62, 5, 6));
    vessel(p, 138, 76, 0x1f6f8b);
    for (const x of [22, 106]) { p.fill(0x5a3a2a, (m) => m.rect(x, 62, 2, 26)); p.fill(0xf4c14a, (m) => m.rect(x - 1, 60, 4, 3)); }
  },
  thornwall: (p) => {
    sky(p, [[0, 0x2a2c44], [42, 0x6f6f86], [62, 0xb8a89a]]); cloud(p, 44, 24, 70, 0x5a5a74, 3, 0.5); cloud(p, 134, 18, 60, 0x64647c, 6, 0.5);
    peak(p, 26, 40, 74, 30, 0x4a4c60, { haze: 0x8a8890, seed: 2 }); peak(p, 152, 36, 74, 32, 0x4a4c60, { haze: 0x8a8890, seed: 5 }); hill(p, 70, 0x59664c, { seed: 4, amp: 5 });
    const wall = 0x6f6a78; tower(p, 66, 68, 14, 34, wall, null, { windows: 2, lit: 0xff9a4a }); tower(p, 112, 68, 14, 34, wall, null, { windows: 2, lit: 0xff9a4a }); tower(p, 89, 66, 20, 46, wall, 0x3d405b, { windows: 2, flag: 0x81b29a, lit: 0xff9a4a });
    wallSpan(p, 44, 78, 90, 17, 0x66616e); p.fill(0x1e1620, (m) => m.ellipse(89, 70, 6, 6).rect(83, 70, 13, 9)); p.fill(0x8a8794, (m) => { for (let x = 84; x < 95; x += 3) m.rect(x, 66, 1, 12); });
    for (let i = 0; i < 34; i++) { const x = i * 5.4, k = Math.abs(x - 90) < 16 ? 0.3 : 1; p.fill(i % 2 ? 0x2f4a2c : 0x22361f, (m) => m.line(x, H, x + (noise(i, 1) - 0.5) * 20, 96 - 24 * k * (0.5 + noise(i, 2) * 0.5), 2.6, 1)); }
    for (let i = 0; i < 46; i++) p.fill(i % 5 === 0 ? 0xd85a70 : 0x4a6e42, (m) => m.ellipse(noise(i, 5) * W, 82 + noise(i, 6) * 12, 1.8, 1.3));
  },
  sunhold: (p) => {
    sky(p, [[0, 0xe8903c], [36, 0xffc870], [58, 0xfff0bc]]); sun(p, 88, 30, 20, 0xfff8d8, 0xffc04a, 80); rays(p, 88, 30, 0xfff6cc, [0.3, 0.9, 2.2, 2.8, 3.7, 5.6], 0.05, 130, 0.2);
    hill(p, 68, 0xecc478, { seed: 3, amp: 6, tufts: 0.02 }); const wall = 0xfaeed0, gold = 0xe8a02c;
    const dome = (x: number, y: number, w: number, h: number) => { tower(p, x, y, w, h, wall, null, { windows: h > 24 ? 2 : 1, lit: 0x4a8ab8 }); p.part(gold, (m) => m.ellipse(x, y - h, w * 0.62, w * 0.68).cut((k) => k.rect(0, y - h + 1, W, 20)), { round: w * 0.5 }); p.fill(gold, (m) => m.rect(Math.floor(x), y - h - w * 0.7 - 5, 1, 6)); p.fill(0xfff2b8, (m) => m.ellipse(Math.floor(x) + 0.5, y - h - w * 0.7 - 5, 1.6)); };
    dome(56, 72, 12, 22); dome(120, 72, 12, 22); dome(88, 70, 28, 30); wallSpan(p, 44, 78, 88, 12, 0xf2dfb4); dome(44, 80, 10, 26); dome(132, 80, 10, 26);
    p.fill(0x7a3a3a, (m) => m.ellipse(88, 72, 5, 6).rect(83, 72, 11, 7)); path(p, 88, 84, 78, 0xfae6b0);
    palm(p, 22, 86, 34, -6); palm(p, 154, 86, 32, 7);
  },
  frostgard: (p) => {
    sky(p, [[0, 0x1f2c56], [42, 0x5a7ab4], [62, 0xc8d6ea]]); stars(p, 50, 40, 5);
    for (let x = 0; x < W; x++) { const y = 12 + Math.sin(x / 21) * 7; for (let k = 0; k < 18; k++) if (bayer(x, k) > k / 18) p.set(x, y + k, k < 7 ? 0x9ff0d0 : 0x8f9af0, 0.32); }
    peak(p, 24, 26, 78, 42, 0x7488b4, { snow: 0.8, seed: 3, haze: 0xd0dcec }); peak(p, 154, 22, 78, 42, 0x7488b4, { snow: 0.8, seed: 6, haze: 0xd0dcec }); hill(p, 78, 0xeaf2fb, { seed: 5, amp: 5, dark: 0xbfd0ea });
    longhall(p, 89, 83, 1, 0x4a6fa5);
    hill(p, 92, 0xf6fbff, { seed: 9, amp: 5, dark: 0xc8d8ee }); flecks(p, 60, [0xffffff], [0, 0, 176, 96], 3, 0.8);
  },
};
const GUARD: Record<KingdomId, { cloth: number; trim: number }> = {
  aldermark: { cloth: 0x8c2f39, trim: 0xf2c14e }, veyra: { cloth: 0x1f6f8b, trim: 0xe8f1f2 }, thornwall: { cloth: 0x3d405b, trim: 0x81b29a }, sunhold: { cloth: 0xd98324, trim: 0xfff3d6 }, frostgard: { cloth: 0x4a6fa5, trim: 0xf4fbff },
};

const cache = new Map<string, Pix>();
function drawn(key: string, scene: Scene): Pix {
  let hit = cache.get(key);
  if (!hit) {
    hit = new Pix(W, H);
    scene(hit);
    releaseSprites();
    cache.set(key, hit);
  }
  return hit;
}
/** `seen` falsch: Tuscheskizze, weil noch niemand dort war. */
export const regionScene = (id: RegionId, seen: boolean): Pix => drawn(`region/${id}/${seen}`, (p) => {
  REGION_SCENES[id](p);
  if (seen) { foreground(p, 0x2a2a2a, 3, 3); vignette(p); return; }
  p.map((c, x, y) => {
    const lum = (((c >> 16) & 255) * 0.35 + ((c >> 8) & 255) * 0.5 + (c & 255) * 0.15) / 255 + (bayer(x, y) - 0.5) * 0.12;
    const edge = Math.hypot((x - W / 2) / (W * 0.6), (y - H / 2) / (H * 0.62)) + (noise(x >> 2, y >> 2, 3) - 0.5) * 0.22 > 0.86;
    return edge ? 0xe8d6ab : lum < 0.24 ? 0x8a6a45 : lum < 0.4 ? 0xb39668 : lum < 0.58 ? 0xceb585 : lum < 0.76 ? 0xdcc697 : 0xe8d6ab;
  });
});
export const courtScene = (id: KingdomId): Pix => drawn(`court/${id}`, (p) => {
  COURTS[id](p);
  const { cloth, trim } = GUARD[id];
  for (const x of [8, 156]) banner(p, x, 6, 13, 34, cloth, trim, (cx, cy) => p.part(trim, (m) => m.ellipse(cx, cy, 2.6), { round: 2 }));
  for (const [x, face] of [[36, 1], [146, -1]] as const) figure(p, x, 93, { s: 1.2, cloth, cape: scaleColor(cloth, 0.8), hat: 'helm', hatTone: 0xc6d2e2, legs: 0x3a2e38, face, right: [2.2, 2.4], item: (q, hx, hy, s) => { q.part(0x7a4f2e, (m) => m.line(hx, hy + 8 * s, hx, hy - 11 * s, 1.5), { round: 1 }); q.part(0xc6d2e2, (m) => m.poly([hx, hy - 16 * s], [hx + 2, hy - 11 * s], [hx - 2, hy - 11 * s]), { round: 1 }); } });
  vignette(p);
});

/** Übungsplatz vor der Palisade. */
export const paradeScene = (): Pix => drawn('parade', (p) => {
  sky(p, [[0, 0x6a8fd0], [30, 0xf2c9a0], [44, 0xffe9b8]]); cloud(p, 44, 18, 46, 0xffeedd, 3, 0.24); cloud(p, 132, 13, 38, 0xffe4d4, 6, 0.24);
  const ridge = hill(p, 46, 0x5f8a58, { seed: 4, amp: 5, dark: 0x3f6a4c }); pineLine(p, ridge, 0x3a6450, { seed: 3, size: 11, gap: 6 });
  tower(p, 22, 62, 17, 34, 0x9a7048, 0x2f62b8, { flag: 0xf2c14a, windows: 1 }); tower(p, 154, 62, 17, 34, 0x9a7048, 0x2f62b8, { flag: 0xf2c14a, windows: 1 });
  for (let x = 0; x < W; x += 5) { const h = 19 + noise(x, 1, 4) * 4, tone = scaleColor(0x8a5a34, 0.86 + noise(x, 2, 7) * 0.3); if (Math.abs(x - 22) < 9 || Math.abs(x - 154) < 9) continue; p.part(tone, (m) => m.poly([x, 64], [x, 64 - h + 3], [x + 2.5, 64 - h], [x + 5, 64 - h + 3], [x + 5, 64]), { round: 1.6 }); }
  p.fill(0x5a3a24, (m) => m.rect(32, 52, 112, 2)); p.fill(0xb57f4e, (m) => m.rect(32, 52, 112, 1));
  p.fill((x, y) => { const n = noise(x >> 1, y, 5), t = (y - 62) / 34; return bayer(x, y) < t * 0.5 ? (n > 0.7 ? 0xb58d5a : 0xc49c66) : n > 0.8 ? 0xd9b47c : 0xcda671; }, (m) => m.rect(0, 62, W, H - 62));
  p.fill(0x6b4a30, (m) => m.rect(0, 62, W, 2), { alpha: 0.5 }); flecks(p, 60, [0x9a7448, 0xe4c48e], [0, 66, 176, 30], 5, 0.8);
  for (const x of [52, 88, 124]) banner(p, x - 6, 38, 12, 20, 0x2f62b8, 0xf2c14a, (cx, cy) => p.part(0xf2c14a, (m) => m.ellipse(cx, cy, 2), { round: 1.6 }));
  fire(p, 12, 74, 0.6); fire(p, 165, 74, 0.6); vignette(p, 0x140c28, 0.34);
});
