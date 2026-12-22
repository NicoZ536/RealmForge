/**
 * Erzeugt die App-Symbole in public/icons.
 *   npx tsx scripts/make-app-icons.ts
 * Gezeichnet wird ein 64er-Motiv; jede Ausgabe ist ganzzahlig vergrößert und bei Bedarf mit Randkacheln aufgefüllt.
 */
import { fileURLToPath } from 'node:url';
import { Pix, bayer, blend, noise, ramp } from '../src/gfx/pixel';
import { Surface } from './lib/png';

const OUT = fileURLToPath(new URL('../public/icons/', import.meta.url));

/** Motiv auf quadratischer Fläche mit Kantenlänge `n`; die Burg steht immer mittig, der Rand zeigt mehr Umgebung. */
function motif(n: number): Pix {
  const p = new Pix(n, n), c = n / 2, X = (x: number): number => c + x, drop = n < 64 ? 2 : 0, Y = (y: number): number => c + y + drop;
  // Abendhimmel mit Sonnenscheibe hinter der Burg
  const bands = [0x2a2160, 0x46307c, 0x74408c, 0xb0527e, 0xe87a62, 0xffab58, 0xffd57c];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - c, (y + 0.5 - Y(5)) * 1.06) / 37, t = Math.max(0, Math.min(0.999, 1 - d)) * (bands.length - 1);
    p.set(x, y, bands[Math.min(bands.length - 1, Math.floor(t + bayer(x, y) * 0.8))]!);
  }
  p.fill(0xffe9a8, (m) => m.ellipse(X(0), Y(2), 21));
  p.fill(0xfff5cf, (m) => m.ellipse(X(-1), Y(1), 17));
  for (const [x, y] of [[-24, -25], [-15, -29], [20, -27], [27, -19], [-28, -13], [12, -30]] as const) p.set(X(x), Y(y), 0xffe9ff);

  // Hügel
  const grass = (base: number, bow: number, tone: number): void => { p.fill((x, y) => {
    const top = base + ((x - c) / 30) ** 2 * bow, t = (y - top) / 16;
    return y - top < 1.6 ? blend(tone, 0xfff0a0, 0.45) : bayer(x, y) < t ? blend(tone, 0x1c2a4a, 0.42) : noise(x, y, 3) > 0.92 ? blend(tone, 0xfff0a0, 0.3) : tone;
  }, (m) => m.where((x, y) => y > base + ((x - c) / 30) ** 2 * bow)); };
  grass(Y(15), 9, 0x5fae48);

  const wall = 0xdcd3cc, roof = 0x3a63c4, r = ramp(wall);
  const stone = (x: number, y: number, w: number, h: number): void => {
    p.part(wall, (m) => m.rect(X(x), Y(y), w, h), { round: 0 });
    p.fill((px, py) => {
      const u = (px - X(x) + 0.5) / w, joint = (py - Y(y)) % 4 === 3 || (px + ((py >> 2) % 2) * 3) % 6 === 0;
      const k = u < 0.22 ? 4 : u < 0.6 ? 3 : u < 0.82 ? 2 : 1;
      return joint && noise(px >> 1, py >> 1, 5) > 0.5 ? r[Math.max(0, k - 1)]! : u < 0.1 ? r[5] : r[k]!;
    }, (m) => m.rect(X(x), Y(y), w, h));
  };
  const crenels = (x: number, y: number, w: number): void => { p.part(wall, (m) => { m.rect(X(x), Y(y), w, 4); m.cut((k) => { for (let i = 2; i < w; i += 4) k.rect(X(x + i), Y(y), 2, 2); }); }, { round: 1.4 }); };
  const cone = (x: number, y: number, half: number, h: number): void => { p.part(roof, (m) => m.poly([X(x), Y(y - h)], [X(x + half), Y(y)], [X(x - half), Y(y)]), { round: 4 }); };
  const window = (x: number, y: number): void => { p.fill(0x3a2440, (m) => m.rect(X(x) - 1, Y(y) - 1, 4, 6)); p.fill(0xffd24a, (m) => m.rect(X(x), Y(y), 2, 4)); p.set(X(x), Y(y), 0xfff3b0); };

  // Fahne auf dem Bergfried
  p.part(0x6b4226, (m) => m.rect(X(-1), Y(-29), 2, 12), { round: 0 });
  p.part(0xe23a36, (m) => m.poly([X(1), Y(-29)], [X(15), Y(-28)], [X(11), Y(-24.6)], [X(15), Y(-21)], [X(1), Y(-20.6)]), { round: 2.4 });
  p.part(0xffcf4a, (m) => m.rect(X(-1.5), Y(-30.4), 3, 2), { round: 1 });
  // Bergfried
  stone(-8, -9, 16, 28);
  cone(0, -8, 11, 13);
  window(-1, -4);
  // Flankentürme und Mauer
  stone(-20, 5, 40, 15);
  crenels(-20, 2, 40);
  stone(-24, -1, 10, 22); cone(-19, 0, 7, 11); window(-20, 4);
  stone(14, -1, 10, 22); cone(19, 0, 7, 11); window(18, 4);
  // Tor
  p.part(0x8a7a80, (m) => m.ellipse(X(0), Y(12), 6.4, 6.4).rect(X(-6), Y(12), 12, 8), { round: 2 });
  p.fill(0x2a1430, (m) => m.ellipse(X(0), Y(12.4), 4.4, 4.6).rect(X(-4), Y(12), 8, 8));
  p.fill(0xb5743c, (m) => { for (const x of [-4, -2, 0, 2]) m.rect(X(x), Y(10), 1, 10); m.rect(X(-4), Y(14), 8, 1); });
  // Weg und vorderer Hang
  grass(Y(20), 10, 0x4a9a44);
  p.fill((x, y) => (noise(x, y, 6) > 0.75 ? 0xc49a62 : 0xecd09a), (m) => m.poly([X(-4), Y(20)], [X(4), Y(20)], [X(2), Y(25)], [X(10), Y(n / 2 + 1)], [X(-10), Y(n / 2 + 1)], [X(-6), Y(25)]));
  for (const [x, y, s] of [[-26, 26, 1], [26, 27, 1.1]] as const) {
    p.part(0x2f7a4a, (m) => m.poly([X(x), Y(y - 13 * s)], [X(x + 5 * s), Y(y - 4 * s)], [X(x - 5 * s), Y(y - 4 * s)]).poly([X(x), Y(y - 9 * s)], [X(x + 6 * s), Y(y)], [X(x - 6 * s), Y(y)]), { round: 2.4 });
  }
  return p;
}

