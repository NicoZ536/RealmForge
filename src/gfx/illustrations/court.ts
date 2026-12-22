import type { IllustrationId, ResourceId } from '../../game/types';
import { RESOURCE_ICONS } from '../icons/resources';
import { Pix, bayer, blend, noise, scaleColor } from '../pixel';
import {
  H, W, archWindow, banner, building, cloud, figure, fire, flecks, foreground, glow, hall, hill, moon, nature, peak, pineLine, rays, sky, smoke, stars, sun, torch, vignette,
} from './kit';
import { beast } from './land';

type Scene = (p: Pix) => void;

/** Ware aus dem Icon-Satz als Requisite. */
function goods(p: Pix, id: ResourceId, x: number, y: number): void {
  const q = new Pix(24, 24);
  RESOURCE_ICONS[id](q);
  p.stamp(q.outline(), x - 12, y - 23);
}
function candle(p: Pix, x: number, y: number): void {
  p.part(0xf6ecd4, (m) => m.rect(x, y - 6, 2, 6), { round: 1 });
  p.fill(0xffa23a, (m) => m.rect(x, y - 9, 2, 3)); p.dots(0xfff2b0, x, y - 8);
  glow(p, x + 1, y - 8, 14, 0xffa040, 0.5);
}
function chair(p: Pix, x: number, y: number, s = 1): void {
  // Thron mit Goldrahmen
  p.part(0xd8a030, (m) => m.poly([x - 11 * s, y], [x - 11 * s, y - 34 * s], [x - 7 * s, y - 40 * s], [x, y - 46 * s], [x + 7 * s, y - 40 * s], [x + 11 * s, y - 34 * s], [x + 11 * s, y]), { round: 2 });
  p.part(0xa82a3c, (m) => m.poly([x - 8 * s, y - 4 * s], [x - 8 * s, y - 33 * s], [x, y - 40 * s], [x + 8 * s, y - 33 * s], [x + 8 * s, y - 4 * s]), { round: 2 });
  p.part(0xffd85a, (m) => m.ellipse(x, y - 46 * s, 2.4 * s).ellipse(x - 10 * s, y - 36 * s, 2 * s).ellipse(x + 10 * s, y - 36 * s, 2 * s), { round: 1.6 });
}
const crownEmblem = (p: Pix, tone: number) => (cx: number, cy: number): void => { p.fill(tone, (m) => m.grid(Math.round(cx) - 3, Math.round(cy) - 2, ['#..#..#', '#.###.#', '#######', '#######'])); };
const lance = (q: Pix, x: number, y: number, s: number): void => {
  q.part(0x8a5a30, (m) => m.line(x, y + 7 * s, x, y - 11 * s, 1.2 * s), { round: 1 });
  q.part(0xdfe9f4, (m) => m.poly([x, y - 15 * s], [x + 1.6 * s, y - 11 * s], [x, y - 9.4 * s], [x - 1.6 * s, y - 11 * s]), { round: 1 });
};
const blade = (dx: number, dy: number) => (q: Pix, x: number, y: number, s: number): void => {
  const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
  q.part(0xe6f0fa, (m) => m.line(x + ux * s, y + uy * s, x + dx * s, y + dy * s, 1.7 * s, 0.8 * s), { round: 1 });
  q.fill(0xe0a83a, (m) => m.line(x - uy * 1.8 * s, y + ux * 1.8 * s, x + uy * 1.8 * s, y - ux * 1.8 * s, 1.1 * s));
};

