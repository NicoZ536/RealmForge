/**
 * Kleine Zeichnungen für die Weltkarte: Bäume, Berge, Häuser, Burgen, Lager.
 * Jede entsteht einmal auf eigener Fläche; Anker ist die Fußmitte (ax, ay). Maßstab: 1 Pixel = 2 CSS-Pixel.
 */
import { Pix, bayer, blend, noise, ramp, scaleColor } from '../../gfx/pixel';

export interface Stamp { pix: Pix; ax: number; ay: number }

const cache = new Map<string, Stamp>();
function made(key: string, w: number, h: number, draw: (p: Pix) => void, outline = true): Stamp {
  let hit = cache.get(key);
  if (!hit) {
    const p = new Pix(w, h);
    draw(p);
    if (outline) p.outline(0.75);
    cache.set(key, (hit = { pix: p, ax: Math.floor(w / 2), ay: h - 2 }));
  }
  return hit;
}
export const put = (p: Pix, s: Stamp, x: number, y: number): void => { p.stamp(s.pix, Math.round(x) - s.ax, Math.round(y) - s.ay); };

/** Bodenschatten nach rechts unten. */
export function shade(p: Pix, x: number, y: number, rx: number, ry: number, alpha = 0.28): void {
  for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
    if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) p.set(Math.round(x) + i, Math.round(y) + j, 0x1c1440, alpha);
  }
}

// ───────────────────────────── Natur ─────────────────────────────

