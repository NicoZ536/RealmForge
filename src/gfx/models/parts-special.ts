/** Wiederverwendbare Bauteile für Sonderbauten, Regionalbauten, Schmuck, Natur und Weltwunder. */
import { COL, MAT, hash3, mix, shade, type Axis, type Face, type Paint, type RGB, type Voxels } from '../voxel';

/** Grundfläche eines Baukörpers. */
export interface Body { x: number; y: number; w: number; d: number }
export const body = (x: number, y: number, w: number, d: number): Body => ({ x, y, w, d });
export const ALL_FACES: readonly Face[] = ['+x', '+y', '-x', '-y'];

/** Wandkoordinate der äußersten Voxelschicht. */
export const wallAt = (b: Body, f: Face): number => (f === '+x' ? b.x + b.w - 1 : f === '-x' ? b.x : f === '+y' ? b.y + b.d - 1 : b.y);
/** Beginn und Länge der Wand entlang ihrer Laufrichtung. */
export const wallSpan = (b: Body, f: Face): [start: number, length: number] => (f[1] === 'x' ? [b.y, b.d] : [b.x, b.w]);
export const outward = (f: Face): number => (f[0] === '+' ? 1 : -1);

/** Verteilt `n` gleich breite Elemente mittig ausgewogen auf die Wände. */
export function along(b: Body, faces: readonly Face[], n: number, width: number, draw: (face: Face, at: number, u: number, i: number) => void): void {
  for (const f of faces) {
    const [start, len] = wallSpan(b, f);
    for (let i = 0; i < n; i++) draw(f, wallAt(b, f), Math.round(start + (len * (i + 0.5)) / n - width / 2), i);
  }
}

/** Voxel auf einer Wand, `o` Schichten nach außen versetzt. */
export function put(m: Voxels, f: Face, at: number, u: number, z: number, o: number, paint: Paint): void {
  const p = at + outward(f) * o;
  if (f[1] === 'x') m.set(p, u, z, paint); else m.set(u, p, z, paint);
}

// ───────────── Rauschen ─────────────

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Weiches Wertrauschen 0..1. */
export function noise2(x: number, y: number, size: number, seed = 0): number {
  const fx = x / size, fy = y / size;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = smooth(fx - ix), ty = smooth(fy - iy);
  const a = hash3(ix, iy, seed), b = hash3(ix + 1, iy, seed), c = hash3(ix, iy + 1, seed), d = hash3(ix + 1, iy + 1, seed);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}

// ───────────── Oberflächen ─────────────

/** Mauerwerk auf runden Türmen: Fugen folgen dem Umfang. */
export const roundStone = (cx: number, cy: number, r: number, c: RGB = COL.stone, course = 4, len = 5): Paint => (x, y, z) => {
  const row = Math.floor(z / course);
  const u = Math.round(((Math.atan2(y - cy, x - cx) + Math.PI) * r) + (row % 2) * (len / 2));
  if (z % course === course - 1 || u % len === 0) return shade(c, 0.8);
  return shade(c, 0.93 + hash3(Math.floor(u / len), row, 5) * 0.16);
};
/** Glatter heller Quader mit feinen Lagerfugen (Marmor, Sandstein). */
export const ashlar = (c: RGB, course = 5, len = 8): Paint => (x, y, z) => {
  const row = Math.floor(z / course);
  const u = x + y + (row % 2) * Math.floor(len / 2);
  return z % course === course - 1 || u % len === 0 ? shade(c, 0.88) : shade(c, 0.97 + hash3(Math.floor(u / len), row, 3) * 0.07);
};
/** Felsige Fläche mit Schichtung und Bruchkanten. */
export const rock = (c: RGB, seed = 0): Paint => (x, y, z) => {
  const strata = noise2(x + y, z * 2, 5, seed);
  const chip = hash3(x >> 1, (y >> 1) + seed, z >> 1);
  return shade(c, 0.84 + strata * 0.26 + (chip > 0.84 ? 0.12 : chip < 0.13 ? -0.14 : 0));
};
/** Pflaster aus unregelmäßigen Platten. */
export const paving = (c: RGB = 0xb9b1a0, size = 4): Paint => (x, y) => {
  const row = Math.floor(y / size);
  const u = x + (row % 2) * Math.floor(size / 2);
  return y % size === 0 || u % size === 0 ? shade(c, 0.82) : shade(c, 0.94 + hash3(Math.floor(u / size), row, 2) * 0.13);
};
export const grass = (c: RGB = COL.grass): Paint => (x, y) => shade(c, 0.92 + noise2(x, y, 4, 3) * 0.14 + (hash3(x, y, 9) > 0.9 ? 0.1 : 0));
/** Schnee mit bläulichen Mulden. */
export const snow: Paint = (x, y, z) => mix(0xffffff, 0xcfe0f2, noise2(x + z, y, 5, 4) * 0.8);

/** Laubwerk: unten kühl und dunkel, oben sonnig, mit kleinen Blattbüscheln. */
export const foliage = (c: RGB, z0: number, z1: number, warm: RGB = 0xe8e070): Paint => {
  const dark = mix(shade(c, 0.66), 0x1f3f5a, 0.2), light = mix(shade(c, 1.12), warm, 0.26);
  return (x, y, z) => {
    const t = Math.max(0, Math.min(1, (z - z0) / Math.max(1, z1 - z0)));
    const n = hash3(x >> 1, y >> 1, z >> 1);
    const base = t < 0.5 ? mix(dark, c, t * 2) : mix(c, light, t * 2 - 1);
    return shade(base, n > 0.8 ? 1.14 : n < 0.2 ? 0.87 : 1);
  };
};

