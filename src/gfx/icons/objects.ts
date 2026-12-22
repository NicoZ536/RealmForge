import type { Pix } from '../pixel';

/** Gemeinsame Farbwelt der Icons. */
export const C = {
  wood: 0xb5773c, woodDark: 0x7d4c28, woodLight: 0xe0ac68, steel: 0xb8c8d8, iron: 0x76869c, gold: 0xf5b82e, copper: 0xe0763a,
  silver: 0xd3dff0, red: 0xd8392f, crimson: 0xa92638, blue: 0x3d74d6, navy: 0x34509c, green: 0x55a63a, leaf: 0x6dbb3c, forest: 0x2f7d46,
  purple: 0x8a55d6, cream: 0xf6e6c2, paper: 0xf0d9a4, white: 0xf4f3ee, stone: 0xa3a5ac, skin: 0xf2bd8c, brown: 0x8a5530, leather: 0xb0662f,
  cyan: 0x4fc9e8, water: 0x3d9ff0, night: 0x3b3a78, fire: 0xff8a2a, dark: 0x2a1c34, straw: 0xe8bf55,
} as const;

export function star(cx: number, cy: number, r: number, inner = 0.45, points = 5): [number, number][] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points - Math.PI / 2, q = i % 2 === 0 ? r : r * inner;
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
  });
}

/** Kleines vierstrahliges Funkeln. */
export function glint(p: Pix, x: number, y: number, size = 2, c = 0xffffff): void {
  // Knapp unter der Deckkraftschwelle von outline(): Funkeln bekommt keine Kontur.
  const a = 0.78;
  p.set(x, y, 0xffffff, a);
  for (let i = 1; i <= size; i++) for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i]] as const) p.set(x + dx, y + dy, c, i === size ? a * 0.7 : a);
}

export function coin(p: Pix, cx: number, cy: number, r: number, tone: number = C.gold): void {
  p.part(tone, (m) => m.ellipse(cx, cy, r), { round: 1.6 });
  if (r >= 4) p.part(tone, (m) => m.ellipse(cx, cy, r - 1.7), { round: 1, edge: false, bias: -0.25 });
}

/** Liegende Münze (Stapelscheibe) mit Unterkante bei y. */
export function disc(p: Pix, cx: number, y: number, rx: number, tone: number = C.gold): void {
  p.part(tone, (m) => m.ellipse(cx, y - 1.6, rx, 2.1).rect(cx - rx, y - 3.6, rx * 2, 2).ellipse(cx, y - 3.6, rx, 2.1), { round: 2, bias: -0.18 });
  p.part(tone, (m) => m.ellipse(cx, y - 3.6, rx, 2.1), { round: 0, edge: false, bias: 0.3 });
}

export function axe(p: Pix, tone: number = C.steel): void {
  p.part(C.wood, (m) => m.line(6, 21.4, 17.6, 2.8, 2.8), { round: 1.6 });
  p.part(tone, (m) => m.poly([17.2, 6.8], [13.6, 5.4], [11.4, 1], [6.6, 3], [3.8, 7.4], [3.8, 12.6], [8.8, 11], [13.4, 13]), { round: 2.4 });
  p.fill(0xf4fbff, (m) => m.path(1.1, [10.6, 1.6], [6.9, 3.6], [4.4, 7.4], [4.2, 11.6]), { clip: true });
}

export function pickaxe(p: Pix, tone: number = C.steel): void {
  p.part(C.wood, (m) => m.line(5, 20.5, 16, 7.5, 2.8), { round: 1.6 });
  p.part(tone, (m) => m.poly([4.5, 4.6], [10, 2.6], [16, 3.6], [20.6, 8.2], [21.8, 14], [20.6, 19], [18.6, 13], [15.6, 9], [11, 6.2]), { round: 2 });
  p.part(C.woodDark, (m) => m.line(14.6, 9, 17.4, 5.8, 3.4), { round: 1.6 });
}

export function hammer(p: Pix, tone: number = C.steel): void {
  p.part(C.wood, (m) => m.line(5, 20.5, 14.5, 10, 3), { round: 1.6 });
  p.part(tone, (m) => m.poly([9.2, 6], [13.4, 2.2], [21.6, 10.6], [17.6, 14.8]), { round: 2.6 });
  p.part(tone, (m) => m.line(12, 8.6, 16, 4.6, 1.2), { round: 1, edge: false, clip: true, bias: 0.4 });
}

export function sword(p: Pix, tone: number = C.steel, grip: number = C.crimson): void {
  p.part(tone, (m) => m.poly([20.8, 2], [20.4, 6.6], [10, 17], [7, 14], [16.8, 2.8]), { round: 0, bias: 0.1 });
  p.fill(0x7a8ca6, (m) => m.poly([21, 2.4], [20.4, 6.6], [10, 17], [8.6, 15.6]));
  p.fill(0xf5fbff, (m) => m.line(8.4, 14.4, 17.4, 4.2, 1.1), { clip: true });
  p.part(grip, (m) => m.line(7.6, 16.4, 4.6, 19.4, 2.6), { round: 1.4 });
  p.part(C.gold, (m) => m.line(5.2, 12.8, 11.2, 18.8, 2.6), { round: 1.4 });
  p.part(C.gold, (m) => m.ellipse(4, 20, 1.9), { round: 1.6 });
}