export function leafTree(v: number, tone: number, r = 3): Stamp {
  return made(`leaf${v}/${tone}/${r}`, 14, 14, (p) => {
    const R = ramp(tone), cx = 6.5, cy = 11 - r - 1.4;
    p.set(6, 11, 0x5a3a24).set(6, 12, 0x4a2e20).set(7, 12, 0x5a3a24);
    for (let y = 0; y < 12; y++) for (let x = 0; x < 14; x++) {
      const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / (r * 0.95), d = Math.hypot(dx, dy) + (noise(x, y, v) - 0.5) * 0.24;
      if (d > 1) continue;
      const l = -dx * 0.6 - dy * 0.75 + (noise(x, y, v + 9) - 0.5) * 0.5;
      p.set(x, y, R[l > 0.55 ? 5 : l > 0.1 ? 4 : l > -0.35 ? 3 : l > -0.7 ? 2 : 1]);
    }
  });
}
export function pine(v: number, tone: number, snow = false): Stamp {
  return made(`pine${v}/${tone}/${snow}`, 11, 15, (p) => {
    const R = ramp(tone), h = 9 + (v % 3);
    p.set(5, 12, 0x4a2e20).set(5, 13, 0x3a241c);
    for (let i = 0; i < h; i++) {
      const y = 12 - h + i, w = Math.floor((i % 3) * 0.7 + (i / h) * 2.9);
      for (let k = -w; k <= w; k++) {
        let c = R[k < -w * 0.3 ? 4 : k <= 0 ? 3 : 1];
        if (i % 3 === 2) c = scaleColor(c, 0.84);
        if (snow && (i % 3 === 0 || k === -w)) c = k > 0 ? 0xb9cbe8 : 0xf6fbff;
        p.set(5 + k, y, c);
      }
    }
  });
}
export function bush(v: number, tone: number): Stamp {
  return made(`bush${v}/${tone}`, 9, 7, (p) => {
    const R = ramp(tone);
    for (let y = 1; y < 6; y++) for (let x = 1; x < 8; x++) {
      const d = Math.hypot((x - 4) / 3.1, (y - 3.6) / 2.3) + (noise(x, y, v) - 0.5) * 0.4;
      if (d < 1) p.set(x, y, R[x + y < 6 ? 4 : x + y < 8 ? 3 : 2]);
    }
  });
}
/** Berg mit Licht- und Schattenflanke; `snow` 0..1 = Anteil der Schneekappe. */
export function mountain(v: number, w: number, h: number, tone: number, snow: number): Stamp {
  return made(`mount${v}/${w}/${h}/${tone}/${snow}`, w + 6, h + 5, (p) => {
    const cx = p.width / 2, lit = blend(scaleColor(tone, 1.16), 0xffe8c4, 0.22), mid = tone, dark = blend(scaleColor(tone, 0.6), 0x2b2350, 0.26), deep = blend(scaleColor(tone, 0.45), 0x2b2350, 0.34);
    for (let i = 0; i < h; i++) {
      const t = i / h, y = 2 + i, j = (noise(i >> 1, 1, v) - 0.5) * 2.4 * Math.min(1, t * 4), j2 = (noise(i >> 1, 2, v) - 0.5) * 2.4 * Math.min(1, t * 4);
      const l = cx - (w / 2) * t ** 0.9 + j, r = cx + (w / 2) * t ** 0.92 + 0.6 + j2;
      const ridge = cx + (noise(i >> 2, 3, v) - 0.35) * w * 0.22 * Math.min(1, t * 3);
      for (let x = Math.floor(l); x <= r; x++) {
        const left = x < ridge;
        const gully = noise(Math.floor((x - cx + (left ? i : -i) * 0.7) / 2), i >> 3, v + 4);
        let c = left ? (gully > 0.72 ? mid : lit) : gully > 0.66 ? deep : gully < 0.2 ? mid : dark;
        const line = snow * h * (0.7 + noise(x >> 1, 5, v) * 0.7);
        if (snow > 0 && i < line) c = left ? 0xffffff : i < line - 3 ? 0xb4c6ea : 0x92a4d0;
        // Fuß läuft in den Boden aus
        if (t > 0.86 && bayer(x, y) < (t - 0.86) * 5) continue;
        p.set(x, y, c);
      }
    }
  });
}
export function rock(v: number, tone: number): Stamp {
  return made(`rock${v}/${tone}`, 10, 8, (p) => {
    p.part(tone, (m) => m.poly([1.5, 6.5], [2 + (v % 2), 3], [4.5, 1.6], [7, 2.6 + (v % 2)], [8.4, 6.5]), { round: 2 });
  });
}
export function cactus(v: number): Stamp {
  return made(`cactus${v % 2}`, 9, 11, (p) => {
    p.fill(0x4f8a4a, (m) => { m.rect(4, 2, 2, 8).rect(2, 4, 1, 3).rect(2, 6, 2, 1); if (v % 2) m.rect(7, 3, 1, 3).rect(6, 5, 2, 1); });
    p.fill(0x86bd62, (m) => m.rect(4, 2, 1, 7).rect(2, 4, 1, 1));
    if (v % 2) p.set(4, 1, 0xf07a8a);
  });
}
export function palm(v: number): Stamp {
  return made(`palm${v % 2}`, 13, 13, (p) => {
    const f = v % 2 ? 1 : -1;
    p.fill(0x8a5c34, (m) => m.line(6, 11, 6 + f * 1.6, 4, 1.4));
    const x = 6 + f * 2;
    for (const [dx, dy, c] of [[-4, 2, 0x3f8a48], [4, 2, 0x35733f], [-4, -1, 0x6fb552], [4, -1, 0x4f9a4a], [0, -3, 0x8fcb63]] as const) p.fill(c, (m) => m.line(x, 4, x + dx, 4 + dy, 1.5, 1));
  });
}
export function crystal(v: number, tone: number): Stamp {
  return made(`crystal${v}/${tone}`, 12, 14, (p) => {
    const spike = (x: number, h: number, lean: number, w: number) => {
      p.fill(scaleColor(tone, 0.68), (m) => m.poly([x - w, 12], [x + w, 12], [x + w + lean, 12 - h + 2], [x + lean, 12 - h], [x - w + lean, 12 - h + 2]));
      p.fill(blend(tone, 0xffffff, 0.35), (m) => m.poly([x - w, 12], [x, 12], [x + lean, 12 - h], [x - w + lean, 12 - h + 2]));
      p.fill(0xffffff, (m) => m.line(x - w + 0.7 + lean, 12 - h + 2.5, x - w + 0.7, 10.5, 0.8));
    };
    spike(6, 10 + (v % 2), v % 2 ? 1 : -0.6, 1.8);
    spike(3, 5 + (v % 3), -1, 1.2);
    spike(9, 6, 1.2, 1.2);
  });
}
export function column(v: number): Stamp {
  return made(`column${v % 4}`, 13, 15, (p) => {
    const stone = 0xd9cfb8, r = ramp(stone);
    const post = (x: number, h: number) => { p.fill((px) => (px === x ? r[4] : px === x + 1 ? r[3] : r[1]), (m) => m.rect(x, 13 - h, 3, h)); p.fill(r[2], (m) => m.rect(x - 1, 12, 5, 1)); };
    if (v % 4 === 0) { post(2, 9); post(8, 9); p.fill(r[4], (m) => m.rect(1, 3, 11, 2)); p.fill(r[1], (m) => m.rect(1, 5, 11, 1)); }
    if (v % 4 === 1) { post(3, 9); post(8, 5); p.fill(r[4], (m) => m.rect(2, 3, 5, 1)); }
    if (v % 4 === 2) { post(5, 7); p.fill(r[2], (m) => m.rect(8, 11, 4, 2)); }
    if (v % 4 === 3) { p.fill(r[3], (m) => m.rect(2, 10, 9, 3)); p.fill(r[4], (m) => m.rect(2, 10, 9, 1)); post(5, 8); p.set(6, 4, r[5]); }
    p.dots(0x6f9a52, 3 + (v % 3), 12, 9, 12, 4, 9);
  });
}
export function haystack(v: number): Stamp {
  return made(`hay${v % 2}`, 9, 8, (p) => { p.part(0xe0a93a, (m) => m.ellipse(4.5, 4.6, 3.2, 3).cut((k) => k.rect(0, 6.6, 9, 3)), { round: 2 }); });
}
export function mill(): Stamp {
  return made('mill', 17, 20, (p) => {
    p.part(0xe6dcc6, (m) => m.poly([6, 18], [7, 9], [11, 9], [12, 18]), { round: 2 });
    p.part(0xa3462f, (m) => m.poly([6, 9.4], [9, 5], [12, 9.4]), { round: 1.4 });
    p.fill(0x5a3a24, (m) => m.rect(8, 15, 2, 3));
    p.fill(0xf7efdc, (m) => m.line(9, 8, 4, 3, 1.6).line(9, 8, 14, 3, 1.6).line(9, 8, 4, 13, 1.6).line(9, 8, 14, 13, 1.6));
    p.fill(0x6b4630, (m) => m.rect(8, 7, 2, 2));
  });
}