/** Unregelmäßiger Ballen (Laub, Schnee, Wolke, Fels). Mittelpunkte dürfen gebrochen sein. */
export function blob(m: Voxels, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint, rough = 0.22, seed = 0): void {
  // Große Ballen bleiben innen hohl, das Innere ist nie zu sehen.
  const small = Math.min(rx, ry, rz), core = small > 6 ? ((small - 3) / small) ** 2 * (1 - rough) : 0;
  for (let z = Math.floor(cz - rz); z <= cz + rz; z++) for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
    if (q >= core && q <= 1 && (q <= 1 - rough || q <= 1 - hash3((x >> 1) + seed, y >> 1, z >> 1) * rough)) m.set(x, y, z, paint);
  }
}

/** Höhenfeld: `height` in Voxeln (≤ 0 = leer); `paint` erhält zusätzlich die Säulenhöhe. */
export function heightField(m: Voxels, b: Body, height: (x: number, y: number) => number, paint: (x: number, y: number, z: number, top: number) => RGB): void {
  for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) {
    const h = Math.round(height(x, y));
    for (let z = 0; z < h; z++) m.set(x, y, z, paint(x, y, z, h - 1));
  }
}

/** Flacher Untergrund mit ausgefranster Kante, damit Bauplätze weich ins Gelände übergehen. */
export function ground(m: Voxels, paint: Paint, inset = 1, z = 0, ragged = 3, seed = 0): void {
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) {
    const e = Math.min(x, y, m.w - 1 - x, m.d - 1 - y);
    const corner = Math.min(x, m.w - 1 - x) + Math.min(y, m.d - 1 - y);
    if (e >= inset + noise2(x, y, 4, seed + 11) * ragged && corner > inset + 4) m.set(x, y, z, paint);
  }
}

// ───────────── Dächer ─────────────

export interface RoofOptions { wall?: Paint; steep?: number; over?: number; trim?: Paint; ridge?: Paint }
/** Satteldach auf einem Baukörper; `z` = Mauerkrone. Liefert die Firsthöhe. */
export function roof(m: Voxels, b: Body, z: number, axis: Axis, paint: Paint, o: RoofOptions = {}): number {
  const { steep = 1, over = 2, trim, ridge, wall = MAT.plaster() } = o;
  const z0 = z - Math.floor((over - 1) * steep);
  const w = b.w + over * 2, d = b.d + over * 2, x = b.x - over, y = b.y - over;
  m.gable(x, y, z0, w, d, axis, paint, wall, steep, over);
  const span = axis === 'x' ? d : w, len = axis === 'x' ? w : d;
  const mid = Math.floor((span - 1) / 2);
  const top = z0 + Math.floor(mid * steep) + 1;
  if (trim) for (let s = 0; s < span; s++) {
    const t = z0 + Math.floor(Math.min(s, span - 1 - s) * steep) + 1;
    for (const l of [0, len - 1]) for (let k = 0; k < 2; k++) {
      if (axis === 'x') m.set(x + l, y + s, t - k, trim); else m.set(x + s, y + l, t - k, trim);
    }
  }
  if (ridge) for (let l = 0; l < len; l++) for (let s = mid; s <= span - 1 - mid; s++) {
    if (axis === 'x') m.set(x + l, y + s, top + 1, ridge); else m.set(x + s, y + l, top + 1, ridge);
  }
  return top + (ridge ? 1 : 0);
}

/** Steiler Turmhelm: quadratischer Fuß, nach oben achteckig. Liefert die Spitze. */
export function spire(m: Voxels, b: Body, z: number, h: number, paint: Paint, finial: RGB | null = COL.gold): number {
  const mx = b.x + (b.w - 1) / 2, my = b.y + (b.d - 1) / 2;
  for (let k = 0; k < h; k++) {
    const f = 1 - k / h;
    const rx = Math.max(0.5, ((b.w - 1) / 2) * f + 0.25), ry = Math.max(0.5, ((b.d - 1) / 2) * f + 0.25);
    const cut = k < h * 0.12 ? 2 : 1.52;
    if (b.w <= 2 && b.d <= 2 && k > h * 0.5) { m.set(b.x, b.y, z + k, paint); continue; } // Fialen laufen spitz aus
    for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) {
      const dx = Math.abs(x - mx) / rx, dy = Math.abs(y - my) / ry;
      if (dx <= 1 && dy <= 1 && (dx + dy <= cut || rx < 1.2)) m.set(x, y, z + k, paint);
    }
  }
  if (finial === null) return z + h;
  const cx = Math.floor(mx), cy = Math.floor(my), w = b.w % 2 ? 1 : 2, d = b.d % 2 ? 1 : 2;
  m.box(cx, cy, z + h - 1, w, d, 1, MAT.flat(shade(finial, 0.8))).box(cx, cy, z + h, 1, 1, 5, MAT.flat(finial));
  m.box(cx - 1, cy, z + h + 2, 3, 1, 1, MAT.flat(finial)).box(cx, cy - 1, z + h + 2, 1, 3, 1, MAT.flat(finial));
  return z + h + 5;
}