export function shield(p: Pix, field: number, rim: number = C.gold, cx = 12, top = 2.5, s = 1): void {
  const outer = (k: number): [number, number][] => [
    [cx - 9 * s + k, top + k], [cx, top - 0.4 + k], [cx + 9 * s - k, top + k], [cx + 9 * s - k, top + 9 * s],
    [cx + 6.6 * s - k * 0.8, top + 14 * s - k * 0.5], [cx, top + 19.4 * s - k * 1.3], [cx - 6.6 * s + k * 0.8, top + 14 * s - k * 0.5], [cx - 9 * s + k, top + 9 * s],
  ];
  p.part(rim, (m) => m.poly(...outer(0)), { round: 2 });
  p.part(field, (m) => m.poly(...outer(2.2)), { round: 2.5, edge: false });
}

export function openBook(p: Pix, cover: number, y = 7): void {
  p.part(cover, (m) => m.poly([1.5, y + 1], [12, y + 3], [22.5, y + 1], [22.5, y + 13], [12, y + 15], [1.5, y + 13]), { round: 1 });
  p.part(C.cream, (m) => m.poly([3, y - 1], [8, y - 1.6], [12, y + 1], [12, y + 13], [8, y + 11], [3, y + 11]), { round: 2 });
  p.part(C.cream, (m) => m.poly([21, y - 1], [16, y - 1.6], [12, y + 1], [12, y + 13], [16, y + 11], [21, y + 11]), { round: 2, bias: -0.12 });
  for (let i = 0; i < 4; i++) {
    p.fill(0xb08d63, (m) => m.rect(5, y + 2 + i * 2, i === 3 ? 3 : 5, 1));
    p.fill(0xa4825a, (m) => m.rect(14, y + 2 + i * 2, i === 2 ? 3 : 5, 1));
  }
}

export function house(p: Pix, wall: number = C.cream, roof: number = C.red): void {
  p.part(C.woodDark, (m) => m.rect(16, 3, 3, 7), { round: 1 });
  p.part(wall, (m) => m.rect(4, 11, 16, 10), { round: 1.6 });
  p.part(roof, (m) => m.poly([12, 2], [23, 12.6], [21, 14.4], [12, 6], [3, 14.4], [1, 12.6]).poly([12, 3], [20, 11], [4, 11]), { round: 2 });
  p.part(C.woodDark, (m) => m.rect(10, 14, 4, 7), { round: 1 });
  p.dots(C.gold, 13, 18);
  p.fill(0xffd76a, (m) => m.rect(6, 14, 2, 3).rect(16, 14, 2, 3));
}

export function heart(p: Pix, tone: number = C.red, cx = 12, cy = 12, s = 1): void {
  p.part(tone, (m) => m.ellipse(cx - 4.3 * s, cy - 3.4 * s, 4.9 * s).ellipse(cx + 4.3 * s, cy - 3.4 * s, 4.9 * s)
    .poly([cx - 8.8 * s, cy - 1.4 * s], [cx + 8.8 * s, cy - 1.4 * s], [cx, cy + 9 * s]), { round: 4 * s });
}

/** Schriftrolle mit eingerollten Enden. */
export function parchment(p: Pix, lines = true): void {
  p.part(C.paper, (m) => m.rect(5, 4, 14, 16), { round: 1.4 });
  p.part(C.paper, (m) => m.line(4, 4, 20, 4, 4), { round: 2 });
  p.part(C.paper, (m) => m.line(4, 20, 20, 20, 4), { round: 2, bias: -0.1 });
  p.fill(0x9c6b3c, (m) => m.rect(2, 3, 1, 2).rect(21, 3, 1, 2).rect(2, 19, 1, 2).rect(21, 19, 1, 2));
  if (lines) for (const [x, y, w] of [[8, 8, 8], [8, 11, 7], [8, 14, 5]] as const) p.fill(0x8a5f3c, (m) => m.rect(x, y, w, 1));
}

export function crownShape(p: Pix, x = 3, y = 5, tone: number = C.gold): void {
  p.part(tone, (m) => m.poly([x, y + 2], [x + 4.6, y + 7], [x + 9, y - 1], [x + 13.4, y + 7], [x + 18, y + 2], [x + 16, y + 14], [x + 2, y + 14]), { round: 2 });
  p.part(tone, (m) => m.ellipse(x + 0.6, y + 1.4, 1.5).ellipse(x + 9, y - 1.2, 1.7).ellipse(x + 17.4, y + 1.4, 1.5), { round: 1.4 });
  p.part(tone, (m) => m.rect(x + 2, y + 11, 14, 3), { round: 1, bias: -0.15 });
  p.part(C.red, (m) => m.ellipse(x + 9, y + 9, 1.6), { round: 1.4 });
  p.dots(0x4d8ef0, x + 5, y + 12, x + 12, y + 12).dots(0xff6a55, x + 9, y + 12, x + 8, y + 12);
}