/** Ganzzahlige Skalierung, mittig beschnitten. */
function write(name: string, size: number, art: Pix, scale: number, radius = 0): void {
  const sheet = new Surface(size, size, 0x2a2160), off = Math.floor((size - art.width * scale) / 2);
  sheet.blit(art, off, off, scale);
  if (radius > 0) {
    // Abgestufte Pixelecken für Plattformen ohne eigene Maske
    const cell = scale, n = size / cell, k = radius;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = Math.floor(x / cell), j = Math.floor(y / cell), dx = Math.max(k - i - 0.5, i + 0.5 - (n - k), 0), dy = Math.max(k - j - 0.5, j + 0.5 - (n - k), 0);
      if (Math.hypot(dx, dy) > k) sheet.data[(y * size + x) * 4 + 3] = 0;
    }
  }
  sheet.save(OUT + name);
}

const art = motif(64);
write('icon-192.png', 192, art, 3, 11);
write('icon-512.png', 512, art, 8, 11);
// Maskierbar: Motiv innerhalb der sicheren Zone (mittlere 80 %), Umgebung füllt den Rest.
write('icon-maskable-512.png', 512, motif(86), 6);
write('apple-touch-icon.png', 180, motif(60), 3);
console.log(`App-Symbole geschrieben: ${OUT}`);