/** Hohler Baukörper mit Dielenboden: spart Rechenzeit und zeigt im Rohbau echte Mauern. */
export function shell(m: Voxels, b: Body, z: number, h: number, paint: Paint): Voxels {
  m.box(b.x, b.y, z, b.w, 1, h, paint).box(b.x, b.y + b.d - 1, z, b.w, 1, h, paint).box(b.x, b.y + 1, z, 1, b.d - 2, h, paint).box(b.x + b.w - 1, b.y + 1, z, 1, b.d - 2, h, paint);
  return m.box(b.x + 1, b.y + 1, z, b.w - 2, b.d - 2, 1, MAT.flat(0x7a5636)).box(b.x + 1, b.y + 1, z + h - 1, b.w - 2, b.d - 2, 1, MAT.flat(0x6b4c34));
}
/** Hohler Rundturm, sonst wie `shell`. */
export function tube(m: Voxels, cx: number, cy: number, z: number, r: number, h: number, paint: Paint): Voxels {
  const R = Math.ceil(r), out = r * r + 0.4, inner = Math.max(0, r - 1.5) ** 2;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const q = i * i + j * j;
    if (q > out) continue;
    if (q < inner) { m.set(cx + i, cy + j, z, 0x7a5636).set(cx + i, cy + j, z + h - 1, 0x6b4c34); continue; }
    for (let k = 0; k < h; k++) m.set(cx + i, cy + j, z + k, paint);
  }
  return m;
}

/** Kuppel; `ribs` malt Rippen in Akzentfarbe. */
export function dome(m: Voxels, cx: number, cy: number, z: number, r: number, h: number, paint: Paint, rib?: RGB, ribs = 8): void {
  for (let k = 0; k <= h; k++) {
    const f = Math.sqrt(Math.max(0, 1 - (k / (h + 0.6)) ** 2)) * r;
    m.cylinder(cx, cy, z + k, f, 1, rib === undefined ? paint : (x, y, zz) => {
      const a = ((Math.atan2(y - cy, x - cx) / Math.PI + 1) * ribs) / 2;
      const dist = Math.abs(a - Math.round(a)) * ((2 * Math.PI) / ribs) * Math.hypot(x - cx, y - cy);
      return dist < 0.55 ? rib : typeof paint === 'function' ? paint(x, y, zz) : paint;
    });
  }
}

/** Zinnenkranz. */
export function battlements(m: Voxels, b: Body, z: number, paint: Paint, h = 2, step = 4): void {
  for (let i = 0; i < b.w; i++) if (i % step < step / 2) m.box(b.x + i, b.y, z, 1, 1, h, paint).box(b.x + i, b.y + b.d - 1, z, 1, 1, h, paint);
  for (let i = 0; i < b.d; i++) if (i % step < step / 2) m.box(b.x, b.y + i, z, 1, 1, h, paint).box(b.x + b.w - 1, b.y + i, z, 1, 1, h, paint);
}

/** Umlaufendes Gesims. */
export function cornice(m: Voxels, b: Body, z: number, paint: Paint, out = 1, h = 1): void {
  for (let k = 0; k < h; k++) for (let y = -out; y < b.d + out; y++) for (let x = -out; x < b.w + out; x++) {
    if (x < 0 || y < 0 || x >= b.w || y >= b.d) m.set(b.x + x, b.y + y, z + k, paint);
  }
}

/** Eckquader in Akzentfarbe. */
export function quoins(m: Voxels, b: Body, z: number, h: number, paint: Paint): void {
  for (const x of [b.x, b.x + b.w - 1]) for (const y of [b.y, b.y + b.d - 1]) m.box(x, y, z, 1, 1, h, paint);
  for (let k = 0; k < h; k += 4) for (const f of ALL_FACES) {
    const [s, l] = wallSpan(b, f);
    for (const u of [s + 1, s + l - 2]) for (let j = 0; j < 2 && k + j < h; j++) put(m, f, wallAt(b, f), u, z + k + j, 0, paint);
  }
}

// ───────────── Öffnungen ─────────────

export interface WindowOptions { w?: number; h?: number; glass?: RGB; frame?: RGB | null; arch?: boolean; sill?: boolean; mullion?: boolean }
/** Leuchtendes Fenster; `u`/`z` bezeichnen die untere Ecke der Scheibe. */
export function windowPane(m: Voxels, f: Face, at: number, u: number, z: number, o: WindowOptions = {}): void {
  const { w = 2, h = 3, glass = COL.window, frame = COL.darkWood, arch = false, sill = true, mullion = false } = o;
  if (frame !== null) for (let k = 0; k <= h; k++) for (let i = -1; i <= w; i++) {
    if (arch && k === h && (i === -1 || i === w)) continue;
    put(m, f, at, u + i, z + k, 0, frame);
  }
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
    if (arch && w > 2 && k === h - 1 && (i === 0 || i === w - 1)) { if (frame !== null) put(m, f, at, u + i, z + k, 0, frame); continue; }
    const bar = mullion && w > 2 && i === Math.floor(w / 2) && w % 2 === 1;
    put(m, f, at, u + i, z + k, 0, bar && frame !== null ? frame : MAT.glow(k === h - 1 ? shade(glass, 0.9) : glass));
  }
  if (sill && frame !== null) for (let i = -1; i <= w; i++) put(m, f, at, u + i, z - 1, 1, shade(frame, 1.25));
}

