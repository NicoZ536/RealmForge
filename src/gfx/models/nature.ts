import { COL, MAT, TILE, Voxels, hash3, mix, shade, type RGB } from '../voxel';
import { blob, body, boulder, bush, foliage, heightField, leafTree, noise2, pine, rock } from './parts-special';
import type { PropModel } from './types';

const tile = (h: number): Voxels => new Voxels(TILE, TILE, h);
const pick = <T,>(list: readonly T[], i: number): T => list[i % list.length] as T;

/** Grasbüschel aus einzelnen Halmen. */
function tuft(m: Voxels, x: number, y: number, h: number, c: RGB = 0x86b04a): void {
  m.box(x, y, 0, 1, 1, h, (_x, _y, z) => shade(c, 0.82 + (z / h) * 0.36));
  m.box(x + 1, y, 0, 1, 1, Math.max(1, h - 1), MAT.flat(shade(c, 0.9)));
  m.box(x, y + 1, 0, 1, 1, Math.max(1, h - 2), MAT.flat(shade(c, 1.06)));
}
/** Pilz mit Hut; `r` = Hutradius. */
function mushroom(m: Voxels, x: number, y: number, h: number, r: number, cap: RGB, dots: RGB | null): void {
  m.box(x, y, 0, 1, 1, h, MAT.flat(0xf0e4cc));
  if (r >= 2) m.box(x - 1, y, 0, 3, 1, 1, MAT.flat(0xdccdb0));
  m.cylinder(x, y, h, r, 1, (xx, yy) => shade(cap, (xx + yy) % 2 ? 0.96 : 0.86));
  m.cylinder(x, y, h + 1, r - 0.9, 1, (xx, yy, z) => (dots !== null && hash3(xx, yy, z) > 0.62 ? dots : shade(cap, 1.12)));
  if (dots !== null && r >= 2) m.set(x + r, y, h, dots).set(x, y + r, h, dots);
  if (r >= 3) m.cylinder(x, y, h + 2, r - 2, 1, MAT.flat(shade(cap, 1.24)));
}

const oak: PropModel = {
  variants: 5,
  build: (v) => {
    const m = tile(36);
    const h = pick([25, 28, 22, 27, 24], v);
    leafTree(m, 7, 7, 0, h, pick([7.6, 7.4, 7.6, 7, 7.5], v), pick([0x4f9440, 0x5c9c3e, 0x68a546, 0x458a48, 0x73a23c], v), v * 7 + 1);
    if (v === 2) tuft(m, 12, 13, 3);
    if (v === 3) { m.set(12, 11, 0, 0xf4efe2).set(3, 13, 0, 0xf2cf52); }
    return m;
  },
};

const pineProp: PropModel = {
  variants: 5,
  build: (v) => {
    const m = tile(44);
    const h = pick([33, 38, 28, 35, 24], v);
    pine(m, 7, 7, 0, h, pick([6.6, 7, 6.4, 5.8, 6], v), pick([0x33704c, 0x2c6448, 0x3f7a4c, 0x2f6a55, 0x468050], v), 0, v * 5);
    if (v === 4) pine(m, 12, 11, 0, 14, 3, 0x437c4c, 0, 9);
    return m;
  },
};

const birch: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(38);
    const h = pick([30, 33, 26, 29], v), lean = pick([0, 1, -1, 1], v);
    const green = pick([0x92b84a, 0x86b252, 0xa5bf4a, 0x7fae50], v);
    const bark = (x: number, y: number, z: number): RGB => (hash3(x, y, z) > 0.76 && z % 3 === 0 ? 0x4b4550 : z < 2 ? 0xb8b2a6 : 0xf1ece0);
    for (let k = 0; k < h - 4; k++) { const s = Math.round((lean * k) / 14); m.set(7 + s, 7, k, bark).set(8 + s, 7, k, bark).set(7 + s, 8, k, bark); }
    const p = foliage(green, h - 19, h, 0xf6e67c);
    const cx = 7.5 + (lean * h) / 20;
    blob(m, cx, 7.5, h - 11, 4.8, 4.8, 8.4, p, 0.3, v);
    blob(m, cx, 7.5, h - 4.5, 3, 3, 4.5, p, 0.3, v + 3);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + v;
      blob(m, cx + Math.cos(a) * 3.4, 7.5 + Math.sin(a) * 3.4, h - 14 + hash3(v, i, 4) * 6, 2.7, 2.7, 3.6, p, 0.3, v + i);
    }
    if (v === 2) { m.box(12, 9, 0, 1, 1, 17, bark); blob(m, 12, 9, 15, 2.6, 2.6, 5, foliage(shade(green, 0.94), 10, 20, 0xf6e67c), 0.3, 3); }
    return m;
  },
};