// ───────────────────────────── Bauten ─────────────────────────────

export function house(v: number, roof: number, wall = 0xeadcc0): Stamp {
  return made(`house${v % 3}/${roof}/${wall}`, 12, 12, (p) => {
    const R = ramp(roof), w = v % 3 === 1 ? 9 : 7, x = v % 3 === 1 ? 1 : 2, h = v % 3 === 2 ? 5 : 4;
    p.fill((px) => (px < x + w / 2 ? wall : scaleColor(wall, 0.78)), (m) => m.rect(x, 10 - h, w, h));
    p.fill((px, py) => (py === 10 - h - 3 ? R[5] : px < x + w / 2 ? R[4] : R[2]), (m) => m.poly([x - 1, 10 - h + 1], [x + 1, 10 - h - 3], [x + w - 1, 10 - h - 3], [x + w + 1, 10 - h + 1]));
    p.fill(0x4a2e20, (m) => m.rect(x + (v % 2 ? 1 : 2), 8, 1, 2));
    p.set(x + w - 2, 8, 0xffd76a);
  });
}
export function tent(v: number, tone: number): Stamp {
  return made(`tent${v % 2}/${tone}`, 12, 11, (p) => {
    const R = ramp(tone);
    p.fill((x) => (x < 5.5 ? R[4] : R[2]), (m) => m.poly([0.8, 9], [5.5, 1.6], [10.4, 9]));
    p.fill(0x3a2420, (m) => m.poly([4, 9], [5.5, 4.6], [7, 9]));
    p.set(5, 1, 0x5a3a24);
  });
}
export function campfire(): Stamp {
  return made('fire', 7, 8, (p) => { p.fill(0x5a3a24, (m) => m.rect(1, 5, 5, 1)); p.fill(0xe8602a, (m) => m.rect(2, 2, 3, 3)); p.fill(0xffd76a, (m) => m.rect(3, 3, 1, 2)); p.set(3, 1, 0xff9a2e); });
}
/** Fahne; der Stoff weht nach rechts. */
export function flag(tone: number, tall = 10): Stamp {
  return made(`flag${tone}/${tall}`, 13, tall + 3, (p) => {
    p.fill(0x4a2e20, (m) => m.rect(5, 1, 1, tall));
    p.fill((x, y) => (y === 2 ? blend(tone, 0xffffff, 0.35) : x > 9 ? scaleColor(tone, 0.8) : tone), (m) => m.poly([6, 1], [12, 2.4], [10, 4], [12, 6], [6, 6]));
    p.set(5, 0, 0xffd76a);
  });
}

export interface CastleLook { wall: number; roof: number; flag: number; style?: 'keep' | 'dome' | 'thorn' | 'hall' | 'harbor'; size?: 1 | 2 | 3 }