export interface DoorOptions { w?: number; h?: number; paint?: Paint; frame?: RGB; arch?: boolean; step?: Paint | null; knob?: boolean }
export function door(m: Voxels, f: Face, at: number, u: number, z: number, o: DoorOptions = {}): void {
  const { w = 4, h = 7, paint = MAT.planks(0x7a4a26), frame = COL.darkWood, arch = true, step = MAT.flat(COL.lightStone), knob = true } = o;
  for (let k = 0; k <= h; k++) for (let i = -1; i <= w; i++) {
    const cut = arch && k === h && (i < 1 || i > w - 2);
    if (cut) continue;
    const edge = i < 0 || i === w || k === h || (arch && k === h - 1 && (i === 0 || i === w - 1));
    put(m, f, at, u + i, z + k, 0, edge ? frame : paint);
  }
  if (knob) put(m, f, at, u + w - 2, z + Math.floor(h / 2) - 1, 0, COL.gold);
  if (step !== null) for (let i = -1; i <= w; i++) { put(m, f, at, u + i, z, 1, step); if (z > 0) for (let k = 0; k < z; k++) put(m, f, at, u + i, k, 2, step); }
}

/** Rundes Rosettenfenster. */
export function rosette(m: Voxels, f: Face, at: number, cu: number, cz: number, r: number, colors: readonly RGB[], frame: RGB): void {
  const R = Math.ceil(r) + 1;
  for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) {
    const q = Math.hypot(i, k);
    if (q > r + 1.1) continue;
    if (q > r + 0.1) { put(m, f, at, cu + i, cz + k, 0, frame); continue; }
    const a = Math.floor(((Math.atan2(k, i) / Math.PI + 1) * 8) / 2 + 0.5) % 8;
    const c = q < 1 ? COL.window : colors[(a + (q > r * 0.6 ? 1 : 0)) % colors.length]!;
    put(m, f, at, cu + i, cz + k, 0, MAT.glow(c));
  }
}

// ───────────── Requisiten ─────────────