const bushProp: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(16);
    const c = pick([0x569343, 0x6ba145, 0x4a8850, 0x7aa748], v);
    bush(m, 7, 7, 0, pick([5.4, 4.6, 5, 4.2], v), c, undefined, v);
    if (v !== 1) bush(m, 11, 10, 0, 3.4, shade(c, 1.06), undefined, v + 4);
    if (v === 1 || v === 3) bush(m, 4, 11, 0, 3.2, shade(c, 0.94), v === 3 ? 0xf5e9f0 : undefined, v + 6);
    tuft(m, 12, 4, 2);
    return m;
  },
};

const berrybush: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(16);
    const berry = pick([0xd6334a, 0x5b5fd0, 0xd6334a, 0xb03a92], v);
    bush(m, 7, 7, 0, pick([5.6, 5.2, 4.8, 5.4], v), pick([0x3f8242, 0x4b8a46, 0x438646, 0x3c7c4a], v), undefined, v * 3);
    bush(m, 11, 11, 0, 3.4, 0x4e9048, undefined, v + 2);
    // Beeren als kleine Paare auf der Außenhaut, damit sie auch aus der Ferne lesbar bleiben.
    for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) for (let z = 1; z < 12; z++) {
      if (!m.get(x, y, z) || (m.get(x + 1, y, z) && m.get(x, y + 1, z) && m.get(x, y, z + 1))) continue;
      if (hash3(x >> 1, (y >> 1) + v, z >> 1) > 0.66 && (x + y + z) % 2 === 0) m.set(x, y, z, hash3(x, y, z) > 0.6 ? mix(berry, 0xffffff, 0.4) : berry);
    }
    return m;
  },
};

const rockProp: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(14);
    const c = pick([0xa4a3a6, 0x9b9aa4, 0xada79c, 0x9aa0a4], v);
    boulder(m, 7, 7, 0, pick([4.6, 3.8, 5, 3.4], v), pick([4, 4.6, 3.6, 4], v), pick([6, 8, 5, 7], v), c, v);
    boulder(m, 11, 10, 0, 2.6, 2.4, 3.6, shade(c, 0.95), v + 3);
    if (v !== 1) boulder(m, 4, 11, 0, 1.8, 1.8, 2.4, shade(c, 1.05), v + 5);
    if (v % 2 === 0) for (let i = 0; i < 8; i++) { const x = 4 + Math.floor(hash3(i, v, 1) * 6), y = 4 + Math.floor(hash3(i, v, 2) * 6); for (let z = 9; z > 1; z--) if (m.get(x, y, z)) { m.set(x, y, z, 0x7c9a48); break; } }
    tuft(m, 13, 6, 2);
    return m;
  },
};

/** Kantiger Felsen aus überlagerten Schollen. */
function slab(m: Voxels, x: number, y: number, w: number, d: number, h: number, c: RGB, seed: number): void {
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const cut = Math.min(i, w - 1 - i) + Math.min(j, d - 1 - j);
    if (cut < 1) continue;
    const top = h - i * 0.34 - j * 0.12 - (cut < 2 ? 2 : 0) - (hash3((x + i) >> 1, (y + j) >> 1, seed) > 0.6 ? 1 : 0);
    for (let k = 0; k < top; k++) m.set(x + i, y + j, k, (xx, yy, zz) => { const p = rock(c, seed); const col = typeof p === 'function' ? p(xx, yy, zz) : p; return k > top - 2 ? shade(col, 1.1) : col; });
  }
}
const bigrock: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(24);
    const c = pick([0x9d9ca4, 0xa6a19a, 0x959ba3, 0xa09aa2], v);
    slab(m, 2, 2, pick([9, 8, 10, 7], v), pick([9, 10, 8, 9], v), pick([17, 15, 13, 20], v), c, v);
    slab(m, 7, 6, pick([8, 7, 7, 8], v), pick([7, 8, 8, 7], v), pick([10, 11, 9, 9], v), shade(c, 1.04), v + 2);
    slab(m, 3, 9, 6, 6, pick([6, 5, 8, 6], v), shade(c, 0.94), v + 4);
    boulder(m, 13, 13, 0, 1.8, 1.8, 2.4, c, v);
    for (let y = 2; y < 15; y++) for (let x = 2; x < 15; x++) if (noise2(x, y, 3, v + 20) > 0.66) for (let z = 16; z > 1; z--) if (m.get(x, y, z)) { m.set(x, y, z, hash3(x, y, 2) > 0.5 ? 0x7f9c4a : 0x6d8c46); break; }
    return m;
  },
};