export const COURT_SCENES: Partial<Record<IllustrationId, Scene>> = {
  merchant: (p) => {
    sky(p, [[0, 0x5aa4dc], [30, 0xb8e0ec], [56, 0xfdf0cc]]);
    cloud(p, 24, 18, 40, 0xffffff, 3, 0.2);
    const far = hill(p, 54, 0x8cb868, { amp: 7, scale: 46, seed: 4 });
    pineLine(p, far, 0x5a8a5a, { seed: 3, size: 8, gap: 6 });
    building(p, 'burgherhouse', 0, 20, 74); building(p, 'woodhouse', 1, 166, 74);
    for (let y = 68; y < H; y++) for (let x = 0; x < W; x++) {
      const row = Math.floor((y - 68) / 4), u = x + (row % 2) * 5;
      p.set(x, y, (y - 68) % 4 === 3 || u % 10 === 9 ? 0xa89478 : blend(0xc9b492, 0xdcc8a4, noise(Math.floor(u / 10), row, 6)));
    }
    // Marktstand mit gestreifter Markise
    p.fill(0x5a3a34, (m) => m.rect(48, 28, 80, 46));
    p.fill((x, y) => (bayer(x, y) > 0.6 ? 0x6a4640 : 0x5a3a34), (m) => m.rect(48, 28, 80, 46));
    p.part(0x9a6438, (m) => m.rect(45, 24, 4, 62).rect(127, 24, 4, 62), { round: 1.6 });
    p.fill(0x8a5a34, (m) => m.rect(50, 48, 76, 2));
    goods(p, 'medicine', 61, 48); goods(p, 'books', 114, 48);
    figure(p, 92, 75, { s: 2.1, cloth: 0x7a3fa8, skin: 0xd09866, beard: 0x3a2420, hat: 'turban', hatTone: 0xe8a830, face: 1, left: [-4.4, 1.6], right: [4.4, 0.4], belt: 0xffd76a });
    p.part(0xa86c3a, (m) => m.poly([42, 70], [134, 70], [138, 75], [38, 75]), { round: 1.4 });
    p.part(0xb03a44, (m) => m.rect(41, 75, 94, 14), { round: 2 });
    p.fill(0xf0c04a, (m) => { m.rect(41, 85, 94, 1); for (let x = 43; x < 135; x += 6) m.poly([x, 75], [x + 5, 75], [x + 2.5, 79]); }, { clip: true });
    goods(p, 'cloth', 54, 73); goods(p, 'gems', 122, 73); goods(p, 'jewelry', 76, 76);
    for (let i = 0; i < 8; i++) p.part(i % 2 ? 0xf6ecd4 : 0xd8433c, (m) => m.poly([48 + i * 10, 14], [58 + i * 10, 14], [54.5 + (i - 0.5) * 12 + 6, 29], [42.5 + i * 12, 29]).ellipse(48.5 + i * 11.6 - 0.6, 29, 5.8, 3.4), { round: 2, edge: false });
    p.fill(0x7a2430, (m) => m.rect(48, 13, 80, 1));
    figure(p, 26, 91, { s: 1.75, cloth: 0x3f8a6a, robe: true, hair: 0xb86a30, face: 1, left: [0.6, 1.4], right: [2.6, 1.2], belt: 0xf0d8a0 });
    figure(p, 152, 92, { s: 1.75, cloth: 0x4a6fb8, hair: 0x4a2c20, hat: 'cap', hatTone: 0x9a4a30, legs: 0x5a4036, face: -1, left: [-3.6, 0.8], right: [1.4, 4], itemBack: (q, x, y, s) => { q.part(0xf5b82e, (m) => m.ellipse(x - s, y - s, 1.6 * s), { round: 1.4 }); } });
    rays(p, 176, 0, 0xfff4c8, [2.3, 2.6], 0.07, 200, 0.12);
    vignette(p, 0x3a1c30, 0.32);
  },

  craftsmen: (p) => {
    hall(p, 0x7a6260, 62, 0x7d5a40, 5);
    p.fill(0x4a3030, (m) => { m.rect(0, 0, W, 5); for (let x = 8; x < W; x += 42) m.rect(x, 0, 6, 62); });
    p.fill(0x6b4632, (m) => { m.rect(0, 4, W, 1); for (let x = 8; x < W; x += 42) m.rect(x, 5, 2, 57); });
    // Fenster
    archWindow(p, 120, 14, 18, 28, [0xbfe8f4, 0xf8e8b8]);
    rays(p, 129, 24, 0xfff0c0, [1.9, 2.2], 0.12, 90, 0.16);
    // Werkzeugwand
    p.fill(0x5a3a2a, (m) => m.rect(66, 14, 36, 2));
    p.part(0x9fb0c6, (m) => m.rect(69, 17, 2, 12).rect(66, 17, 8, 4).rect(78, 16, 3, 14).poly([86, 16], [92, 16], [90, 32], [87, 32]).arc(97, 22, 3, 1.6), { round: 1 });
    // Esse
    p.part(0x8a6a68, (m) => m.poly([8, 74], [8, 40], [16, 34], [18, 0], [42, 0], [44, 34], [52, 40], [52, 74]), { round: 4 });
    p.fill(0x5a4048, (m) => { for (let y = 6; y < 74; y += 6) m.rect(8, y, 44, 1); }, { clip: true, alpha: 0.7 });
    p.fill(0x2a1420, (m) => m.ellipse(30, 52, 14, 11).rect(16, 52, 28, 14));
    p.fill(0xe8432a, (m) => m.poly([18, 66], [19, 54], [24, 58], [28, 46], [33, 56], [38, 50], [42, 66]));
    p.fill(0xffa02e, (m) => m.poly([20, 66], [23, 58], [27, 60], [30, 51], [34, 60], [38, 56], [40, 66]));
    p.fill(0xfff0a0, (m) => m.poly([25, 66], [28, 60], [31, 57], [34, 62], [36, 66]));
    glow(p, 30, 58, 74, 0xff8a2a, 0.75);
    // Schmied am Amboss
    figure(p, 60, 88, { s: 2, cloth: 0x7a4a34, skin: 0xd8996a, beard: 0x3a2428, hat: 'kerchief', hatTone: 0xc23f34, legs: 0x4a3a40, face: 1, left: [1, 2], right: [4.4, -3.4], belt: 0xd8a040, item: (q, x, y, s) => { q.part(0xb4c4d6, (m) => m.line(x - s, y - 5.4 * s, x + 4.2 * s, y - 2.8 * s, 3.2 * s), { round: 1.6 }); q.part(0xb5773c, (m) => m.line(x - s, y + 2.4 * s, x + 1.4 * s, y - 3.4 * s, 1.5 * s), { round: 1 }); } });
    p.part(0x6b4a34, (m) => m.rect(76, 84, 14, 9), { round: 2 });
    p.part(0x5a6a84, (m) => m.poly([68, 74], [96, 74], [96, 78], [89, 80], [88, 83], [92, 86], [74, 86], [78, 83], [77, 80], [70, 78]), { round: 2 });
    p.fill(0xffb03a, (m) => m.rect(76, 72, 14, 2)); p.fill(0xfff0a0, (m) => m.rect(80, 72, 6, 1));
    glow(p, 83, 72, 22, 0xffa83a, 0.85);
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI * (0.08 + noise(i, 1, 3) * 0.84), r = 5 + noise(i, 2, 3) * 17;
      p.fill(i % 3 ? 0xffd45a : 0xffffff, (m) => m.line(83 + Math.cos(a) * r, 72 + Math.sin(a) * r, 83 + Math.cos(a) * (r + 2), 72 + Math.sin(a) * (r + 2), 0.9));
    }
    // Zimmermann an der Hobelbank
    figure(p, 142, 86, { s: 1.95, cloth: 0x3f7a8a, hair: 0xc8803a, hat: 'cap', hatTone: 0xd8a040, legs: 0x5a4036, face: -1, left: [-4, 3], right: [-0.6, 3.4], belt: 0x8a5a30 });
    p.part(0xb87a42, (m) => m.rect(108, 74, 54, 5).rect(112, 79, 5, 14).rect(152, 79, 5, 14), { round: 1.6 });
    p.part(0xe8b06a, (m) => m.rect(104, 70, 40, 4), { round: 1 });
    p.part(0xc4d2e0, (m) => m.poly([124, 62], [142, 67], [141, 71], [123, 69]), { round: 1 }); p.fill(0x55637c, (m) => { for (let x = 124; x < 141; x += 2) m.px(x, 69 + Math.floor((x - 123) / 9)); });
    flecks(p, 30, [0xf0c890, 0xd8a060], [102, 88, 60, 7], 5);
    vignette(p, 0x120818, 0.5);
  },

  treasure: (p) => {
    // Höhle
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = noise(Math.floor((x + y * 0.4) / 7), Math.floor((y - x * 0.2) / 5), 4);
      p.set(x, y, scaleColor(0x3c3560, 0.72 + n * 0.5));
    }
    glow(p, 88, 60, 96, 0xffa83a, 0.62, 74);
    p.fill((x, y) => blend(0x8a6a58, 0x6a4c50, noise(x >> 2, y >> 1, 8)), (m) => m.poly([0, 78], [30, 72], [88, 70], [146, 72], [176, 78], [176, 96], [0, 96]));
    const spike = (x: number, y: number, w: number, h: number, up: boolean): void => { p.part(0x4a406e, (m) => m.poly([x - w, y], [x + w, y], [x + w * 0.2, up ? y - h : y + h]), { round: 3 }); };
    for (const [x, w, h] of [[8, 9, 30], [26, 7, 18], [46, 8, 26], [66, 5, 12], [112, 6, 14], [130, 8, 28], [150, 7, 16], [168, 9, 34]] as const) spike(x, -1, w, h, false);
    spike(6, 84, 8, 28, true); spike(170, 84, 9, 32, true); spike(20, 80, 5, 14, true); spike(156, 80, 5, 13, true);
    // Kristalle an der Wand
    for (const [x, y, c] of [[24, 60, 0x4fd6ea], [152, 56, 0xa878ff], [33, 66, 0x4fd6ea]] as const) { p.part(c, (m) => m.poly([x - 3, y + 6], [x - 3, y - 3], [x, y - 8], [x + 3, y - 3], [x + 3, y + 6]), { round: 1.6 }); glow(p, x, y, 18, c, 0.6); }
    // Goldhügel
    const heap = (cx: number, by: number, rx: number, ry: number, seed: number): void => {
      p.part(0xd8942a, (m) => m.ellipse(cx, by, rx, ry).cut((k) => k.rect(0, by, W, 40)), { round: 6 });
      for (let i = 0; i < rx * 3.4; i++) {
        const t = noise(i, 1, seed) * 2 - 1, h = noise(i, 2, seed), x = cx + t * rx * 0.94, y = by - Math.sqrt(1 - t * t) * ry * h;
        p.fill(noise(i, 3, seed) > 0.4 ? 0xffd34f : 0xf0ac2e, (m) => m.ellipse(x, y, 1.9, 1.2)); p.set(x - 1, y - 1, 0xfff4b8);
      }
    };
    heap(50, 88, 34, 17, 3); heap(128, 89, 36, 18, 5);
    // Truhe
    rays(p, 88, 58, 0xffe08a, [-0.5, -0.95, -1.35, -1.8, -2.2, -2.65], 0.08, 90, 0.2);
    p.part(0x7a4426, (m) => m.poly([60, 54], [62, 38], [70, 31], [106, 31], [114, 38], [116, 54]), { round: 5 });
    p.fill(0x3a1c20, (m) => m.poly([65, 54], [67, 41], [73, 36], [103, 36], [109, 41], [111, 54]));
    p.part(0xe8b03a, (m) => m.rect(74, 31, 4, 6).rect(98, 31, 4, 6), { round: 1, edge: false });
    heap(88, 64, 25, 14, 9);
    p.part(0x9a5a30, (m) => m.poly([58, 60], [118, 60], [114, 86], [62, 86]), { round: 3 });
    p.fill(0x6b3a22, (m) => m.rect(58, 68, 60, 1).rect(58, 77, 60, 1), { clip: true });
    p.part(0xf0bc42, (m) => m.rect(57, 59, 62, 4).rect(70, 60, 5, 26).rect(101, 60, 5, 26), { round: 1.4 });
    p.part(0xf0bc42, (m) => m.rect(82, 61, 12, 12), { round: 2 }); p.fill(0x3a1c20, (m) => m.ellipse(88, 66, 1.8).rect(87, 66, 2, 5));
    glow(p, 88, 54, 46, 0xffd45a, 0.75, 26);
    for (const [id, x, y] of [['gems', 40, 80], ['jewelry', 134, 80]] as const) goods(p, id, x, y);
    p.part(0xffcf4a, (m) => m.poly([74, 48], [77, 53], [81, 46], [85, 53], [88, 48], [87, 58], [75, 58]), { round: 1.4 }); p.dots(0xe0344a, 80, 55, 81, 55);
    for (const [x, y, c] of [[98, 54, 0xe62f4b], [104, 58, 0x3a8af0], [68, 58, 0x3fd07a], [26, 84, 0xe62f4b], [150, 84, 0x3a8af0], [112, 86, 0xc060f0]] as const) p.part(c, (m) => m.poly([x - 3, y], [x, y - 3], [x + 3, y], [x, y + 3]), { round: 1 });
    p.part(0xdfe9f4, (m) => m.line(140, 90, 154, 60, 2.4), { round: 1 }); p.part(0xe8b03a, (m) => m.line(149, 62, 158, 66, 2.2).line(153, 62, 156, 55, 2), { round: 1 });
    flecks(p, 46, [0xffffff, 0xfff0a0, 0xffd45a], [40, 18, 96, 60], 13, 0.9);
    for (const [x, y] of [[52, 68], [118, 70], [92, 44], [30, 74], [146, 74]] as const) p.fill(0xffffff, (m) => m.rect(x - 2, y, 5, 1).rect(x, y - 2, 1, 5));
    vignette(p, 0x0a0618, 0.6);
  },

  diplomacy: (p) => {
    hall(p, 0xb8a898, 64, 0x9c7a64, 7);
    for (const x of [30, 146]) p.part(0xe0d4c0, (m) => m.rect(x - 5, 0, 10, 62).rect(x - 8, 58, 16, 6).rect(x - 8, 4, 16, 5), { round: 3 });
    archWindow(p, 76, 5, 24, 46, [0x8fd0f0, 0xfdf0c0]);
    glow(p, 88, 28, 60, 0xfff0b0, 0.45);
    banner(p, 40, 8, 20, 42, 0x2f62b8, 0xf2c14a, crownEmblem(p, 0xf2c14a));
    banner(p, 116, 8, 20, 42, 0xb8323c, 0xf2c14a, (cx, cy) => { p.fill(0xf2c14a, (m) => m.poly([cx, cy - 6], [cx + 5, cy], [cx, cy + 6], [cx - 5, cy]).cut((k) => k.ellipse(cx, cy, 2))); });
    // Teppich
    p.part(0xa83244, (m) => m.poly([68, 64], [108, 64], [142, 96], [34, 96]), { round: 1 });
    p.fill(0xf0c04a, (m) => m.line(70, 64, 39, 96, 1.4).line(106, 64, 137, 96, 1.4));
    // Garden im Hintergrund
    figure(p, 16, 80, { s: 1.6, cloth: 0x2f62b8, hat: 'helm', hatTone: 0xc4d2e2, legs: 0x4a4a68, face: 1, right: [2.4, 2], item: lance });
    figure(p, 160, 80, { s: 1.6, cloth: 0xb8323c, hat: 'helm', hatTone: 0xc4d2e2, legs: 0x4a4a68, face: -1, left: [-2.4, 2], itemBack: lance });
    // Vertragstisch
    p.part(0x8a5634, (m) => m.rect(76, 62, 24, 4).rect(79, 66, 3, 9).rect(94, 66, 3, 9), { round: 1.2 });
    p.part(0xf6e6bc, (m) => m.poly([80, 58], [95, 57], [97, 62], [79, 62]), { round: 1 }); p.dots(0xc02a3a, 93, 60, 94, 60, 93, 61).fill(0x8a6a50, (m) => m.rect(82, 59, 7, 1).rect(83, 61, 6, 1));
    figure(p, 70, 90, { s: 2.35, cloth: 0x3568c0, robe: true, cape: 0x24407c, hair: 0xb8bcc8, beard: 0xc8ccd6, face: 1, right: [4.7, 3], left: [-1.4, 4.4], belt: 0xf2c14a, hat: 'crown' });
    figure(p, 108, 90, { s: 2.35, cloth: 0xc23c44, robe: true, cape: 0x7a2438, hair: 0x4a2c20, face: -1, left: [-4.7, 3], right: [1.4, 4.4], belt: 0xf2c14a, hat: 'feather', hatTone: 0x8a2a3c });
    p.part(0xf0bb8a, (m) => m.ellipse(89, 74, 3.4, 2.6), { round: 2 }); p.fill(0xb9764e, (m) => m.line(87.6, 72.6, 90.6, 75.6, 0.8), { clip: true });
    glow(p, 89, 74, 16, 0xffe890, 0.5);
    rays(p, 88, 6, 0xfff6d0, [1.2, 1.57, 1.94], 0.09, 100, 0.13);
    vignette(p, 0x24102a, 0.42);
  },

  council: (p) => {
    hall(p, 0x5f5a78, 60, 0x6a4c48, 3);
    archWindow(p, 78, 3, 20, 40, [0xffd88a, 0xe06a7a]);
    p.fill(0x6fc0e8, (m) => m.rect(78, 13, 10, 7).rect(88, 27, 10, 7), { clip: true, alpha: 0.7 });
    rays(p, 88, 10, 0xffd890, [1.0, 1.35, 1.8, 2.15], 0.08, 110, 0.13);
    banner(p, 40, 6, 18, 38, 0x7a3aa0, 0xf2c14a, crownEmblem(p, 0xf2c14a)); banner(p, 118, 6, 18, 38, 0x7a3aa0, 0xf2c14a, crownEmblem(p, 0xf2c14a));
    torch(p, 24, 28); torch(p, 151, 28);
    chair(p, 88, 66, 1.05);
    figure(p, 88, 74, { s: 1.95, cloth: 0xb8323c, cape: 0xf4ead8, hair: 0x8a5a34, beard: 0x9a6438, hat: 'crown', face: 0, left: [-2.6, 2.6], right: [3.2, 1], belt: 0xf2c14a });
    figure(p, 50, 78, { s: 1.85, cloth: 0x3a7a5a, robe: true, hair: 0xd8dae2, beard: 0xe8eaf0, face: 1, right: [2.8, 2], left: [-1, 4], hat: 'cap', hatTone: 0x2a5a44 });
    figure(p, 126, 78, { s: 1.85, cloth: 0x8a94a8, hair: 0x3a2420, face: -1, left: [-3, 1.6], right: [1.2, 4.4], cape: 0x3a5aa0, mood: 'grim' });
    // Kartentisch
    p.fill(0x1a0e20, (m) => m.ellipse(88, 90, 56, 5), { alpha: 0.4 });
    p.part(0x8f5a34, (m) => m.poly([44, 70], [132, 70], [146, 82], [30, 82]), { round: 2 });
    p.part(0x6b4028, (m) => m.rect(30, 82, 116, 5).rect(38, 87, 6, 9).rect(132, 87, 6, 9), { round: 1.6 });
    p.part(0xf0dcaa, (m) => m.poly([64, 71], [116, 71], [122, 80], [56, 80]), { round: 1 });
    p.fill(0x8fb866, (m) => m.ellipse(78, 75, 9, 2.4).ellipse(104, 77, 8, 2), { clip: true }); p.fill(0x5aa8d8, (m) => m.path(1.4, [68, 79], [84, 78], [92, 73], [108, 72]), { clip: true });
    p.part(0xc8323c, (m) => m.poly([84, 69], [90, 71], [84, 73]), { round: 1 }); p.fill(0x3a2030, (m) => m.rect(83, 69, 1, 8));
    p.part(0x3a6ac0, (m) => m.poly([105, 70], [111, 72], [105, 74]), { round: 1 }); p.fill(0x3a2030, (m) => m.rect(104, 70, 1, 7));
    candle(p, 50, 79); candle(p, 126, 79);
    // Räte im Vordergrund (Rückenansicht)
    figure(p, 22, 95, { s: 2.1, cloth: 0xc88a34, robe: true, hair: 0x5a3424, face: 1, right: [3.6, 1.4], left: [-1, 4], hat: 'feather', hatTone: 0x8a4a20 });
    figure(p, 156, 95, { s: 2.1, cloth: 0x4a4fa0, robe: true, hair: 0xb8743a, face: -1, left: [-2.4, 2.4], right: [1.4, 4.4], itemBack: (q, x, y, s) => { q.part(0xf6e6bc, (m) => m.rect(x - 2 * s, y - 2.4 * s, 3.4 * s, 4.6 * s), { round: 1 }); q.fill(0x8a6a50, (m) => m.rect(x - 1.4 * s, y - s, 2.2 * s, 1).rect(x - 1.4 * s, y + 0.4 * s, 2.2 * s, 1)); } });
    vignette(p, 0x0c0820, 0.5);
  },

  plague: (p) => {
    sky(p, [[0, 0x1c2a34], [34, 0x3a5450], [66, 0x7a9470]]);
    glow(p, 132, 18, 40, 0xc8e8a0, 0.5); p.fill(0xdfe8b8, (m) => m.ellipse(132, 18, 8)); p.fill(0xc0cc98, (m) => m.ellipse(134, 20, 2).ellipse(129, 16, 1.4));
    cloud(p, 126, 25, 40, 0x4a645c, 4, 0.45); cloud(p, 44, 14, 60, 0x34494a, 6, 0.45);
    const murk = { tint: 0x24403c, amount: 0.42 };
    building(p, 'stonehouse', 0, 92, 58, { tint: 0x4a6a60, amount: 0.7 }); building(p, 'woodhouse', 1, 138, 62, { tint: 0x3a5a52, amount: 0.62 });
    building(p, 'woodhouse', 1, 34, 80, murk); building(p, 'burgherhouse', 1, 164, 82, { ...murk, lit: 0.6 });
    for (let y = 70; y < H; y++) for (let x = 0; x < W; x++) {
      const row = Math.floor((y - 70) / 4), u = x + (row % 2) * 4, edge = 74 - Math.sin(((x - 40) / 100) * Math.PI) * 8;
      if (y > edge && !(p.alpha(x, y) && x < 62 && y < 80 - Math.abs(x - 34) / 2) && !(x > 134 && y < 82 - Math.abs(x - 164) / 2)) p.set(x, y, (y - 70) % 4 === 3 || u % 8 === 7 ? 0x3a4a4a : blend(0x55686a, 0x66787a, noise(Math.floor(u / 8), row, 4)));
    }
    // Warnkreuz und Karren
    p.fill(0xd03a34, (m) => m.line(44, 62, 53, 71, 2.4).line(53, 62, 44, 71, 2.4));
    p.part(0x6b5040, (m) => m.poly([108, 76], [138, 74], [140, 80], [110, 83]).line(138, 76, 152, 72, 1.8), { round: 1.6 }); p.part(0x4a3830, (m) => m.arc(120, 85, 4.6, 2), { round: 1 }); p.fill(0x4a3830, (m) => m.line(115, 85, 125, 85, 1).line(120, 80, 120, 90, 1));
    p.part(0xb8b49a, (m) => m.ellipse(117, 74, 7, 3.4).ellipse(128, 73, 7, 3.4), { round: 2.6 });
    // Nebelschwaden
    for (let y = 56; y < H; y++) for (let x = 0; x < W; x++) {
      const n = noise(Math.floor((x + y * 3) / 22), Math.floor(y / 5), 9) * 0.6 + noise(Math.floor((x - y) / 9), Math.floor(y / 3), 10) * 0.3;
      if (bayer(x, y) < n * 0.62 - 0.16) p.set(x, y, 0xa8c890, 0.34);
    }
    // Pestdoktor
    figure(p, 82, 93, { s: 2.7, cloth: 0x4a3f58, robe: true, cape: 0x322a42, hat: 'plague', hatTone: 0x2a2030, skin: 0xe8dcc0, face: 1, left: [-2.6, 1.4], right: [3.6, 1.8], belt: 0x8a5a34,
      itemBack: (q, x, y, s) => q.part(0x7a5030, (m) => m.line(x, y - 4 * s, x - 0.6 * s, y + 8.6 * s, 1.1 * s), { round: 1 }),
      item: (q, x, y, s) => { q.fill(0x2a2030, (m) => m.rect(x - 0.4 * s, y, s, 2 * s)); q.part(0x4a4048, (m) => m.rect(x - 1.8 * s, y + 2 * s, 3.6 * s, 4.4 * s), { round: 1 }); q.fill(0xffe28a, (m) => m.rect(x - 1.1 * s, y + 2.8 * s, 2.2 * s, 2.8 * s)); } });
    // Schnabelmaske
    p.part(0xe8dcc0, (m) => m.poly([80, 53], [88, 52], [92, 55], [102, 63], [91, 62], [82, 62]), { round: 2.4 });
    p.fill(0x1c2a2c, (m) => m.ellipse(87.5, 56, 2.2)); p.dots(0x8fffc0, 87, 55, 87, 56);
    p.part(0x2a2030, (m) => m.ellipse(82, 50, 13, 2.8).rect(76, 40, 13, 9), { round: 2 });
    glow(p, 97, 82, 34, 0xffd060, 0.75);
    // Ratten
    for (const [x, y, f] of [[26, 90, 1], [146, 92, -1]] as const) { p.part(0x4a4048, (m) => m.ellipse(x, y, 4, 2).ellipse(x + 4 * f, y - 0.4, 2, 1.5), { round: 1.6 }); p.fill(0x9a7a78, (m) => m.path(0.9, [x - 4 * f, y], [x - 8 * f, y - 1], [x - 10 * f, y + 1])); p.dots(0xff6a5a, x + 5 * f, y - 1); }
    p.part(0x20202c, (m) => m.ellipse(20, 41, 3.4, 2.2).ellipse(23, 38.6, 1.7).poly([17, 41], [12, 45], [18, 43]), { round: 1.4 }); p.dots(0xe0a030, 25, 39);
    vignette(p, 0x081410, 0.55);
  },

  feast: (p) => {
    hall(p, 0x7a5f58, 56, 0x7a5238, 9);
    p.fill(0x4a2e28, (m) => m.rect(0, 0, W, 4).poly([0, 4], [14, 4], [0, 20]).poly([176, 4], [162, 4], [176, 20]));
    banner(p, 34, 5, 16, 32, 0x2f7a54, 0xf2c14a, crownEmblem(p, 0xf2c14a)); banner(p, 126, 5, 16, 32, 0x2f7a54, 0xf2c14a, crownEmblem(p, 0xf2c14a));
    torch(p, 18, 26); torch(p, 157, 26);
    // Kamin
    p.part(0x9a8a88, (m) => m.poly([64, 56], [64, 22], [60, 22], [62, 15], [114, 15], [116, 22], [112, 22], [112, 56]), { round: 3 });
    p.fill(0x24121c, (m) => m.ellipse(88, 36, 17, 11).rect(71, 36, 34, 20));
    fire(p, 88, 55, 2.1);
    p.part(0xd8a040, (m) => m.poly([80, 5], [96, 5], [96, 10], [88, 14], [80, 10]), { round: 2 });
    // Gäste hinter der Tafel
    const guest = (x: number, o: Parameters<typeof figure>[3]): void => figure(p, x, 82, { s: 1.95, ...o });
    guest(24, { cloth: 0x4a7ab8, hair: 0x6b4226, beard: 0x7a4a2a, face: 1, right: [2.8, -3.4], item: mug });
    guest(50, { cloth: 0xc84a5a, hair: 0xd8943a, face: 1, left: [-2.6, 1.4], right: [2, 3] });
    chair(p, 88, 80, 0.98);
    guest(88, { cloth: 0x7a2f9a, cape: 0xf4ead8, hair: 0x8a5a34, beard: 0x8a5a34, hat: 'crown', face: 0, left: [-3.4, 1], right: [3.4, -1.6], item: (q, x, y, s) => { q.part(0xffc93a, (m) => m.poly([x - 1.8 * s, y - 4 * s], [x + 1.8 * s, y - 4 * s], [x + 0.8 * s, y - s], [x - 0.8 * s, y - s]).rect(x - 0.4 * s, y - s, s, 1.6 * s), { round: 1.4 }); } });
    guest(126, { cloth: 0x3f8a5a, hair: 0x3a2420, hat: 'feather', hatTone: 0xa83a4a, face: -1, left: [-2.8, -3], right: [2, 3], itemBack: mug });
    guest(152, { cloth: 0xd8923a, hair: 0x9a5a30, hat: 'kerchief', hatTone: 0xf4ead0, face: -1, left: [-2, 3], right: [2.4, 1] });
    // Tafel
    p.part(0xf6eedc, (m) => m.poly([8, 72], [168, 72], [176, 80], [0, 80]), { round: 1.4 });
    p.part(0xe8dcc4, (m) => m.rect(0, 80, 176, 9), { round: 2 });
    p.fill(0xb8323c, (m) => { m.rect(0, 86, 176, 1); for (let x = 2; x < 176; x += 10) m.poly([x, 80], [x + 8, 80], [x + 4, 84]); });
    p.fill(0x4a2e28, (m) => m.rect(0, 89, 176, 7)); p.fill(0x6b4430, (m) => m.rect(0, 92, 176, 1));
    // Speisen
    p.part(0xc8ccd8, (m) => m.ellipse(88, 76, 20, 3.4), { round: 1.6 });
    p.part(0xb8642c, (m) => m.ellipse(87, 69, 13, 6.4).ellipse(100, 67, 5, 4.4), { round: 5 }); p.part(0xd88a44, (m) => m.ellipse(102.6, 68.6, 2.4, 2), { round: 1.4 }); p.part(0xe03a3a, (m) => m.ellipse(105.4, 69, 1.6), { round: 1.4 });
    p.fill(0xf0b070, (m) => m.arc(86, 69, 9, 1.2, 200, 290), { clip: true }); p.part(0x5fa83c, (m) => { for (const x of [70, 74, 78, 96, 101, 105]) m.ellipse(x, 75, 2.4, 1.5); }, { round: 1.4 });
    goods(p, 'bread', 58, 82); goods(p, 'ale', 32, 81); goods(p, 'food', 124, 82); goods(p, 'meat', 150, 82);
    candle(p, 70, 74); candle(p, 108, 74); candle(p, 12, 76); candle(p, 166, 76);
    glow(p, 88, 60, 90, 0xffa040, 0.24, 50);
    vignette(p, 0x14080c, 0.5);
  },

  dragon: (p) => {
    sky(p, [[0, 0x2a1838], [28, 0x7a2a44], [56, 0xe0653a], [70, 0xffb050]]);
    cloud(p, 30, 14, 60, 0x5a2a48, 3, 0.5); cloud(p, 150, 18, 60, 0x6a2e48, 5, 0.5); cloud(p, 112, 48, 50, 0xb04a40, 7, 0.45);
    peak(p, 150, 26, 74, 44, 0x5a3a58, { haze: 0xd0603c, seed: 4 }); peak(p, 14, 34, 74, 34, 0x5a3a58, { haze: 0xd0603c, seed: 7 });
    hill(p, 74, 0x5a4a3c, { amp: 6, scale: 44, seed: 3, rim: 0.3 });
    // Drache im Sturzflug, Kopf nach rechts
    const skin = 0xb8343c, wing = 0xe0703c;
    const membrane = (flip: boolean): void => {
      const X = (x: number): number => (flip ? 112 - x : x), tone = flip ? scaleColor(wing, 0.7) : wing;
      p.part(tone, (m) => m.poly([X(62), 40], [X(50), 14], [X(34), 3], [X(10), 6], [X(18), 14], [X(8), 22], [X(22), 26], [X(18), 36], [X(34), 34], [X(36), 44], [X(48), 41], [X(58), 47]), { round: 2.6 });
      p.part(scaleColor(skin, flip ? 0.75 : 1), (m) => m.path(3, [X(62), 42], [X(50), 13], [X(34), 3]).line(X(34), 3, X(10), 6, 2, 1).line(X(48), 13, X(9), 22, 1.8, 0.9).line(X(49), 14, X(19), 36, 1.8, 0.9).line(X(50), 15, X(37), 43, 1.8, 0.9), { round: 1.4 });
    };
    membrane(true);
    p.part(skin, (m) => { const tail: [number, number][] = [[52, 48], [40, 56], [28, 58], [18, 53], [12, 45]]; tail.forEach(([x, y], i) => { if (i) m.line(tail[i - 1]![0], tail[i - 1]![1], x, y, 8 - i * 1.6, 6.4 - i * 1.4); }); m.poly([14, 47], [5, 42], [10, 36], [16, 42]); }, { round: 3 });
    p.part(skin, (m) => m.ellipse(60, 46, 15, 9).line(70, 42, 80, 32, 9, 7).line(80, 32, 92, 31, 7, 6.4), { round: 5 });
    p.part(0xf0b060, (m) => m.path(4, [50, 52], [62, 52], [72, 46], [79, 38]), { round: 2, edge: false, clip: true });
    p.fill(0x9a4a34, (m) => { for (const [x, y] of [[54, 50], [59, 51], [64, 50], [69, 47], [73, 43]] as const) m.rect(x, y, 1, 4); }, { clip: true });
    p.part(skin, (m) => m.line(52, 53, 48, 61, 4, 2.6).line(66, 53, 68, 61, 4, 2.6), { round: 2 }); p.fill(0xf6ead0, (m) => m.rect(45, 61, 2, 2).rect(48, 62, 2, 2).rect(66, 62, 2, 2).rect(69, 61, 2, 2));
    p.part(skin, (m) => m.poly([84, 25], [94, 23], [108, 27], [112, 31], [104, 33], [96, 33], [90, 38], [84, 35]).poly([92, 35], [104, 37], [108, 41], [96, 41], [88, 38]), { round: 3 });
    p.part(0xf6ead0, (m) => m.line(87, 25, 78, 18, 2.6, 1).line(91, 24, 85, 15, 2.4, 1), { round: 1.2 });
    p.fill(0xf6ead0, (m) => { for (let x = 47; x < 80; x += 6) { const y = x < 70 ? 37 : 37 - (x - 68); m.poly([x, y + 2], [x + 2, y - 3], [x + 4, y + 1]); } });
    p.fill(0xffe04a, (m) => m.rect(95, 27, 3, 2)); p.fill(0x20101c, (m) => m.rect(96, 27, 1, 2)); p.fill(0xffffff, (m) => m.rect(101, 33, 1, 2).rect(105, 32, 1, 2).rect(99, 36, 1, 1).rect(103, 37, 1, 1));
    membrane(false);
    // Dorf unter Feuer
    const hot = { tint: 0x5a1c24, amount: 0.3, lit: 1 };
    building(p, 'stonehouse', 1, 130, 86, hot); building(p, 'woodhouse', 1, 162, 88, hot); building(p, 'hut', 1, 100, 92, hot);
    // Feuerstrahl
    const jet = (tone: number, a: number, b: number, seed: number): void => { p.fill(tone, (m) => m.where((x, y) => { const t = (x - 108) / 44; if (t < 0 || t > 1) return false; const cy = 35 + t * t * 22 + t * 6; return Math.abs(y - cy) < a + t * b + (noise(Math.floor(x / 3), Math.floor(y / 3), seed) - 0.5) * 5 * t; })); };
    jet(0xd8361f, 2.4, 11, 2); jet(0xff7a22, 1.8, 7.6, 3); jet(0xffc040, 1.2, 4.6, 4); jet(0xfff4b0, 0.7, 2, 5);
    glow(p, 142, 58, 44, 0xff7a2a, 0.5);
    fire(p, 134, 60, 0.95, false); fire(p, 158, 64, 1.05, false); fire(p, 146, 66, 0.8, false);
    smoke(p, 156, 48, 8, 0x3a2030, 0.5, 4, 0.6);
    const dark = { tint: 0x3a1428, amount: 0.3 };
    figure(p, 22, 92, { s: 1.5, cloth: 0x5a6a90, hat: 'helm', hatTone: 0xb8c4d6, legs: 0x3a3448, face: 1, right: [2.8, 0.6], left: [-1.4, 3.6], item: lance, ...dark });
    figure(p, 40, 93, { s: 1.5, cloth: 0x7a8aa8, cape: 0xb8323c, hat: 'helm', hatTone: 0xc8d4e4, legs: 0x3a3448, face: 1, right: [3, -1], left: [-2, 3], item: blade(3, -8), ...dark });
    figure(p, 60, 93, { s: 1.45, cloth: 0x4a7a4a, hat: 'hood', hatTone: 0x3f6a40, legs: 0x3a3448, face: 1, walk: true, right: [3.4, -2.4], left: [2, -0.6], ...dark });
    flecks(p, 80, [0xffd45a, 0xff8a2a, 0xffb040], [60, 24, 116, 70], 6);
    foreground(p, 0x1c0f1c, 5, 6);
    vignette(p, 0x120614, 0.5);
  },

  magic: (p) => {
    sky(p, [[0, 0x100c30], [36, 0x2c1f66], [66, 0x5a3a9a]]);
    stars(p, 100, 58, 12);
    // Polarlicht
    for (let x = 0; x < W; x++) for (let k = 0; k < 2; k++) {
      const top = 8 + k * 9 + Math.sin(x / 19 + k * 2) * 6 + Math.sin(x / 7 + k) * 1.6;
      for (let y = 0; y < 26; y++) if (bayer(x, Math.floor(top) + y) < (1 - y / 26) * 0.75) p.set(x, top + y, k ? 0xb060ff : 0x3fe8c0, 0.32);
    }
    moon(p, 150, 17, 6);
    const h = hill(p, 70, 0x2f3f70, { amp: 7, scale: 48, seed: 5, rim: 0.12 });
    pineLine(p, h, 0x1c2854, { seed: 7, size: 11, gap: 6 });
    hill(p, 80, 0x2c4a68, { amp: 6, scale: 60, seed: 9, rim: 0.14 });
    // Steinkreis
    const stone = (x: number, y: number, w: number, ht: number, rune: number): void => {
      p.fill(0x0c1030, (m) => m.ellipse(x, y, w * 0.8, 2), { alpha: 0.5 });
      p.part(0x7078a0, (m) => m.poly([x - w / 2, y], [x - w / 2 + 1, y - ht + 2], [x - 1, y - ht], [x + w / 2 - 1, y - ht + 3], [x + w / 2, y]), { round: 3 });
      p.fill(rune, (m) => m.path(1.1, [x - 1.5, y - ht + 7], [x + 1.5, y - ht + 10], [x - 1.5, y - ht + 13], [x + 1.5, y - ht + 16])); glow(p, x, y - ht + 11, 11, rune, 0.7);
    };
    stone(50, 76, 10, 30, 0x5ff0e0); stone(126, 76, 10, 32, 0x5ff0e0); stone(30, 82, 12, 34, 0xc08aff); stone(148, 82, 12, 36, 0xc08aff);
    // Portal
    const cx = 88, cy = 46;
    glow(p, cx, cy, 58, 0xa050ff, 0.85);
    for (let y = 12; y < 82; y++) for (let x = 54; x < 122; x++) {
      const u = (x + 0.5 - cx) / 22, v = (y + 0.5 - cy) / 29, r = Math.hypot(u, v), a = Math.atan2(v, u);
      if (r > 1) continue;
      const swirl = Math.sin(a * 3 + r * 11), t = r + swirl * 0.1 + (bayer(x, y) - 0.5) * 0.16;
      p.set(x, y, t < 0.24 ? 0xffffff : t < 0.42 ? 0xbffcff : t < 0.6 ? 0x5fe0f4 : t < 0.78 ? 0x7a7aff : t < 0.92 ? 0xb45aff : 0xf0b0ff);
    }
    p.fill(0xf8e0ff, (m) => m.where((x, y) => { const r = Math.hypot((x - cx) / 23, (y - cy) / 30); return r > 0.96 && r < 1.04 + noise(Math.floor(x / 2), Math.floor(y / 2), 3) * 0.12; }));
    // Leuchtkreis am Boden
    p.fill(0xc89aff, (m) => m.where((x, y) => { const r = Math.hypot((x - cx) / 48, (y - 85) / 8); return (r > 0.92 && r < 1.02) || (r > 0.72 && r < 0.78); }), { alpha: 0.85 });
    glow(p, cx, 84, 56, 0xa060ff, 0.5, 14);
    // Schwebende Kristalle
    for (const [x, y, c, s] of [[52, 30, 0x6ff0ff, 1], [126, 26, 0xff8af0, 1.1], [40, 46, 0xc08aff, 0.8], [138, 42, 0x6ff0ff, 0.8], [108, 10, 0xc08aff, 0.7]] as const) {
      p.part(c, (m) => m.poly([x, y - 6 * s], [x + 3.4 * s, y], [x, y + 6 * s], [x - 3.4 * s, y]), { round: 1.6 }); p.fill(0xffffff, (m) => m.line(x - 1, y - 3 * s, x - 1, y + 1, 1)); glow(p, x, y, 13 * s, c, 0.6);
    }
    figure(p, cx, 92, { s: 2.2, cloth: 0x3f2f9a, robe: true, cape: 0x5a3ac0, hair: 0xe8c86a, face: 0, left: [-4, -2.4], right: [4, -2.8], belt: 0xffd76a, hat: 'wizard', hatTone: 0x4f38b8, item: (q, x, y, s) => { q.part(0x8a5a40, (m) => m.line(x, y + 9 * s, x, y - 6 * s, 1.2 * s), { round: 1 }); q.part(0x7ff4ff, (m) => m.ellipse(x, y - 7.4 * s, 2 * s), { round: 2 }); } });
    glow(p, 101, 47, 15, 0x8ff4ff, 0.8);
    for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 24 + noise(i, 1, 2) * 40; p.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, i % 3 ? 0xe0b0ff : 0x9ff8ff); }
    nature(p, 'mushrooms', 3, 20, 90); nature(p, 'mushrooms', 3, 160, 88);
    foreground(p, 0x120f38, 7, 8);
    vignette(p, 0x06041a, 0.5);
  },

  battle: (p) => {
    sky(p, [[0, 0x5a4a70], [26, 0xc87a68], [54, 0xffc080]]);
    sun(p, 88, 34, 9, 0xffeab0, 0xffa860, 70);
    cloud(p, 34, 18, 60, 0xb07a80, 3, 0.35); cloud(p, 146, 14, 60, 0xb07a80, 6, 0.35);
    hill(p, 54, 0x8a7a68, { amp: 7, scale: 44, seed: 4 });
    // Heere als Silhouettenreihen
    const host = (from: number, to: number, y: number, tone: number, seed: number, flags: number): void => {
      for (let x = from; x < to; x += 4) {
        const j = noise(x, 1, seed) * 3, by = y + j;
        p.fill(tone, (m) => m.rect(x, by - 5, 3, 7).ellipse(x + 1.5, by - 6.4, 1.6)); p.set(x + 1, by - 8, 0xdfe6f0);
        p.fill(0x4a3440, (m) => m.line(x + 3, by, x + 3 + (from < 88 ? 3 : -3), by - 17 - j, 0.8)); p.set(x + 3 + (from < 88 ? 3 : -3), by - 18 - j, 0xf0f4fa);
        if (Math.floor((x - from) / 4) % 5 === 2) { p.fill(0x3a2838, (m) => m.rect(x, by - 27, 1, 22)); p.part(flags, (m) => m.poly([x + 1, by - 27], [x + 10, by - 25], [x + 7.4, by - 22.6], [x + 10, by - 19.6], [x + 1, by - 19]), { round: 1.6 }); }
      }
    };
    host(-2, 66, 58, 0x3a4a80, 2, 0x3a6ad0); host(108, 176, 58, 0x7a2f38, 3, 0xd03a3a);
    hill(p, 68, 0x8a7a4c, { amp: 5, scale: 52, seed: 8 });
    host(-2, 50, 68, 0x2f4488, 5, 0x3a6ad0); host(124, 176, 68, 0x8a2a34, 6, 0xd03a3a);
    p.fill((x, y) => (noise(x >> 1, y >> 1, 4) > 0.7 ? 0x6a5438 : bayer(x, y) > 0.5 ? 0x82683f : 0x8a7044), (m) => m.poly([0, 76], [60, 71], [118, 71], [176, 76], [176, 96], [0, 96]));
    // Pfeilhagel
    for (let i = 0; i < 16; i++) { const t = noise(i, 1, 7), x = 34 + t * 108, y = 34 - Math.sin(t * Math.PI) * 24 + noise(i, 2, 7) * 10, d = (t - 0.5) * 5; p.fill(0x3a2430, (m) => m.line(x - 4, y - d, x + 3, y + d, 0.9)); p.set(x + 4, y + d, 0xffffff); }
    for (const [x, n] of [[72, 4], [100, 7], [88, 9]] as const) smoke(p, x, 74, 5, 0xc8a888, 0.4, n, 0.55);
    // Ritter zu Pferd gegen Schildträger
    beast(p, 48, 93, 1.55, 0x9a6440, 'horse', 0x3a6ad0);
    figure(p, 47, 85, { s: 1.6, cloth: 0xb8c4d6, cape: 0x3a6ad0, hat: 'helm', hatTone: 0xc8d4e4, face: 1, sit: true, left: [0.6, 3], right: [3.4, -1.4], skin: 0xe8b484, item: (q, x, y, s) => { q.part(0x9a6a3a, (m) => m.line(x - 5 * s, y + 1.6 * s, x + 10 * s, y - 2.4 * s, 1.5 * s, 0.9 * s), { round: 1 }); } });
    p.part(0xe6f0fa, (m) => m.poly([71, 60], [81, 58.4], [72, 63.4]), { round: 1 });
    p.part(0x3a6ad0, (m) => m.poly([44, 59], [46, 52], [52, 50], [51, 57]), { round: 1.4 });
    figure(p, 112, 92, { s: 1.95, cloth: 0xb8323c, hat: 'helm', hatTone: 0x9aa4b8, legs: 0x4a3440, face: -1, left: [-3.4, 2], right: [2.6, -3], belt: 0x5a3a2a, mood: 'grim', item: blade(-5, -7), itemBack: (q, x, y, s) => { q.part(0xd8a040, (m) => m.ellipse(x - 0.6 * s, y, 3.6 * s, 4.4 * s), { round: 1.6 }); q.part(0xc23a40, (m) => m.ellipse(x - 0.6 * s, y, 2.4 * s, 3.2 * s), { round: 2, edge: false }); } });
    figure(p, 140, 90, { s: 1.75, cloth: 0xc84a40, hat: 'helm', hatTone: 0x9aa4b8, legs: 0x4a3440, face: -1, walk: true, left: [-3, 0.6], right: [1.6, 3], itemBack: (q, x, y, s) => { q.part(0x8a5a30, (m) => m.line(x - 10 * s, y - 2 * s, x + 5 * s, y + 1.6 * s, 1.2 * s), { round: 1 }); q.part(0xe6f0fa, (m) => m.line(x - 10 * s, y - 2 * s, x - 13 * s, y - 2.8 * s, 2 * s, 0.7 * s), { round: 1 }); } });
    figure(p, 14, 92, { s: 1.75, cloth: 0x3a62b8, hat: 'helm', hatTone: 0xc8d4e4, legs: 0x3a3a58, face: 1, walk: true, right: [3, -2], left: [-1.6, 3], item: blade(4, -7) });
    figure(p, 162, 94, { s: 1.75, cloth: 0xa82f38, hat: 'helm', hatTone: 0x9aa4b8, legs: 0x4a3440, face: -1, left: [-2.4, -2.4], right: [1.6, 3], itemBack: blade(-4, -7) });
    p.fill(0xffffff, (m) => m.line(82, 58, 88, 58, 1).line(85, 55, 85, 61, 1)); glow(p, 85, 58, 14, 0xfff0b0, 0.8);
    foreground(p, 0x3a2a24, 3, 6);
    vignette(p, 0x24101c, 0.45);
  },

  dynasty: (p) => {
    hall(p, 0xc4a894, 62, 0xa87860, 6);
    for (const x of [8, 168]) p.part(0xf0e4d0, (m) => m.rect(x - 6, 0, 12, 60).rect(x - 9, 56, 18, 7).rect(x - 9, 3, 18, 5), { round: 3 });
    archWindow(p, 73, 0, 30, 46, [0xfff6cc, 0xffd080]);
    glow(p, 88, 20, 80, 0xffe890, 0.55);
    // Ahnenbilder
    const portrait = (x: number, cloth: number, hair: number, crown: boolean): void => {
      p.part(0xe0a834, (m) => m.rect(x, 10, 24, 30), { round: 2 }); p.fill(0x3f5a58, (m) => m.rect(x + 3, 13, 18, 24)); p.fill(0x567470, (m) => m.ellipse(x + 12, 22, 8, 9));
      p.part(cloth, (m) => m.poly([x + 4, 37], [x + 6, 30], [x + 12, 28], [x + 18, 30], [x + 20, 37]), { round: 2 }); p.part(hair, (m) => m.ellipse(x + 12, 23, 5, 5.4), { round: 2 }); p.part(0xf0bb8a, (m) => m.ellipse(x + 12, 24, 3.4, 4), { round: 2, edge: false });
      p.dots(0x2a1a30, x + 10, 24, x + 13, 24); if (crown) p.fill(0xffcf4a, (m) => m.grid(x + 8, 16, ['#..#..#', '#######', '#######']));
    };
    portrait(18, 0x8a2a3c, 0xc8ccd6, true); portrait(46, 0x2f5a9a, 0x5a3424, true); portrait(106, 0x3f7a4a, 0xd8943a, true); portrait(134, 0x6a3a8a, 0x3a2420, true);
    chair(p, 88, 70, 1.05);
    p.part(0xb8303f, (m) => m.poly([74, 66], [102, 66], [130, 96], [46, 96]), { round: 1 }); p.fill(0xf2c14a, (m) => m.line(76, 66, 51, 96, 1.4).line(100, 66, 125, 96, 1.4));
    rays(p, 88, 0, 0xfff4c4, [1.1, 1.4, 1.74, 2.04], 0.08, 110, 0.18);
    // Höflinge
    const court = (x: number, y: number, o: Parameters<typeof figure>[3]): void => figure(p, x, y, { s: 1.6, ...o });
    court(16, 88, { cloth: 0x3f7a5a, robe: true, hair: 0x9a5a30, face: 1, left: [0, 2], right: [1.6, 2] }); court(36, 84, { cloth: 0x4a5aa8, hair: 0x3a2420, beard: 0x3a2420, legs: 0x3a3448, face: 1, right: [2.8, -1], left: [-1, 4] });
    court(142, 84, { cloth: 0xc88a34, robe: true, hair: 0x6b3424, hat: 'kerchief', hatTone: 0xf4ead0, face: -1, left: [-1.6, 2], right: [0, 2] }); court(160, 88, { cloth: 0x8a94a8, hat: 'helm', hatTone: 0xc8d4e4, legs: 0x4a4a68, face: -1, left: [-2.2, 2], itemBack: lance });
    // Alter König krönt die Erbin
    figure(p, 72, 88, { s: 2.3, cloth: 0xa82a3c, robe: true, cape: 0xf4ead8, hair: 0xe4e6ee, beard: 0xf0f2f8, face: 1, left: [2.4, -0.6], right: [5, -1.6], belt: 0xf2c14a });
    figure(p, 101, 92, { s: 1.95, cloth: 0xf0ead8, robe: true, cape: 0x3a62b8, hair: 0x8f4a26, face: -1, left: [-0.6, 2], right: [0.2, 2], belt: 0xf2c14a });
    p.part(0xffc93a, (m) => m.poly([94, 50], [97, 53], [101, 47], [105, 53], [108, 50], [107, 58], [95, 58]), { round: 1.6 }); p.dots(0xe0344a, 101, 55, 100, 55).dots(0x4d8ef0, 97, 55, 104, 55);
    glow(p, 101, 53, 22, 0xffe070, 0.9);
    p.fill(0xffffff, (m) => m.rect(99, 45, 5, 1).rect(101, 43, 1, 5).rect(109, 48, 1, 1).rect(92, 47, 1, 1));
    flecks(p, 44, [0xffd45a, 0xfff2b8, 0xf08a9a], [30, 2, 116, 60], 8, 0.9);
    vignette(p, 0x341428, 0.42);
  },
};

function mug(q: Pix, x: number, y: number, s: number): void {
  q.part(0xb8743a, (m) => m.rect(x - 1.4 * s, y - 3 * s, 3 * s, 3.6 * s), { round: 1 });
  q.fill(0xfff4d6, (m) => m.rect(x - 1.4 * s, y - 3.8 * s, 3 * s, 1.4 * s));
}