export function chimney(m: Voxels, x: number, y: number, z: number, h: number, w = 3, paint: Paint = MAT.bricks(0x9c5a44)): void {
  m.box(x, y, z, w, w, h, paint).box(x - 0, y - 0, z + h, w, w, 1, MAT.flat(0x55494c));
  if (w > 2) m.box(x + 1, y + 1, z + h, w - 2, w - 2, 1, MAT.flat(0x2a2024));
}
export function barrel(m: Voxels, x: number, y: number, z = 0, c: RGB = 0x9a6233): void {
  m.box(x, y, z, 3, 3, 4, (xx, yy, zz) => (zz - z === 1 || zz - z === 3 ? COL.iron : shade(c, 0.9 + ((xx + yy) % 2) * 0.16)));
  m.set(x + 1, y + 1, z + 4, shade(c, 1.2));
}
export function crate(m: Voxels, x: number, y: number, z = 0, s = 4, c: RGB = 0xb98a52, fill?: Paint): void {
  m.box(x, y, z, s, s, s, (xx, yy, zz) => {
    const e = +(xx === x || xx === x + s - 1) + +(yy === y || yy === y + s - 1) + +(zz === z || zz === z + s - 1);
    return shade(c, e >= 2 ? 0.72 : 1.04);
  });
  if (fill) { m.box(x + 1, y + 1, z + s - 1, s - 2, s - 2, 1, fill); m.set(x + 1, y + 1, z + s, fill); }
}
export function sack(m: Voxels, x: number, y: number, z = 0, c: RGB = 0xd8c08c): void {
  m.box(x, y, z, 3, 3, 3, MAT.noisy(c, 0.12)).set(x + 1, y + 1, z + 3, shade(c, 0.8));
}
/** Zaun entlang einer Achse. */
export function fence(m: Voxels, x: number, y: number, len: number, axis: Axis, c: RGB = 0xa87646, h = 4): void {
  for (let i = 0; i < len; i++) {
    const px = axis === 'x' ? x + i : x, py = axis === 'x' ? y : y + i;
    if (i % 4 === 0 || i === len - 1) m.box(px, py, 0, 1, 1, h, MAT.flat(shade(c, 0.85)));
    else m.set(px, py, h - 2, c).set(px, py, h - 4 >= 0 ? h - 4 : 0, shade(c, 0.9));
  }
}
/** Holzstapel; Stämme liegen entlang `axis`. */
export function logPile(m: Voxels, x: number, y: number, z: number, len: number, rows: number, axis: Axis, c: RGB = 0x8a5a32, thick = 3): void {
  for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) {
    const off = i * thick + Math.floor((r * thick) / 2);
    for (let a = 0; a < thick; a++) for (let k = 0; k < thick; k++) for (let l = 0; l < len; l++) {
      if (thick > 2 && (a === 0 || a === thick - 1) && k === thick - 1 && r === rows - 1) continue;
      const end = l === 0 || l === len - 1;
      const heart = a > 0 && a < thick - 1 && k > 0 && k < thick - 1;
      const col = end ? (heart ? 0xb98a52 : 0xe0b877) : shade(c, [0.74, 1, 1.14][k % 3]! * (0.92 + hash3(i, r, a) * 0.14));
      if (axis === 'x') m.set(x + l, y + off + a, z + r * thick + k, col); else m.set(x + off + a, y + l, z + r * thick + k, col);
    }
  }
}
export function lanternPost(m: Voxels, x: number, y: number, z = 0, h = 9, glow: RGB = COL.window): void {
  m.box(x, y, z, 1, 1, h, MAT.flat(0x3d3a45)).set(x, y, z + h, 0x3d3a45);
  m.set(x, y, z + h + 1, MAT.glow(glow)).set(x, y, z + h + 2, MAT.glow(glow)).set(x, y, z + h + 3, 0x3d3a45);
}
export function torch(m: Voxels, f: Face, at: number, u: number, z: number): void {
  put(m, f, at, u, z, 1, COL.darkWood); put(m, f, at, u, z + 1, 1, MAT.glow(COL.fire)); put(m, f, at, u, z + 2, 1, MAT.glow(0xffd76b));
}
/** Wehende Fahne an einem Mast; weht nach +x bzw. +y. */
export function flag(m: Voxels, x: number, y: number, z: number, h: number, c: RGB, frame = 0, o: { len?: number; tall?: number; axis?: Axis; accent?: RGB } = {}): void {
  const { len = 7, tall = 4, axis = 'x', accent } = o;
  m.box(x, y, z, 1, 1, h, MAT.flat(0x8a6a44)).set(x, y, z + h, COL.gold);
  for (let i = 1; i <= len; i++) {
    const wave = Math.round(Math.sin(i * 0.9 - (frame * Math.PI) / 2) * (i > 2 ? 0.95 : 0.4));
    const side = Math.round(Math.cos(i * 0.8 - (frame * Math.PI) / 2) * 0.6 * (i / len));
    const cut = i === len ? 1 : 0;
    for (let k = cut; k < tall - cut; k++) {
      const col = accent !== undefined && (k === Math.floor(tall / 2) || i === 1) ? accent : shade(c, wave > 0 ? 1.12 : wave < 0 ? 0.86 : 1);
      if (axis === 'x') m.set(x + i, y + side, z + h - tall + k + wave, col); else m.set(x + side, y + i, z + h - tall + k + wave, col);
    }
  }
}
/** Hängendes Wandbanner mit Zacken. */
export function wallBanner(m: Voxels, f: Face, at: number, u: number, z: number, w: number, h: number, c: RGB, trim: RGB = COL.gold): void {
  for (let i = -1; i <= w; i++) put(m, f, at, u + i, z + h, 1, COL.darkWood);
  for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) {
    if (k === 0 && i % 2 === 1) continue;
    const mid = w > 2 && i > 0 && i < w - 1 && k >= Math.floor(h / 2) && k <= Math.floor(h / 2) + 1;
    put(m, f, at, u + i, z + k, 1, k === h - 1 || mid ? trim : c);
  }
}
/** Kristallnadel aus facettierten Schichten; `lean` neigt die Spitze. */
export function crystal(m: Voxels, x: number, y: number, z: number, h: number, r: number, c: RGB, lean: [number, number] = [0, 0], glow = true): void {
  for (let k = 0; k < h; k++) {
    const t = k / h;
    const rr = t < 0.38 ? r * (0.8 + t * 0.52) : r * (1 - (t - 0.38) / 0.62);
    const cx = x + lean[0] * t * h, cy = y + lean[1] * t * h;
    const R = Math.ceil(rr);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (Math.abs(i) + Math.abs(j) > rr * 1.2 + 0.15) continue;
      const facet = i > j ? 0.72 : i === j ? 1.3 : 1.02;
      const col = mix(shade(c, facet), 0xffffff, t > 0.82 ? 0.55 : i === j ? 0.3 : t * 0.16);
      m.set(cx + i, cy + j, z + k, glow ? MAT.glow(col) : col);
    }
  }
}
/** Runde Säule mit Basis und Kapitell. */
export function column(m: Voxels, x: number, y: number, z: number, h: number, c: RGB = 0xe6ddc8, capital = true): void {
  m.box(x, y, z, 2, 2, h, (xx, yy) => shade(c, (xx + yy) % 2 ? 1.02 : 0.93));
  if (capital) m.box(x - 1, y - 1, z, 4, 4, 1, MAT.flat(shade(c, 0.92))).box(x - 1, y - 1, z + h - 1, 4, 4, 1, MAT.flat(shade(c, 1.06)));
}
/** Kleiner Nadelbaum mit gestaffelten Kränzen. */
export function pine(m: Voxels, x: number, y: number, z: number, h: number, r: number, c: RGB = 0x33694a, snowy = 0, seed = 0): void {
  const trunk = Math.max(2, Math.round(h * 0.16));
  m.box(x, y, z, 1, 1, h - 2, MAT.noisy(0x6d4a30, 0.2));
  if (r > 4) m.box(x - 1, y, z, 3, 1, trunk + 1, MAT.noisy(0x6d4a30, 0.2)).box(x, y - 1, z, 1, 3, trunk + 1, MAT.noisy(0x6d4a30, 0.2));
  const crown = h - trunk;
  const tiers = Math.max(3, Math.round(crown / 5.5));
  for (let k = 0; k < crown; k++) {
    const t = k / crown;
    const within = (t * tiers) % 1;
    const rr = r * (1 - t) ** 0.9 * (1.12 - within * 0.42) + 0.5;
    const R = Math.ceil(rr);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const q = Math.hypot(i, j);
      const a = hash3(Math.round(Math.atan2(j, i) * 3) + seed, Math.floor(t * tiers), 3);
      if (q > rr - (within < 0.35 ? a * 1.3 : 0)) continue;
      const edge = q > rr - 1.3;
      const lit = within > 0.7 ? 0.82 : within < 0.2 ? 0.86 : within < 0.5 ? 1.16 : 1;
      const green = mix(shade(c, lit * (0.9 + a * 0.2)), 0xb9c95a, edge && within > 0.3 ? 0.14 : 0.03 + t * 0.08);
      const white = snowy > 0 && within > 0.12 && within < 0.55 + snowy * 0.4 && edge && a + snowy * 0.75 > 0.62;
      m.set(x + i, y + j, z + trunk + k, white || (snowy > 0 && t > 0.9) ? mix(0xffffff, 0xcfe0f2, a * 0.6) : green);
    }
  }
}
/** Laubbaum: tief sitzende Krone aus mehreren, je für sich belichteten Ballen. */
export function leafTree(m: Voxels, x: number, y: number, z: number, h: number, r: number, c: RGB = COL.leaf, seed = 0, bark: RGB = 0x74502f, warm: RGB = 0xe8e070): void {
  const thick = r > 5 ? 2 : 1;
  m.box(x, y, z, thick, thick, h - 4, MAT.noisy(bark, 0.22));
  if (thick > 1) m.set(x - 1, y, z, bark).set(x, y + 2, z, shade(bark, 1.1)).set(x + 2, y + 1, z, shade(bark, 0.9)).set(x + 1, y - 1, z, bark);
  const cx = x + (thick - 1) / 2, cy = y + (thick - 1) / 2;
  const low = z + Math.max(2, h * 0.24), top = z + h;
  const puff = (px: number, py: number, pz: number, rr: number, s: number) => {
    const lift = 0.84 + ((pz - low) / (top - low)) * 0.26;
    blob(m, px, py, pz, rr, rr, rr * 0.9, foliage(shade(c, lift), pz - rr, pz + rr * 0.95, warm), 0.24, s);
  };
  blob(m, cx, cy, (low + top) / 2, r * 0.72, r * 0.72, (top - low) * 0.42, foliage(shade(c, 0.86), low, top, warm), 0.2, seed);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + hash3(seed, i, 1) * 0.9;
    const rr = r * (0.44 + hash3(seed, i, 2) * 0.12);
    puff(cx + Math.cos(a) * (r - rr), cy + Math.sin(a) * (r - rr), low + rr * 0.8 + hash3(seed, i, 3) * r * 0.42, rr, seed + i);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + hash3(seed, i, 6) * 1.4;
    const rr = r * (0.42 + hash3(seed, i, 7) * 0.12);
    puff(cx + Math.cos(a) * r * 0.36, cy + Math.sin(a) * r * 0.36, top - rr * (1.35 + hash3(seed, i, 8) * 0.9), rr, seed + i + 9);
  }
  puff(cx, cy, top - r * 0.46, r * 0.5, seed + 17);
}
export function palm(m: Voxels, x: number, y: number, z: number, h: number, r = 6, seed = 0): void {
  const lx = (hash3(seed, 1, 2) - 0.5) * 3, ly = (hash3(seed, 2, 2) - 0.5) * 3;
  for (let k = 0; k < h; k++) { const t = (k / h) ** 1.6; m.set(x + lx * t, y + ly * t, z + k, shade(0xa07a48, k % 3 === 0 ? 0.74 : 1.05)); }
  const tx = Math.round(x + lx), ty = Math.round(y + ly);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    for (let s = 0; s <= r; s++) {
      const t = s / r;
      const zz = z + h + Math.round(Math.sin(t * 2.2) * 2.4 - t * t * 4.4);
      const px = tx + Math.cos(a) * s, py = ty + Math.sin(a) * s;
      const g = mix(0x4f9a3e, 0xb6cf58, i % 2 ? 0.1 : 0.34);
      m.set(px, py, zz, g);
      if (s > 1 && s < r) m.set(px - Math.sin(a) * 0.9, py + Math.cos(a) * 0.9, zz - 1, shade(g, 0.8));
    }
  }
  m.set(tx + 1, ty, z + h - 1, 0x7a4a26).set(tx, ty + 1, z + h - 1, 0x7a4a26).set(tx - 1, ty, z + h - 1, 0x8a5630);
}
export function bush(m: Voxels, x: number, y: number, z: number, r: number, c: RGB = COL.leaf, dots?: RGB, seed = 0): void {
  const p = foliage(c, z - r * 0.4, z + r * 1.1);
  blob(m, x, y, z + r * 0.35, r, r, r * 0.8, dots === undefined ? p : (xx, yy, zz) => (hash3(xx + seed, yy, zz) > 0.86 ? dots : typeof p === 'function' ? p(xx, yy, zz) : p), 0.25, seed);
}
export function boulder(m: Voxels, x: number, y: number, z: number, rx: number, ry: number, h: number, c: RGB = 0x96959a, seed = 0): void {
  blob(m, x, y, z + h * 0.25, rx, ry, h * 0.75, rock(c, seed), 0.25, seed);
}
/** Lore auf Schienen mit Ladung. */
export function mineCart(m: Voxels, x: number, y: number, load: Paint, axis: Axis = 'y', z = 0): void {
  const w = axis === 'x' ? 6 : 4, d = axis === 'x' ? 4 : 6;
  m.box(x, y, z + 1, w, d, 3, (xx, yy, zz) => ((xx + yy) % 3 === 0 || zz === z + 3 ? 0x55585f : 0x7d5a3a));
  m.set(x, y, z, 0x2f2d33).set(x + w - 1, y, z, 0x2f2d33).set(x, y + d - 1, z, 0x2f2d33).set(x + w - 1, y + d - 1, z, 0x2f2d33);
  m.box(x + 1, y + 1, z + 4, w - 2, d - 2, 1, load);
  m.set(x + 1, y + 1, z + 5, load).set(x + w - 2, y + d - 2, z + 5, load);
}
export function rails(m: Voxels, x: number, y0: number, y1: number, z = 0): void {
  for (let y = y0; y <= y1; y++) { if (y % 2 === 0) m.box(x, y, z, 6, 1, 1, MAT.flat(0x6b4a30)); m.set(x + 1, y, z, 0x8b8f98).set(x + 4, y, z, 0x8b8f98); }
}
/** Holzkran mit Ausleger in −y/+y-Richtung und hängender Last. */
export function crane(m: Voxels, x: number, y: number, z: number, h: number, reach: number, axis: Axis = 'y', load: Paint | null = MAT.stone(COL.lightStone), c: RGB = 0xa9743f): void {
  const p = MAT.noisy(c, 0.16);
  const at = (o: number, k: number, q: Paint) => { if (axis === 'y') m.set(x, y + o, z + k, q); else m.set(x + o, y, z + k, q); };
  m.box(x - 1, y - 1, z, 3, 3, 2, MAT.stone(COL.darkStone)).box(x, y, z, 1, 1, h, p);
  const s = Math.sign(reach);
  for (let i = -3; i <= Math.abs(reach); i++) { const k = h - 2 + Math.round(i * 0.45); at(i * s, k, p); at(i * s, k + 1, shade(c, 1.12)); }
  for (let i = 1; i < Math.abs(reach); i++) at(i * s, Math.round(h - 8 + (i / Math.abs(reach)) * 7 + i * 0.45), shade(c, 0.85));
  m.box(x - 1, y - 1, z + 2, 3, 3, 1, MAT.flat(shade(c, 0.7)));
  const tip = h - 2 + Math.round(Math.abs(reach) * 0.45);
  const drop = Math.max(6, Math.round(h * 0.45));
  for (let k = tip - 1; k > tip - drop; k--) at(reach, k, 0x4a3a30);
  if (load) for (let k = 0; k < 3; k++) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) m.set((axis === 'x' ? x + reach : x) + i, (axis === 'y' ? y + reach : y) + j, z + tip - drop - k, load);
}
/** Standgerüst um einen Baukörper. */
export function scaffold(m: Voxels, b: Body, z: number, h: number, c: RGB = 0xc0905a, faces: readonly Face[] = ['+x', '+y']): void {
  for (const f of faces) {
    const [s, l] = wallSpan(b, f);
    const at = wallAt(b, f);
    for (let u = 0; u < l; u++) {
      const post = u % 6 === 0 || u === l - 1;
      for (let k = 0; k < h; k++) {
        if (post) put(m, f, at, s + u, z + k, 2, shade(c, 0.86));
        else if (k % 8 === 7) { put(m, f, at, s + u, z + k, 2, c); put(m, f, at, s + u, z + k, 1, shade(c, 1.1)); }
      }
    }
  }
}
export function ladder(m: Voxels, f: Face, at: number, u: number, z: number, h: number, c: RGB = 0xb07f4a): void {
  for (let k = 0; k < h; k++) { put(m, f, at, u, z + k, 1, c); put(m, f, at, u + 2, z + k, 1, c); if (k % 2 === 1) put(m, f, at, u + 1, z + k, 1, shade(c, 0.8)); }
}
/** Standbild einer Herrschergestalt mit erhobenem Schwert, Blick nach +y, etwa 18 Voxel hoch (Schwert 26). */
export function figure(m: Voxels, x: number, y: number, z: number, c: RGB, crown: RGB | null = null, accent: RGB = shade(c, 1.15), sword = true): void {
  const p = MAT.noisy(c, 0.08), dark = MAT.noisy(shade(c, 0.66), 0.1);
  m.box(x - 3, y - 2, z, 7, 1, 13, dark).box(x - 4, y - 2, z, 9, 1, 4, dark);
  m.box(x - 2, y - 1, z, 2, 3, 6, p).box(x + 1, y - 1, z, 2, 3, 6, p).box(x, y - 1, z + 3, 1, 2, 3, dark);
  m.box(x - 2, y - 1, z + 6, 5, 3, 7, p).box(x - 3, y - 1, z + 10, 7, 3, 3, MAT.noisy(shade(c, 1.1), 0.08)).box(x - 2, y - 1, z + 6, 5, 3, 1, MAT.flat(accent));
  m.box(x - 1, y - 1, z + 13, 3, 3, 4, MAT.flat(mix(c, 0xffffff, 0.38))).box(x - 1, y + 1, z + 13, 3, 1, 1, dark).set(x - 1, y + 1, z + 15, shade(c, 0.5)).set(x + 1, y + 1, z + 15, shade(c, 0.5));
  if (crown !== null) { m.box(x - 1, y - 1, z + 17, 3, 3, 1, crown); for (const i of [-1, 1]) for (const j of [-1, 1]) m.set(x + i, y + j, z + 18, crown); }
  m.box(x - 5, y, z + 6, 1, 3, 7, MAT.flat(shade(c, 0.78))).box(x - 6, y + 2, z + 4, 5, 1, 6, MAT.flat(accent)).box(x - 5, y + 2, z + 3, 3, 1, 1, MAT.flat(accent)).box(x - 4, y + 2, z + 4, 1, 1, 5, dark);
  if (sword) m.box(x + 4, y, z + 10, 1, 2, 5, p).box(x + 4, y + 1, z + 15, 1, 1, 11, MAT.flat(mix(accent, 0xffffff, 0.45))).box(x + 3, y + 1, z + 16, 3, 1, 1, MAT.flat(accent));
  else m.box(x + 4, y, z + 6, 1, 2, 7, p);
}
/** Windrad mit vier Flügeln vor der +y-Wand; `angle` in Radiant. */
export function windWheel(m: Voxels, cx: number, y: number, cz: number, r: number, angle: number, sail: RGB, spar: RGB = 0x8a5a32): void {
  for (let b = 0; b < 4; b++) {
    const a = angle + (b * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    for (let q = 1; q <= r; q += 0.5) {
      m.set(cx + c * q, y, cz + s * q, spar);
      if (q > r * 0.28) for (let w = 1; w <= Math.max(1, r * 0.26); w++) m.set(cx + c * q - s * w, y, cz + s * q + c * w, shade(sail, Math.round(q) % 3 === 0 ? 0.86 : 1));
    }
  }
  m.box(cx, y, cz, 1, 2, 1, MAT.flat(COL.iron)).box(cx - 1, y - 1, cz - 1, 3, 1, 3, MAT.flat(spar));
}
/** Segelschiff mit Bug nach +x (axis x) bzw. +y; liegt mit `z` im Wasser. */
export function ship(m: Voxels, cx: number, cy: number, z: number, len: number, beam: number, axis: Axis, o: { hull?: RGB; stripe?: RGB; sail?: RGB; emblem?: RGB; masts?: readonly { at: number; h: number; w: number }[]; frame?: number } = {}): void {
  const { hull = 0x8a5630, stripe = 0xe0b04a, sail = 0xf5ecd6, emblem, masts = [], frame = 0 } = o;
  const p = (l: number, s: number, k: number, c: RGB) => { if (axis === 'x') m.set(cx + l, cy + s, z + k, c); else m.set(cx + s, cy + l, z + k, c); };
  const half = len / 2, tall = Math.max(3, Math.round(beam * 0.75));
  for (let i = 0; i <= len; i++) {
    const l = i - half, t = l / half;
    const taper = t > 0 ? Math.sqrt(Math.max(0, 1 - t * t * 0.98)) : 1 - Math.max(0, -t - 0.72) * 0.9;
    const w = (beam / 2) * taper;
    const top = tall + (t > 0.55 ? Math.round((t - 0.55) * 6) : t < -0.5 ? Math.round((-t - 0.5) * 7) : 0);
    for (let s = -Math.ceil(w); s <= w; s++) for (let k = 0; k <= top; k++) {
      const side = Math.abs(s) >= w - 1 || t > 0.93 || t < -0.95;
      const narrow = k === 0 && Math.abs(s) > w - 0.9;
      if (narrow) continue;
      if (side) p(Math.round(l), s, k, k === top ? shade(hull, 1.3) : k === top - 1 ? stripe : shade(hull, k % 2 ? 1 : 0.86));
      else if (k <= Math.max(1, tall - 2) + (t < -0.55 ? 2 : 0)) p(Math.round(l), s, k, shade(0xc0905a, i % 2 ? 1 : 0.88));
    }
  }
  for (const { at, h, w } of masts) {
    for (let k = 1; k < h; k++) p(at, 0, k, 0x7a5232);
    p(at, 0, h, COL.gold);
    const z1 = h - 2, z0 = tall + 3;
    for (let k = z0; k <= z1; k++) {
      const f = (k - z0) / Math.max(1, z1 - z0), ww = Math.round(w * (1 - f * 0.22)), belly = Math.round(Math.sin(f * Math.PI) * (1.6 + (frame % 2) * 0.5));
      for (let s = -ww; s <= ww; s++) {
        const mark = emblem !== undefined && Math.abs(s) + Math.abs(k - (z0 + z1) / 2) < Math.min(ww, (z1 - z0) / 2) * 0.62;
        p(at + 1 + belly, s, k, k === z1 || k === z0 ? shade(sail, 0.78) : mark ? emblem : Math.abs(s) % 4 === 3 ? shade(sail, 0.92) : sail);
      }
    }
    for (let s = -w - 1; s <= w + 1; s++) p(at + 1, s, z1 + 1, 0x7a5232);
  }
}
/** Stolleneingang in einer +y-Felswand bei `front`; Mitte `cx`. */
export function adit(m: Voxels, cx: number, front: number, w: number, h: number, beam: Paint, lamp: RGB = COL.window): void {
  const x0 = cx - Math.floor(w / 2);
  m.carve(x0, front - 6, 1, w, 8, h - 1).box(x0, front - 6, 0, w, 7, 1, MAT.flat(0x3a2c2c)).box(x0, front - 7, 0, w, 1, h, MAT.flat(0x1c1420));
  m.box(x0, front - 6, 1, 1, 6, h - 1, MAT.flat(0x2a2026)).box(x0 + w - 1, front - 6, 1, 1, 6, h - 1, MAT.flat(0x2a2026));
  m.box(x0 - 1, front, 0, 2, 2, h, beam).box(x0 + w - 1, front, 0, 2, 2, h, beam).box(x0 - 2, front, h, w + 4, 2, 2, beam);
  m.box(x0 + 1, front + 1, h - 2, 1, 1, 2, MAT.glow(lamp)).box(x0 + w - 2, front - 4, 3, 1, 1, 2, MAT.glow(lamp));
}