/** Schroffe Gebirgszacken; der Rand bleibt hoch genug, dass benachbarte Kacheln zu Ketten verschmelzen. */
const crag: PropModel = {
  variants: 7,
  build: (v) => {
    const m = tile(48);
    // Gipfel: x, y, Höhe, Gefälle
    const peaks = pick<readonly (readonly [number, number, number, number])[]>([
      [[6, 6, 37, 2.7], [12, 10, 26, 2.3], [3, 13, 20, 2.1]],
      [[8, 7, 44, 3], [2, 5, 30, 2.3], [12, 13, 23, 2.2]],
      [[9, 5, 29, 2.7], [4, 10, 25, 2.5], [12, 12, 17, 2]],
      [[5, 9, 34, 3.1], [11, 5, 31, 3.2], [11, 13, 18, 2.2]],
      [[7, 7, 24, 1.9], [12, 4, 20, 2], [4, 12, 18, 1.8]],
      [[10, 8, 41, 2.9], [4, 5, 31, 2.4], [4, 13, 23, 2.3]],
      [[4, 5, 27, 2.4], [10, 9, 32, 3], [14, 13, 14, 1.8]],
    ], v);
    const snowLine = pick([27, 26, 99, 28, 99, 25, 99], v);
    const c = pick([0x8f90a0, 0x8a8c9e, 0x97939a, 0x8d8f9c, 0x9a958f, 0x888b9f, 0x94919b], v);
    const height = (x: number, y: number): number => {
      const rim = Math.min(x, y, 15 - x, 15 - y);
      let h = 4 + noise2(x, y, 4, v) * 6 + Math.min(3, rim);
      for (const [px, py, ph, slope] of peaks) {
        // Verzerrter Rautenabstand ergibt Grate statt runder Kegel.
        const dx = Math.abs(x - px), dy = Math.abs(y - py);
        const dist = Math.max(dx, dy) * 0.72 + (dx + dy) * 0.3 + (noise2(x, y, 3, v + 5) - 0.5) * 2.4;
        h = Math.max(h, ph - Math.max(0, dist) * slope);
      }
      return Math.max(2, h - (hash3(x >> 1, y >> 1, v) > 0.72 ? 1.6 : 0) - (rim === 0 ? 1.5 : 0));
    };
    heightField(m, body(0, 0, TILE, TILE), height, (x, y, z, top) => {
      // Große, ruhige Bruchflächen; nur wenige Risse.
      const slant = noise2(x + z * 0.5, y - z * 0.5, 6, v + 9);
      const crack = noise2(x - y, z, 3, v + 15) > 0.86 ? -0.16 : 0;
      const chip = hash3((x + (z >> 2)) >> 2, y >> 2, z >> 2) > 0.7 ? 0.1 : 0;
      const col = mix(shade(c, 0.86 + Math.round(slant * 4) * 0.07 + chip + crack), 0xd8c8b0, z > 12 && slant > 0.55 ? 0.12 : 0);
      const line = snowLine + noise2(x, y, 3, v + 7) * 7 - 3;
      if (z >= line && (z >= top - 3 || z > line + 7)) return mix(0xffffff, 0xc4d8ee, noise2(x + z, y, 3, 1) * 0.75);
      if (z < 9 && z === top) return mix(col, 0x7f9a52, 0.6);
      return z < 7 ? mix(col, 0x6f7350, 0.3) : col;
    });
    return m;
  },
};

const stump: PropModel = {
  variants: 3,
  build: (v) => {
    const m = tile(14);
    const r = pick([3.2, 2.6, 3.6], v), h = pick([5, 4, 3], v);
    m.cylinder(7, 7, 0, r, h, MAT.noisy(0x7a5230, 0.26));
    m.cylinder(7, 7, h, r, 1, (x, y) => (Math.round(Math.hypot(x - 7, y - 7)) % 2 ? 0xc99a5e : 0xe6c088));
    m.box(3, 7, 0, 2, 2, 1, MAT.flat(0x6d4a2c)).box(10, 9, 0, 2, 1, 1, MAT.flat(0x6d4a2c)).box(7, 11, 0, 1, 2, 1, MAT.flat(0x7a5230));
    if (v === 0) m.line(8, 7, h + 1, 12, 9, h + 6, 0xb98a52).box(7, 6, h + 1, 2, 2, 2, MAT.flat(0xc3ccd4));
    if (v === 1) { mushroom(m, 11, 11, 2, 1.5, 0xd98a4a, null); mushroom(m, 9, 12, 1, 1, 0xd98a4a, null); }
    if (v === 2) { m.cylinder(7, 7, h, 1.6, 1, MAT.flat(0x7f9c4a)); tuft(m, 11, 4, 4); }
    tuft(m, 4, 11, 3);
    return m;
  },
};

