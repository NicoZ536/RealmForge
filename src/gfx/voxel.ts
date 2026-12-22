/**
 * Voxel-Modell und Bauprimitive. Ein Voxel entspricht einem Pixel im Sprite.
 * Koordinaten: x → rechts-unten, y → links-unten, z → oben. Eine Kachel misst 16×16 Voxel.
 * Sichtbar sind bei Rotation 0 die Flächen +x (rechte Seite) und +y (linke Seite) sowie oben.
 */
export type RGB = number; // 0xRRGGBB
/** Bit 24: selbstleuchtend (Fenster, Glut, Magie). */
export const GLOW = 0x1000000;
export const TILE = 16;

export type Paint = RGB | ((x: number, y: number, z: number) => RGB);

export const hash3 = (x: number, y: number, z: number): number => {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(z + 23, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function mix(a: RGB, b: RGB, t: number): RGB {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
export function shade(c: RGB, f: number): RGB {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
  return (c & GLOW) | (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export type Axis = 'x' | 'y';
export type Face = '+x' | '+y' | '-x' | '-y';

export class Voxels {
  readonly data: Uint32Array;
  constructor(readonly w: number, readonly d: number, readonly h: number) {
    this.data = new Uint32Array(w * d * h);
  }

  /** 0 = leer; Farben werden intern um Bit 25 markiert, damit Schwarz möglich ist. */
  get(x: number, y: number, z: number): number {
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h) return 0;
    return this.data[(z * this.d + y) * this.w + x] as number;
  }
  set(x: number, y: number, z: number, paint: Paint): this {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h) return this;
    const c = typeof paint === 'function' ? paint(x, y, z) : paint;
    this.data[(z * this.d + y) * this.w + x] = (c & 0x1ffffff) | 0x2000000;
    return this;
  }
  clear(x: number, y: number, z: number): this {
    if (x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h) this.data[(z * this.d + y) * this.w + x] = 0;
    return this;
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint): this {
    for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, z + k, paint);
    return this;
  }
  carve(x: number, y: number, z: number, w: number, d: number, h: number): this {
    for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.clear(x + i, y + j, z + k);
    return this;
  }

  /** Satteldach; `axis` = Firstrichtung. (x,y,w,d) = Grundfläche inkl. Überstand. Giebel werden mit `gable` gefüllt. */
  gable(x: number, y: number, z: number, w: number, d: number, axis: Axis, roof: Paint, gable: Paint, steep = 1, overhang = 1): this {
    const span = axis === 'x' ? d : w;
    const len = axis === 'x' ? w : d;
    const half = span / 2;
    for (let s = 0; s < span; s++) {
      const dist = s < half ? s : span - 1 - s;
      const top = Math.floor(dist * steep) + 1;
      const below = Math.floor((dist - 1) * steep);
      for (let l = 0; l < len; l++) {
        for (let k = 0; k <= top; k++) {
          const skin = k >= below;
          const inside = l >= overhang && l < len - overhang;
          if (!skin && !inside) continue;
          const px = axis === 'x' ? x + l : x + s;
          const py = axis === 'x' ? y + s : y + l;
          this.set(px, py, z + k, skin ? roof : gable);
        }
      }
    }
    return this;
  }

  /** Walm-/Pyramidendach über rechteckiger Grundfläche. */
  hip(x: number, y: number, z: number, w: number, d: number, roof: Paint, steep = 1, maxH = 99): this {
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        const dist = Math.min(i, j, w - 1 - i, d - 1 - j);
        const top = Math.min(maxH, Math.floor(dist * steep) + 1);
        for (let k = Math.max(0, Math.min(maxH, Math.floor((dist - 1) * steep))); k <= top; k++) this.set(x + i, y + j, z + k, roof);
      }
    }
    return this;
  }

  cylinder(cx: number, cy: number, z: number, r: number, h: number, paint: Paint): this {
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (i * i + j * j <= r * r + 0.4) for (let k = 0; k < h; k++) this.set(cx + i, cy + j, z + k, paint);
    }
    return this;
  }
  cone(cx: number, cy: number, z: number, r: number, h: number, paint: Paint): this {
    for (let k = 0; k < h; k++) this.cylinder(cx, cy, z + k, r * (1 - k / h), 1, paint);
    return this;
  }
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint): this {
    for (let k = -Math.ceil(rz); k <= rz; k++) for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
      if ((i * i) / (rx * rx) + (j * j) / (ry * ry) + (k * k) / (rz * rz) <= 1) this.set(cx + i, cy + j, cz + k, paint);
    }
    return this;
  }
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint): this {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))));
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, z0 + ((z1 - z0) * i) / n, paint);
    return this;
  }

  /** Kopiert ein anderes Modell (leere Voxel werden übersprungen). */
  stamp(other: Voxels, x: number, y: number, z: number): this {
    for (let k = 0; k < other.h; k++) for (let j = 0; j < other.d; j++) for (let i = 0; i < other.w; i++) {
      const c = other.get(i, j, k);
      if (c) this.set(x + i, y + j, z + k, c & 0x1ffffff);
    }
    return this;
  }

  /** Rechteck auf einer Außenwand aufmalen/aufsetzen. `at` = Wandkoordinate, `u` = Position entlang der Wand. */
  panel(face: Face, at: number, u: number, z: number, w: number, h: number, paint: Paint, depth = 1): this {
    for (let t = 0; t < depth; t++) for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
      const sign = face[0] === '+' ? 1 : -1;
      if (face[1] === 'x') this.set(at + sign * t, u + i, z + k, paint);
      else this.set(u + i, at + sign * t, z + k, paint);
    }
    return this;
  }

  rotated(rot: number): Voxels {
    const turns = ((rot % 4) + 4) % 4;
    if (turns === 0) return this;
    // Zwei und drei Vierteldrehungen entstehen durch Hintereinanderausführung.
    return this.quarterTurn().rotated(turns - 1);
  }

  private quarterTurn(): Voxels {
    const next = new Voxels(this.d, this.w, this.h);
    for (let z = 0; z < this.h; z++) for (let y = 0; y < this.d; y++) for (let x = 0; x < this.w; x++) {
      const c = this.get(x, y, z);
      if (c) next.data[(z * next.d + x) * next.w + (this.d - 1 - y)] = c;
    }
    return next;
  }

  /** Höchster belegter z-Wert + 1. */
  height(): number {
    for (let z = this.h - 1; z >= 0; z--) {
      const start = z * this.w * this.d;
      for (let i = start; i < start + this.w * this.d; i++) if (this.data[i]) return z + 1;
    }
    return 0;
  }
  /** Schneidet alles oberhalb von z ab (Bauzustand). */
  clip(z: number): Voxels {
    const out = new Voxels(this.w, this.d, this.h);
    out.data.set(this.data.subarray(0, Math.max(0, Math.min(this.h, Math.ceil(z))) * this.w * this.d));
    return out;
  }
}