/** Rundturm für `castle`, Fußmitte (x, y). */
function tower(p: Pix, x: number, y: number, w: number, h: number, wall: number, roof: number | null, dome = false): void {
  const R = ramp(wall), half = w / 2;
  p.fill((px) => { const u = (px + 0.5 - x) / half; return R[u < -0.5 ? 5 : u < 0.1 ? 4 : u < 0.55 ? 3 : 1]; }, (m) => m.rect(x - half, y - h, w, h));
  if (roof === null) p.fill(R[4], (m) => { for (let i = 0; i < w; i += 2) m.rect(x - half + i, y - h - 1, 1, 1); });
  else if (dome) p.part(roof, (m) => m.ellipse(x, y - h, half + 0.6, half + 0.8).rect(x - 0.5, y - h - half - 2.4, 1, 2).cut((k) => k.rect(0, y - h + 1, 60, 20)), { round: half, edge: false });
  else { const Q = ramp(roof); p.fill((px) => Q[px + 0.5 < x - 0.4 ? 4 : px + 0.5 < x + 0.8 ? 3 : 1], (m) => m.poly([x, y - h - w * 1.05], [x + half + 1, y - h + 0.6], [x - half - 1, y - h + 0.6])); }
  p.fill(0x3a2838, (m) => m.rect(Math.floor(x), y - h + 2, 1, 2));
}
/** Burg eines Reiches; Bauart, Farben und Größe sind frei wählbar. */
export function castle(key: string, look: CastleLook): Stamp {
  const { wall, roof, style = 'keep', size = 2 } = look;
  return made(`castle${key}/${wall}/${roof}/${look.flag}/${style}/${size}`, 40, 40, (p) => {
    const dome = style === 'dome', y = 37, k = size === 1 ? 0.72 : size === 2 ? 1 : 1.18, R = ramp(wall), s = (n: number) => Math.round(n * k);
    if (style === 'thorn') for (let i = 0; i < 26; i++) p.fill(i % 2 ? 0x33502f : 0x24391f, (m) => m.line(3 + i * 1.35, 37 - noise(i, 1, 4) * 3, 4 + i * 1.35 + (noise(i, 2, 4) - 0.5) * 4, 31 - noise(i, 3, 4) * 5, 1.4, 0.8));
    if (style === 'harbor') { p.fill(0x7a5030, (m) => { for (let i = 5; i < 37; i += 5) m.rect(i, 35, 1, 5); m.rect(3, 34, 34, 2); }); }
    // hintere Türme
    tower(p, 20 - s(6), y - s(3), s(5), s(15), wall, roof, dome);
    tower(p, 20 + s(6.4), y - s(3), s(5), s(17), wall, roof, dome);
    // Bergfried
    if (style === 'hall') {
      p.fill((x) => (x < 20 ? R[4] : R[2]), (m) => m.rect(20 - s(8), y - s(12), s(16), s(12)));
      const Q = ramp(roof);
      p.fill((x, py) => (py % 3 === 0 ? Q[2] : x < 20 ? Q[4] : Q[3]), (m) => m.poly([20 - s(10), y - s(10)], [20 - s(5), y - s(21)], [20 + s(5), y - s(21)], [20 + s(10), y - s(10)]));
      p.fill(0xf6fbff, (m) => m.poly([20 - s(6), y - s(19)], [20 - s(5), y - s(21) - 1], [20 + s(5), y - s(21) - 1], [20 + s(6), y - s(19)]));
    } else tower(p, 20, y - s(2), s(8), s(style === 'dome' ? 17 : 22), wall, roof, dome);
    // Ringmauer mit Tor
    p.fill((x, py) => ((py + (x >> 2)) % 3 === 0 ? R[2] : R[3]), (m) => m.rect(20 - s(12), y - s(7), s(24), s(7)));
    p.fill(R[5], (m) => { for (let i = 0; i < s(24); i += 3) m.rect(20 - s(12) + i, y - s(7) - 1, 2, 1); });
    tower(p, 20 - s(12), y + 1, s(5), s(11), wall, style === 'thorn' ? null : roof, dome);
    tower(p, 20 + s(12), y + 1, s(5), s(11), wall, style === 'thorn' ? null : roof, dome);
    p.fill(0x3a2430, (m) => m.ellipse(20, y - 3, 2.4, 2.8).rect(17.6, y - 3, 5, 3));
    // Banner
    const top = y - s(style === 'hall' ? 22 : dome ? 24 : 32), fy = Math.max(1, top);
    p.fill(0x3a2838, (m) => m.rect(20, fy, 1, 6));
    p.fill(look.flag, (m) => m.poly([21, fy], [28, fy + 1.4], [25.6, fy + 2.6], [28, fy + 4.6], [21, fy + 4.6]));
  });
}
/** Holz- oder Steinturm eines Außenpostens. */
export function watch(stone: boolean, tone: number): Stamp {
  return made(`watch${stone}/${tone}`, 13, 20, (p) => {
    if (stone) tower(p, 6, 18, 6, 10, 0xc9c2ba, tone);
    else {
      p.fill(0x6b4630, (m) => m.line(3, 18, 4, 9, 1.4).line(9, 18, 8, 9, 1.4).line(3, 17, 9, 11, 1));
      p.fill(0xa8743f, (m) => m.rect(2, 6, 8, 4)); p.fill(0x7d5230, (m) => m.rect(2, 9, 8, 1));
      const R = ramp(tone);
      p.fill((x) => (x < 6 ? R[4] : R[2]), (m) => m.poly([0.5, 6], [6, 1.4], [11.5, 6]));
    }
  });
}