const reeds: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(18);
    const n = pick([13, 10, 15, 11], v);
    for (let i = 0; i < n; i++) {
      const x = 2 + Math.floor(hash3(i, v, 1) * 12), y = 2 + Math.floor(hash3(i, v, 2) * 12);
      const h = 6 + Math.floor(hash3(i, v, 3) * 8);
      const g = mix(0x6f9a48, 0xb3b85c, hash3(i, v, 4));
      m.box(x, y, 0, 1, 1, h, (_x, _y, z) => shade(g, 0.78 + (z / h) * 0.36));
      m.box(x + 1, y, 0, 1, 1, Math.floor(h * 0.6), MAT.flat(shade(g, 0.86)));
      if (i % 3 === 0) { m.box(x, y, h, 1, 1, 4, MAT.flat(0x7a4a2a)).set(x, y, h + 4, 0xc9b07a); m.box(x, y + 1, h, 1, 1, 3, MAT.flat(0x8b5834)); }
    }
    return m;
  },
};

const flowers: PropModel = {
  variants: 5,
  build: (v) => {
    const m = tile(10);
    const hues = pick<readonly RGB[]>([[0xf5d34e, 0xffffff], [0xe2557a, 0xf7b6cc], [0x6f7ff0, 0xc3b8ff], [0xf08b3c, 0xf5d34e], [0xffffff, 0xf7b6cc, 0xf5d34e]], v);
    for (let i = 0; i < 9; i++) {
      const x = 2 + Math.floor(hash3(i, v, 1) * 12), y = 2 + Math.floor(hash3(i, v, 2) * 12), h = 2 + Math.floor(hash3(i, v, 3) * 3);
      m.box(x, y, 0, 1, 1, h, MAT.flat(0x5f9440));
      const c = pick(hues, i);
      m.set(x, y, h, c);
      if (i % 2 === 0) { m.set(x + 1, y, h, shade(c, 0.9)).set(x, y + 1, h, c).set(x - 1, y, h, c).set(x, y - 1, h, c).set(x, y, h, 0xf2b73a).set(x, y, h - 1, 0x5f9440); }
    }
    for (let i = 0; i < 5; i++) tuft(m, 2 + Math.floor(hash3(i, v, 5) * 11), 2 + Math.floor(hash3(i, v, 6) * 11), 2 + (i % 2));
    return m;
  },
};

const mushrooms: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(14);
    const cap = pick([0xd1402f, 0xb9713a, 0xd1402f, 0x8c5fb8], v), dots = v === 1 ? null : 0xfff4e4;
    mushroom(m, 7, 7, 5, 3.2, cap, dots);
    mushroom(m, 11, 10, 3, 2, cap, dots);
    mushroom(m, 5, 12, 2, 2, shade(cap, 1.06), dots);
    if (v !== 1) mushroom(m, 11, 5, 2, 1.2, cap, null);
    else mushroom(m, 12, 5, 4, 2, cap, dots);
    tuft(m, 3, 8, 3); tuft(m, 9, 13, 2);
    return m;
  },
};