// ───────────────────────────── Materialien ─────────────────────────────

const jitter = (base: RGB, amount: number) => (x: number, y: number, z: number): RGB => shade(base, 1 + (hash3(x, y, z) - 0.5) * amount);

export const MAT = {
  flat: (c: RGB): Paint => c,
  noisy: (c: RGB, amount = 0.14): Paint => jitter(c, amount),
  /** Senkrechte Bretterwand. */
  planks: (c: RGB = 0x9a6a3c): Paint => (x, y, z) => {
    const u = x + y;
    const board = Math.floor(u / 3);
    return shade(c, (u % 3 === 0 ? 0.78 : 1) * (0.92 + hash3(board, 3, 0) * 0.18) * (hash3(x, y, Math.floor(z / 4)) > 0.93 ? 0.88 : 1));
  },
  /** Waagerechte Rundhölzer. */
  logs: (c: RGB = 0x8a5a32): Paint => (x, y, z) => shade(c, [0.72, 1, 1.12][z % 3]! * (0.94 + hash3(Math.floor((x + y) / 5), z, 1) * 0.12)),
  bricks: (c: RGB = 0xb4583c, mortar: RGB = 0xc9a183): Paint => (x, y, z) => {
    const row = Math.floor(z / 3);
    const u = x + y + (row % 2) * 3;
    return z % 3 === 2 || u % 6 === 5 ? mix(c, mortar, 0.55) : shade(c, 0.88 + hash3(Math.floor(u / 6), row, 7) * 0.26);
  },
  stone: (c: RGB = 0x9b9a93): Paint => (x, y, z) => {
    const row = Math.floor(z / 4);
    const u = x + y + (row % 2) * 3 + Math.floor(hash3(row, 1, 1) * 3);
    return z % 4 === 3 || u % 7 === 6 ? shade(c, 0.74) : shade(c, 0.9 + hash3(Math.floor(u / 7), row, 9) * 0.2);
  },
  plaster: (c: RGB = 0xeadfc4): Paint => jitter(c, 0.07),
  /** Fachwerk: Putz mit Balkenraster. */
  timber: (wall: RGB = 0xeadfc4, beam: RGB = 0x6b4226, step = 8, z0 = 0, floor = 9): Paint => (x, y, z) => {
    const u = x + y;
    const k = z - z0;
    if (u % step === 0 || k % floor === 0 || k % floor === floor - 1) return shade(beam, 0.95 + hash3(x, y, z) * 0.12);
    const seg = Math.floor(u / step) + Math.floor(k / floor);
    if (seg % 3 === 0 && (u % step) === (k % floor)) return beam;
    return shade(wall, 0.96 + hash3(x, y, z) * 0.07);
  },
  thatch: (c: RGB = 0xd2a64f): Paint => (x, y, z) => shade(c, 0.8 + hash3(x + y * 3, Math.floor(z / 2), 5) * 0.32 - (z % 4 === 0 ? 0.12 : 0)),
  /** Schindeln/Ziegel mit Reihen entlang der Höhe. */
  shingles: (c: RGB = 0xb5503a): Paint => (x, y, z) => {
    const row = Math.floor(z / 2);
    const u = x + y + (row % 2) * 2;
    return shade(c, (z % 2 === 0 ? 0.82 : 1.02) * (0.9 + hash3(Math.floor(u / 4), row, 11) * 0.22) * (u % 4 === 0 ? 0.88 : 1));
  },
  metal: (c: RGB = 0x5c8f83): Paint => (x, y, z) => shade(c, ((x + y) % 5 === 0 ? 0.8 : 1) * (0.95 + hash3(x, y, z) * 0.1)),
  leaves: (c: RGB = 0x4f8f3a): Paint => (x, y, z) => {
    const n = hash3(x, y, z);
    return shade(c, n > 0.8 ? 1.28 : n < 0.25 ? 0.76 : 1);
  },
  soil: (c: RGB = 0x7a5232): Paint => jitter(c, 0.24),
  water: (c: RGB = 0x3f8fc4): Paint => (x, y, z) => ((x * 3 + y * 5 + z) % 17 === 0 ? mix(c, 0xffffff, 0.5) : shade(c, 0.96 + hash3(x, y, 1) * 0.1)),
  cloth: (a: RGB, b: RGB, step = 3): Paint => (x, y) => (Math.floor((x + y) / step) % 2 === 0 ? a : b),
  glow: (c: RGB = 0xffcf6b): Paint => c | GLOW,
} as const;

/** Gemeinsame Farbwelt der Bauten. */
export const COL = {
  wood: 0x9a6a3c, darkWood: 0x6b4226, lightWood: 0xc0905a, stone: 0x9b9a93, darkStone: 0x6f6e73, lightStone: 0xc3bfb2,
  plaster: 0xeadfc4, brick: 0xb4583c, thatch: 0xd2a64f, redRoof: 0xb5483a, blueRoof: 0x3f5f91, greenRoof: 0x4c7a55, purpleRoof: 0x6d4a86,
  slate: 0x55606e, copper: 0x5c9a86, gold: 0xe9b949, iron: 0x7d8794, leaf: 0x4f8f3a, grass: 0x7fae4d, soil: 0x7a5232, sand: 0xdcc48a,
  water: 0x3f8fc4, window: 0xffcf6b, glassDay: 0x8fc7dc, red: 0xc2413b, blue: 0x3a62b0, cream: 0xf3e9d2, magic: 0x9b6bff, crystal: 0x7fe3ea, fire: 0xff8b3d,
} as const;