export function ship(v: number): Stamp {
  return made(`ship${v % 2}`, 19, 20, (p) => {
    p.fill(0x5a3a24, (m) => m.rect(9, 2, 1, 13));
    p.part(v % 2 ? 0xf4ead0 : 0xe8f1f2, (m) => m.poly([4, 4], [14, 4], [15, 9], [13.6, 12.6], [4.6, 12.6], [6, 8]), { round: 2.4 });
    if (v % 2 === 0) p.fill(0x1f6f8b, (m) => m.rect(8, 4, 3, 9), { clip: true });
    p.part(0x8f5530, (m) => m.poly([1.4, 13], [17.6, 13], [15, 18], [4, 18]), { round: 1.6 });
    p.fill(0xf0b83c, (m) => m.rect(2, 13, 15, 1));
  });
}

// ───────────────────────────── Unterwegs ─────────────────────────────

/** Winziger Soldat auf dem Marsch; `frame` 0/1 wechselt den Schritt. */
export function marcher(frame: number, tone: number, spear = true): Stamp {
  return made(`march${frame % 2}/${tone}/${spear}`, 9, 13, (p) => {
    if (spear) p.fill(0x6b4630, (m) => m.rect(6, 1, 1, 9)).set(6, 0, 0xe6eef8);
    p.fill(tone, (m) => m.rect(2, 5, 4, 4)).fill(scaleColor(tone, 0.74), (m) => m.rect(5, 5, 1, 4));
    p.fill(0xf0bb8a, (m) => m.rect(3, 3, 3, 2)).fill(0xc6d2e2, (m) => m.rect(2, 2, 4, 1));
    if (frame % 2) p.dots(0x3a2438, 2, 9, 5, 9, 1, 10, 6, 10); else p.dots(0x3a2438, 3, 9, 4, 9, 3, 10, 4, 10);
  });
}
export function rider(frame: number): Stamp {
  return made(`rider${frame % 2}`, 15, 14, (p) => {
    p.fill(0x7d5230, (m) => m.rect(3, 7, 7, 3).rect(9, 4, 2, 4).rect(10, 4, 3, 2)).set(2, 7, 0x4a2e20).set(2, 8, 0x4a2e20);
    p.fill(0x5a3822, (m) => { if (frame % 2) m.rect(2, 10, 1, 2).rect(9, 10, 2, 1).rect(11, 11, 1, 1).rect(5, 10, 1, 2); else m.rect(3, 10, 1, 2).rect(5, 10, 1, 1).rect(8, 10, 1, 2).rect(9, 10, 1, 1); });
    p.fill(0x3f8048, (m) => m.rect(5, 3, 3, 4)).fill(0xf0bb8a, (m) => m.rect(6, 1, 2, 2)).fill(0x2f6236, (m) => m.rect(5, 0, 3, 1).rect(5, 1, 1, 2));
  });
}
export function banner(frame: number, tone: number): Stamp {
  return made(`banner${frame % 2}/${tone}`, 15, 17, (p) => {
    const f = frame % 2;
    p.fill(0x5a3a24, (m) => m.rect(4, 1, 1, 14));
    p.fill(tone, (m) => m.poly([5, 2], [12, 2 + f], [10, 5], [12, 8 - f], [5, 8]));
    p.fill(0xffd76a, (m) => m.rect(5, 2, 5, 1).rect(7, 4, 2, 2)).set(4, 0, 0xffd76a);
  });
}