const goldpile: PropModel = {
  variants: 3,
  build: (v) => {
    const m = tile(16);
    const gold = (x: number, y: number, z: number): RGB => { const n = hash3(x, y, z); return n > 0.8 ? 0xfff0a0 : n < 0.25 ? 0xd09a2c : 0xf2c244; };
    // Münzen quellen seitlich heraus, die Truhenfront bleibt frei.
    heightField(m, body(1, 1, 14, 14), (x, y) => Math.max(1.9 - Math.hypot(x - 13.4, y - 13) * 0.5, 1.5 - Math.hypot(x - 7, y - 14) * 0.4) + hash3(x, y, v) * 0.7, gold);
    // Truhe mit geöffnetem Deckel, die Öffnung zeigt zum Betrachter.
    const wood = (x: number, y: number, z: number): RGB => (z % 3 === 2 ? 0x6b3f22 : shade(0x9a5f30, 0.94 + hash3(x >> 2, y, z) * 0.14));
    m.box(3, 5, 0, 10, 6, 5, wood).box(3, 5, 0, 10, 6, 1, MAT.flat(0x5d3520));
    m.box(12, 10, 0, 1, 1, 5, MAT.flat(0xe0b03c)).box(3, 10, 0, 1, 1, 5, MAT.flat(0xc9952f)).box(12, 5, 0, 1, 1, 5, MAT.flat(0xc9952f));
        m.box(3, 10, 4, 10, 1, 1, MAT.flat(0xe0b03c)).box(12, 5, 4, 1, 6, 1, MAT.flat(0xe0b03c));
    m.box(4, 6, 4, 8, 4, 2, gold).box(5, 6, 6, 5, 3, 1, gold).set(7, 7, 7, 0xfff0a0);
    m.box(3, 3, 5, 10, 2, 5, wood).box(3, 4, 5, 10, 1, 5, MAT.flat(0x5d3520)).box(3, 4, 9, 10, 1, 1, MAT.flat(0xe0b03c)).box(3, 3, 5, 1, 2, 5, MAT.flat(0xc9952f)).box(12, 3, 5, 1, 2, 5, MAT.flat(0xc9952f));
    m.box(7, 10, 2, 2, 2, 2, MAT.flat(0xf6d469)).set(8, 11, 2, 0x5a3a1c);
    if (v === 1) { m.box(5, 13, 0, 3, 2, 3, MAT.noisy(0xc9a468, 0.12)).set(6, 13, 3, 0xf2c244); }
    if (v === 2) { m.set(9, 8, 7, MAT.glow(0xff6a7c)).set(6, 9, 6, MAT.glow(0x72e0ff)); }
    m.set(8, 8, 7, MAT.glow(0xfff2b0)).set(13, 13, 1, MAT.glow(0xfff2b0)).set(4, 13, 1, MAT.glow(0xfff2b0));
    return m;
  },
};

const claymound: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(16);
    const c = pick([0xb8714a, 0xb06a48, 0xc07c52, 0xaa6644], v);
    heightField(m, body(1, 1, 14, 14), (x, y) => {
      const d = Math.hypot(x - 7, (y - 7) * 1.08);
      const h = pick([8, 7, 6, 9], v) * (1 - (d / 7) ** 2) + noise2(x, y, 4, v) * 2.6 - 1;
      return Math.max(d < 6.6 ? 1 : 0, Math.floor(h / 2) * 2 + (h > 0 ? 1 : 0)); // Stufen wie abgestochener Ton
    }, (x, y, z, top) => (z === top ? shade(mix(c, 0xe9b48a, 0.24), 0.95 + hash3(x, y, 1) * 0.1) : shade(c, z % 2 ? 0.96 : 0.84)));
    m.box(11, 11, 0, 3, 2, 2, MAT.flat(shade(c, 1.12))).box(12, 11, 2, 2, 2, 1, MAT.flat(shade(c, 1.2)));
    if (v % 2 === 0) m.line(5, 11, 2, 3, 13, 9, 0xc0905a).box(5, 11, 1, 2, 1, 3, MAT.flat(COL.iron));
    else tuft(m, 2, 11, 3);
    return m;
  },
};

const flaxpatch: PropModel = {
  variants: 4,
  build: (v) => {
    const m = tile(14);
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
      const e = Math.min(x, y, 15 - x, 15 - y);
      if (hash3(x, y, v) < (e < 3 ? 0.7 : 0.42)) continue;
      const h = 5 + Math.floor(hash3(x, y, v + 4) * 5) - (e < 3 ? 2 : 0);
      const stem = mix(0x7fae54, 0xb9c46a, hash3(x, y, 8) * 0.7);
      m.box(x, y, 0, 1, 1, h, (_x, _y, z) => shade(stem, 0.72 + (z / h) * 0.4));
      const f = hash3(x, y, v + 7);
      m.set(x, y, h, f > 0.46 ? (f > 0.8 ? 0xb9ccff : 0x6d8cf0) : 0xc6cf74);
    }
    return m;
  },
};

/** Naturobjekte der Landschaft, je eine Kachel groß. */
export const NATURE_MODELS: Record<string, PropModel> = {
  oak, pine: pineProp, birch, bush: bushProp, berrybush, rock: rockProp, bigrock, crag, stump, reeds, flowers, mushrooms, goldpile, claymound, flaxpatch,
};
