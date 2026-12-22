/**
 * Geländemaler: erzeugt das komplette Bodenbild als reine Pixeldaten (ohne DOM, dadurch auch in Node prüfbar).
 *
 *   const painter = new TerrainPainter(seed, natureRaster, natureVariants);
 *   painter.setEnvironment({ age, cleared, roads, yards });   // markiert betroffene Teilflächen
 *   painter.paintChunk(cx, cy)                                // RGBA CHUNK×CHUNK
 *   painter.paintWater(cellX, cellY, frame)                   // animierte Glanz-/Schaumschicht, null = kein Wasser
 *
 * Koordinaten: Weltpixel wie tileToWorld() in raster.ts (Kachel 0,0 → 0,0).
 */
import { MAP } from '../game/data/balance';
import { tileToWorld, type Raster } from './raster';
import { GRID_MIN, GRID_SIZE, MIST, SHADOW_ALPHA, T, borderDistance, buildGrid, clampGrid, gridIndex, hash2, rockDistance, smoothNoise, veil } from './scene/grid';
import { BIG, MID, SMALL, WHITE, tex } from './scene/noise';
import { MOUNTAIN_MAX, Mountains, type PixelBuffer } from './scene/mountains';
import { innerProps, outerProps, type Prop } from './scene/props';

export const CHUNK = 64;
/** Gesamtes Geländebild in Weltpixeln. */
export const WORLD = { x: -704, y: -256, width: 1408, height: 1152, cols: 22, rows: 18 } as const;
export const WATER_CELL = 32;
export const WATER_FRAMES = 6;

export type NatureRaster = (key: string, variant: number) => Raster | null;

export interface TerrainEnvironment {
  age: number;
  cleared: readonly number[];
  /** Kachelindizes (y*size+x) mit Straße. */
  roads: ReadonlySet<number>;
  /** Kachelindex → 1 Gebäude, 2 Baustelle, 3 Dekoration. */
  yards: ReadonlyMap<number, number>;
  /** Bebaute Kacheln außerhalb der Spielkarte oder des Gebiets (gridIndex), z. B. unter den Weltwundern am Rand. */
  landmarks?: readonly number[];
}

// ───────────────────────────── Rauschen & Rampen ─────────────────────────────

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

const RAMP: Record<number, readonly number[]> = {
  [T.grass]: [0x4a8040, 0x568e43, 0x639b47, 0x71a84b, 0x80b450, 0x92c058],
  [T.meadow]: [0x5a8f42, 0x699d46, 0x7aab4b, 0x8cb851, 0x9fc55b, 0xb3d069],
  [T.fertile]: [0x4b7a37, 0x59893a, 0x68983e, 0x78a545, 0x89b14d],
  [T.forest]: [0x33603a, 0x3c6c3c, 0x47783f, 0x538442, 0x608f45],
  [T.rock]: [0x6a6460, 0x7b746d, 0x8c857b, 0x9d958a],
  [T.sand]: [0xb99c62, 0xcab072, 0xdac286, 0xe7d49c],
};
const SOIL = [0x68472c, 0x775233, 0x865e3b, 0x956b44];
const DIRT = [0x80603c, 0x927047, 0xa38053, 0xb39061, 0xc2a071];
const GRAVEL = [0x857b6b, 0x989080, 0xaba292, 0xbdb5a4, 0xcfc8b8];
const WATER = [0x2a6ea3, 0x3381b4, 0x4094c2, 0x55a9cd, 0x74bfd5];

/** Stufe einer Farbrampe mit dezentem Bayer-Raster an den Übergängen. */
function ramp(colors: readonly number[], tone: number, x: number, y: number, dither = 0.7): number {
  const i = Math.floor(tone * colors.length + BAYER[(y & 3) * 4 + (x & 3)]! * dither);
  return colors[i < 0 ? 0 : i >= colors.length ? colors.length - 1 : i]!;
}

/** Halbe Wegbreite in Bodenpixeln und Randunruhe je Zeitalter. */
const ROAD_STYLE = [
  { half: 4.4, rough: 3.2 }, { half: 5, rough: 1.6 }, { half: 5.6, rough: 0.5 }, { half: 5.8, rough: 0.3 },
  { half: 6.3, rough: 0 }, { half: 6.6, rough: 0 }, { half: 6.8, rough: 0 },
] as const;

/** Kleine Bodenstempel: [dx, dy, Ton] – Ton 0 dunkel, 1 hell, 2 Blüte, 3 Kiesel hell, 4 Kiesel dunkel. */
const STAMPS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 0, 1], [1, 1, 0], [2, 0, 1], [1, 0, 1], [0, 1, 0]],
  [[0, 0, 1], [0, 1, 1], [1, 2, 0], [2, 1, 1], [3, 0, 1], [2, 2, 0]],
  [[0, 1, 1], [1, 0, 1], [1, 1, 0], [2, 1, 1], [3, 2, 0], [4, 1, 1], [4, 0, 1]],
  [[0, 0, 0], [1, 1, 0], [2, 1, 0], [3, 0, 0]],
  [[0, 0, 2], [0, 1, 0], [3, 1, 2], [3, 2, 0]],
  [[0, 0, 2], [1, 1, 0], [2, 0, 2], [1, 0, 2]],
  [[0, 0, 3], [1, 0, 3], [0, 1, 4], [1, 1, 4]],
  [[0, 0, 1], [1, 0, 1], [0, 1, 0]],
];
const BLOSSOM = [0xffffff, 0xf7d95c, 0xf08aa8, 0x9ea8f5, 0xffffff, 0xf4a259];

interface Rect { x0: number; y0: number; x1: number; y1: number }

export class TerrainPainter {
  readonly mountains: Mountains;
  readonly distance: Float32Array;
  props: Prop[] = [];
  readonly dirty = new Uint8Array(WORLD.cols * WORLD.rows).fill(1);
  private grid: Uint8Array;
  private readonly macro: Float32Array;
  private readonly road = new Uint8Array(GRID_SIZE * GRID_SIZE);
  private readonly yard = new Uint8Array(GRID_SIZE * GRID_SIZE);
  /** Kacheln, in deren Umkreis Wege oder Höfe liegen (spart Arbeit je Pixel). */
  private readonly built = new Uint8Array(GRID_SIZE * GRID_SIZE);
  private readonly base: Uint8Array;
  private outer: Prop[] = [];
  private env: TerrainEnvironment | null = null;

  constructor(readonly seed: number, private readonly nature: NatureRaster, private readonly variants: (key: string) => number) {
    this.base = buildGrid(seed);
    this.grid = this.base.slice();
    this.distance = rockDistance(this.grid);
    this.mountains = new Mountains(this.distance, seed);
    this.macro = new Float32Array(GRID_SIZE * GRID_SIZE);
    for (let y = 0; y < GRID_SIZE; y++) for (let x = 0; x < GRID_SIZE; x++) this.macro[y * GRID_SIZE + x] = smoothNoise(x / 3.7, y / 3.7, seed + 201);
  }

  terrain(tx: number, ty: number): number {
    return this.grid[gridIndex(clampGrid(tx), clampGrid(ty))]!;
  }

  /** Übernimmt den Bebauungszustand und markiert nur die betroffenen Teilflächen als veraltet. */
  setEnvironment(env: TerrainEnvironment): void {
    const before = this.env;
    if (!before || env.cleared.length !== before.cleared.length || env.cleared.some((v, i) => v !== before.cleared[i])) {
      const next = this.base.slice();
      for (const i of env.cleared) {
        const g = gridIndex(i % MAP.size, Math.floor(i / MAP.size));
        if (next[g] === T.forest) next[g] = T.grass;
      }
      for (let ty = 0; ty < MAP.size; ty++) for (let tx = 0; tx < MAP.size; tx++) if (next[gridIndex(tx, ty)] !== this.grid[gridIndex(tx, ty)]) this.touchTile(tx, ty);
      this.grid = next;
    }
    if (!before || before.age !== env.age) this.dirty.fill(1);
    this.built.fill(0);
    const landmarks = env.landmarks ?? [], old = before?.landmarks ?? [];
    const moved = landmarks.length !== old.length || landmarks.some((g, i) => g !== old[i]);
    if (moved) {
      for (const g of old) this.yard[g] = 0;
      for (const g of [...old, ...landmarks]) this.touchTile((g % GRID_SIZE) + GRID_MIN, Math.floor(g / GRID_SIZE) + GRID_MIN);
    }
    for (let ty = 0; ty < MAP.size; ty++) for (let tx = 0; tx < MAP.size; tx++) {
      const i = ty * MAP.size + tx, g = gridIndex(tx, ty);
      const road = env.roads.has(i) ? 1 : 0, yard = env.yards.get(i) ?? 0;
      if (road !== this.road[g] || yard !== this.yard[g]) this.touchTile(tx, ty);
      this.road[g] = road;
      this.yard[g] = yard;
      if (road || yard) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.built[gridIndex(tx + dx, ty + dy)] = 1;
    }
    for (const g of landmarks) {
      this.yard[g] = 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.built[g + dy * GRID_SIZE + dx] = 1;
    }
    this.env = { ...env, cleared: [...env.cleared] };
    const occupied = new Set<number>([...env.roads, ...env.yards.keys()]);
    const world = {
      seed: this.seed, age: env.age, grid: this.grid, mountains: this.mountains, distance: this.distance, occupied, reserved: new Set(landmarks), variants: this.variants,
    };
    if (!before || before.age !== env.age || moved) this.outer = outerProps(world);
    this.props = [...innerProps(world), ...this.outer];
  }

  private touchTile(tx: number, ty: number): void {
    const w = tileToWorld(tx, ty);
    // Umfeld: Nachbarkacheln, Schattenwurf und hohe Bäume.
    this.touchRect({ x0: w.x - 56, x1: w.x + 72, y0: w.y - 24, y1: w.y + 48 });
  }

  private touchRect(r: Rect): void {
    const c0 = Math.max(0, Math.floor((r.x0 - WORLD.x) / CHUNK)), c1 = Math.min(WORLD.cols - 1, Math.floor((r.x1 - WORLD.x) / CHUNK));
    const r0 = Math.max(0, Math.floor((r.y0 - WORLD.y) / CHUNK)), r1 = Math.min(WORLD.rows - 1, Math.floor((r.y1 - WORLD.y) / CHUNK));
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) this.dirty[y * WORLD.cols + x] = 1;
  }

  // ───────────────────────────── Felder ─────────────────────────────

  /** Wasseranteil 0..1 am Weltpixel; ≥ 0,5 = Wasser. */
  private waterAt(wx: number, wy: number): number {
    const u = (wx + 0.5) / 16, v = (wy + 0.5) / 8;
    const gx = (u + v) / 2 - 0.5 + (tex(MID, wx, wy) - 0.5) * 0.5, gy = (v - u) / 2 - 0.5 + (tex(MID, wx + 99, wy + 41) - 0.5) * 0.5;
    const ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy;
    const g = gridIndex(ix < GRID_MIN ? GRID_MIN : ix, iy < GRID_MIN ? GRID_MIN : iy);
    const a = this.grid[g] === T.water ? 1 : 0, b = this.grid[g + 1] === T.water ? 1 : 0;
    const c = this.grid[g + GRID_SIZE] === T.water ? 1 : 0, d = this.grid[g + GRID_SIZE + 1] === T.water ? 1 : 0;
    if (a + b + c + d === 0) return 0;
    if (a + b + c + d === 4) return 1;
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  private roadInside(U: number, V: number, half: number): boolean {
    const tx = Math.floor(U / 16), ty = Math.floor(V / 16);
    if (!this.road[gridIndex(clampGrid(tx), clampGrid(ty))]) return false;
    const lu = U - tx * 16 - 8, lv = V - ty * 16 - 8;
    const a = Math.abs(lu) <= half, b = Math.abs(lv) <= half;
    const sx = lu < 0 ? -1 : 1, sy = lv < 0 ? -1 : 1;
    if (a && b) return this.roadLink(tx, ty, sx, 0) || this.roadLink(tx, ty, 0, sy) || Math.abs(lu) + Math.abs(lv) < half * 1.55;
    if (b) return this.roadLink(tx, ty, sx, 0);
    if (a) return this.roadLink(tx, ty, 0, sy);
    return this.isRoad(tx + sx, ty) && this.isRoad(tx, ty + sy) && this.isRoad(tx + sx, ty + sy);
  }

  private isRoad(tx: number, ty: number): boolean {
    return this.road[gridIndex(clampGrid(tx), clampGrid(ty))] === 1;
  }

  private yardWeight(tx: number, ty: number): number {
    const kind = this.yard[gridIndex(clampGrid(tx), clampGrid(ty))]!;
    return kind === 1 ? 1 : kind === 2 ? 1.15 : 0;
  }

  /** Wege verbinden sich mit Nachbarwegen und mit angrenzenden Gebäuden. */
  private roadLink(tx: number, ty: number, dx: number, dy: number): boolean {
    const i = gridIndex(clampGrid(tx + dx), clampGrid(ty + dy));
    return this.road[i] === 1 || this.yard[i] === 1 || this.yard[i] === 2;
  }

  /** Bodenbelag in der Ebene der Kacheln (Fugen folgen der Isometrie). */
  private paving(U: number, V: number, wx: number, wy: number, age: number, wear: number): number {
    const u = Math.floor(U), v = Math.floor(V);
    if (age <= 0) return ramp(DIRT, 0.34 + (tex(BIG, wx, wy) - 0.5) * 0.5 + (tex(SMALL, wx, wy) - 0.5) * 0.34 + wear * 0.3, wx, wy);
    if (age === 1) {
      const n = tex(WHITE, wx, wy);
      return n > 0.94 ? 0xe0dacb : n < 0.07 ? 0x746a5c : ramp(GRAVEL, 0.42 + (tex(SMALL, wx, wy) - 0.5) * 0.6 + wear * 0.2, wx, wy, 1);
    }
    if (age <= 3) {
      const row = Math.floor(v / 4), shift = (row & 1) * 2 + (hash2(row, 3, 5) > 0.5 ? 1 : 0);
      const col = Math.floor((u + shift) / 5);
      if (v - row * 4 === 3 || u + shift - col * 5 === 4) return age === 2 ? 0x665d54 : 0x6c6660;
      return ramp(age === 2 ? [0x857c71, 0x948b7f, 0xa39a8d, 0xb2a99b] : [0x8b8781, 0x9b9790, 0xaba79f, 0xbbb7ae], hash2(col, row, 71) * 0.8 + wear * 0.25, wx, wy, 0.2);
    }
    const row = Math.floor(v / 8), col = Math.floor((u + (row & 1) * 4) / 8);
    const lu = u + (row & 1) * 4 - col * 8, lv = v - row * 8;
    if (lu === 7 || lv === 7) return age === 6 ? 0xa8977a : 0x8d877d;
    const tones = age === 6 ? [0xd2c4a4, 0xddd0b2, 0xe8dcc0, 0xf0e6cd] : age === 5 ? [0xb5afa3, 0xc2bcb0, 0xcec8bc, 0xd9d4c9] : [0xa8a297, 0xb4aea3, 0xc0bab0, 0xccc6bc];
    return ramp(tones, hash2(col, row, 72) * 0.7 + (lu === 0 || lv === 0 ? 0.3 : 0.08), wx, wy, 0.15);
  }

  // ───────────────────────────── Teilfläche ─────────────────────────────

  paintChunk(cx: number, cy: number): Uint8ClampedArray<ArrayBuffer> {
    const data = new Uint8ClampedArray(CHUNK * CHUNK * 4);
    const buffer: PixelBuffer = { data, width: CHUNK, height: CHUNK };
    const x0 = WORLD.x + cx * CHUNK, y0 = WORLD.y + cy * CHUNK;
    const kind = new Uint8Array(CHUNK * CHUNK);
    const age = this.env?.age ?? 0;
    this.paintGround(data, kind, x0, y0, age);
    this.paintStamps(data, kind, x0, y0);
    this.paintProps(buffer, x0, y0);
    this.paintVeil(data, x0, y0, age);
    return data;
  }

  private paintGround(data: Uint8ClampedArray, kind: Uint8Array, x0: number, y0: number, age: number): void {
    const style = ROAD_STYLE[age] ?? ROAD_STYLE[0];
    const weight = new Float32Array(7);
    for (let py = 0; py < CHUNK; py++) {
      const wy = y0 + py;
      for (let px = 0; px < CHUNK; px++) {
        const wx = x0 + px;
        const u = (wx + 0.5) / 16, v = (wy + 0.5) / 8;
        const fx = (u + v) / 2, fy = (v - u) / 2;
        const mid = tex(MID, wx, wy), small = tex(SMALL, wx, wy);
        const gx = fx - 0.5 + (mid - 0.5) * 0.5, gy = fy - 0.5 + (tex(MID, wx + 99, wy + 41) - 0.5) * 0.5;
        const ix = clampGrid(Math.floor(gx)), iy = clampGrid(Math.floor(gy));
        const tx = gx - ix, ty = gy - iy;
        const g = gridIndex(ix, iy);
        const a = this.grid[g]!, b = this.grid[g + 1]!, c = this.grid[g + GRID_SIZE]!, d = this.grid[g + GRID_SIZE + 1]!;
        let type = a, best = 1, water = a === T.water ? 1 : 0;
        if (a !== b || a !== c || a !== d) {
          weight.fill(0);
          weight[a]! += (1 - tx) * (1 - ty);
          weight[b]! += tx * (1 - ty);
          weight[c]! += (1 - tx) * ty;
          weight[d]! += tx * ty;
          water = weight[T.water]!;
          best = -1;
          for (let k = 0; k < 7; k++) {
            if (k === T.water) continue;
            // Raue, aber zusammenhängende Übergänge zwischen den Bodenarten.
            const s = weight[k]! + (weight[k]! > 0 ? (tex(SMALL, wx + k * 37, wy + k * 53) - 0.5) * 0.22 : 0);
            if (s > best) { best = s; type = k; }
          }
        }
        const macro = (this.macro[g]! * (1 - tx) + this.macro[g + 1]! * tx) * (1 - ty) + (this.macro[g + GRID_SIZE]! * (1 - tx) + this.macro[g + GRID_SIZE + 1]! * tx) * ty;
        const tone = 0.5 + (macro - 0.5) * 0.8 + (tex(BIG, wx, wy) - 0.5) * 0.42 + (small - 0.5) * 0.2;
        const o = py * CHUNK + px;
        let color: number;

        if (water >= 0.5) {
          kind[o] = 9;
          color = this.waterColor(wx, wy, water, mid);
        } else if (water > 0.2 && type !== T.rock) {
          // Ufer: nasser Sand, heller Strand, dann ausgefranstes Gras.
          const n = water + (small - 0.5) * 0.16;
          if (n > 0.43) { color = 0xa88a56; kind[o] = 8; }
          else if (n > 0.3 || type === T.sand) { color = ramp(RAMP[T.sand]!, 0.55 + (small - 0.5) * 0.7, wx, wy); kind[o] = 8; }
          else { color = n > 0.26 ? 0x4f7d3a : ramp(RAMP[type]!, tone, wx, wy); kind[o] = type; }
        } else {
          kind[o] = type;
          color = ramp(RAMP[type]!, tone, wx, wy);
          if (type === T.fertile) {
            // Dunkle, lockere Erde in sanften Furchen.
            const furrow = Math.sin((fx - fy) * 0.2 + fy * 16 * 0.78) * 0.12;
            const s = tex(MID, wx + 17, wy + 77) * 0.6 + tex(BIG, wx + 60, wy) * 0.5 + furrow;
            if (s > 0.62) { color = ramp(SOIL, 0.3 + (s - 0.62) * 1.4 + (small - 0.5) * 0.5, wx, wy); kind[o] = 8; }
            else if (s > 0.58) color = 0x55803a;
          } else if (type === T.forest) {
            const litter = tex(WHITE, wx, wy);
            if (litter > 0.965) color = 0x8a7a42;
            else if (litter > 0.945) color = 0x6d6338;
          }
        }

        if (this.built[gridIndex(clampGrid(Math.floor(fx)), clampGrid(Math.floor(fy)))]) {
          const next = this.builtColor(wx, wy, fx, fy, age, style.half, style.rough, small);
          if (next >= 0) { color = next; kind[o] = 8; }
        }
        const i = o * 4;
        data[i] = color >> 16;
        data[i + 1] = (color >> 8) & 255;
        data[i + 2] = color & 255;
        data[i + 3] = 255;
      }
    }
  }

  private waterColor(wx: number, wy: number, water: number, mid: number): number {
    // Uferkante im Norden: man blickt auf die abfallende Böschung.
    if (water < 0.98) {
      const up = this.waterAt(wx, wy - 4);
      if (up < 0.5) {
        const near = this.waterAt(wx, wy - 1) < 0.5;
        return near ? 0x5d4a30 : this.waterAt(wx, wy - 3) < 0.5 ? 0x8a6b43 : 0x3f6f86;
      }
    }
    const depth = (water - 0.5) * 2;
    const flow = Math.sin((wx * 0.5 + wy * 1.1) * 0.11 + mid * 5) * 0.09;
    return ramp(WATER, 0.98 - depth * 0.72 + flow + (tex(SMALL, wx * 1, wy * 2) - 0.5) * 0.1, wx, wy, 0.8);
  }

  /** Farbe von Weg oder Hof am Pixel; −1 = unbebaut. */
  private builtColor(wx: number, wy: number, fx: number, fy: number, age: number, half: number, rough: number, small: number): number {
    const jx = (small - 0.5) * rough, jy = (tex(SMALL, wx + 31, wy + 17) - 0.5) * rough;
    const U = fx * 16 + jx, V = fy * 16 + jy;
    if (this.roadInside(U, V, half)) {
      const edge = !this.roadInside(U + 1.3, V, half) || !this.roadInside(U - 1.3, V, half) || !this.roadInside(U, V + 1.3, half) || !this.roadInside(U, V - 1.3, half);
      if (edge && !(age <= 1 && small > 0.62)) return age === 0 ? 0x77693a : age === 1 ? 0x7c7059 : age <= 3 ? 0x5c554d : age === 6 ? 0xc3a45c : 0x77726a;
      const lu = Math.abs(((U % 16) + 16) % 16 - 8), lv = Math.abs(((V % 16) + 16) % 16 - 8);
      return this.paving(fx * 16, fy * 16, wx, wy, age, 0.6 - Math.min(lu, lv) * 0.12);
    }
    // Hoffläche: weiche Trittspur um Gebäude, in Städten mit Platten durchsetzt.
    const gx = fx - 0.5, gy = fy - 0.5;
    const ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy;
    const w = (this.yardWeight(ix, iy) * (1 - tx) + this.yardWeight(ix + 1, iy) * tx) * (1 - ty)
      + (this.yardWeight(ix, iy + 1) * (1 - tx) + this.yardWeight(ix + 1, iy + 1) * tx) * ty;
    if (w <= 0.12) return -1;
    const n = w + (small - 0.5) * 0.34 + (tex(BIG, wx + 90, wy + 30) - 0.5) * 0.3;
    if (n < 0.24) return -1;
    if (n < 0.29) return 0x6b8a40;
    if (age >= 2 && n > 0.36) {
      const slabs = hash2(Math.floor(fx * 2), Math.floor(fy * 2), this.seed + 77);
      if (slabs < (age - 1.6) * 0.27) return this.paving(fx * 16, fy * 16, wx, wy, Math.min(age, 5), 0);
    }
    return ramp(DIRT, 0.42 + (small - 0.5) * 0.5 + (tex(BIG, wx, wy) - 0.5) * 0.4, wx, wy);
  }

  private paintStamps(data: Uint8ClampedArray, kind: Uint8Array, x0: number, y0: number): void {
    const cw = 11, ch = 7;
    for (let cy = Math.floor(y0 / ch) - 1; cy * ch < y0 + CHUNK; cy++) {
      for (let cx = Math.floor(x0 / cw) - 1; cx * cw < x0 + CHUNK; cx++) {
        const r = hash2(cx, cy, 501);
        const sx = cx * cw + Math.floor(hash2(cx, cy, 502) * 8) - x0, sy = cy * ch + Math.floor(hash2(cx, cy, 503) * 5) - y0;
        const wx = sx + x0, wy = sy + y0;
        const fx = ((wx / 16) + wy / 8) / 2, fy = (wy / 8 - wx / 16) / 2;
        const t = this.terrain(Math.floor(fx), Math.floor(fy));
        let id: number;
        if (t === T.meadow) id = r < 0.28 ? 4 : r < 0.42 ? 5 : r < 0.72 ? 1 : r < 0.86 ? 2 : -1;
        else if (t === T.grass) id = r < 0.03 ? 5 : r < 0.07 ? 4 : r < 0.26 ? 0 : r < 0.42 ? 1 : r < 0.52 ? 2 : r < 0.6 ? 3 : r < 0.63 ? 6 : r < 0.75 ? 7 : -1;
        else if (t === T.forest) id = r < 0.3 ? 0 : r < 0.45 ? 2 : r < 0.6 ? 3 : -1;
        else if (t === T.fertile) id = r < 0.3 ? 1 : r < 0.5 ? 0 : r < 0.55 ? 4 : -1;
        else if (t === T.sand) id = r < 0.18 ? 6 : -1;
        else id = r < 0.3 ? 6 : -1;
        if (id < 0) continue;
        const blossom = BLOSSOM[Math.floor(hash2(cx >> 2, cy >> 2, 504) * BLOSSOM.length)]!;
        for (const [dx, dy, shadeId] of STAMPS[id]!) {
          const X = sx + dx, Y = sy + dy;
          if (X < 0 || Y < 0 || X >= CHUNK || Y >= CHUNK) continue;
          const o = Y * CHUNK + X, k = kind[o]!;
          if (k === 9 || (k === 8 && shadeId !== 3 && shadeId !== 4)) continue;
          const i = o * 4;
          if (shadeId === 2) { data[i] = blossom >> 16; data[i + 1] = (blossom >> 8) & 255; data[i + 2] = blossom & 255; continue; }
          const f = shadeId === 1 ? 1.17 : shadeId === 3 ? 1.35 : shadeId === 4 ? 0.7 : 0.82;
          const cool = shadeId === 3 ? 30 : 0;
          data[i] = data[i]! * f + (shadeId === 1 ? 6 : 0) + cool;
          data[i + 1] = data[i + 1]! * f;
          data[i + 2] = data[i + 2]! * (shadeId === 1 ? 1.02 : f) + cool * 1.6;
        }
      }
    }
  }

  /** Schatten aller Naturobjekte sowie die weit entfernten Objekte selbst. */
  private paintProps(out: PixelBuffer, x0: number, y0: number): void {
    const visible: Prop[] = [];
    for (const p of this.props) {
      const wx = (p.x - p.y) * 16, wy = (p.x + p.y) * 8;
      const tall = p.key === 'mountain' ? MOUNTAIN_MAX + 8 : 60;
      if (wx < x0 - 60 || wx > x0 + CHUNK + 20 || wy < y0 - 12 || wy > y0 + CHUNK + tall) continue;
      visible.push(p);
      if (p.key === 'mountain' || p.key === 'marker' || p.z > 0) continue;
      const r = this.nature(p.key, p.variant);
      if (!r) continue;
      blit(out, r, Math.round(wx) - x0 - r.originX, Math.round(wy) - 8 - y0 - r.originY, true);
    }
    visible.sort((a, b) => a.x + a.y - b.x - b.y || (a.key === 'mountain' ? -1 : 1));
    for (const p of visible) {
      if (!p.baked) continue;
      if (p.key === 'mountain') {
        const w = tileToWorld(Math.floor(p.x), Math.floor(p.y));
        this.mountains.paint(Math.floor(p.x), Math.floor(p.y), out, w.x - x0, w.y - y0);
        continue;
      }
      const r = this.nature(p.key, p.variant);
      if (!r) continue;
      blit(out, r, Math.round((p.x - p.y) * 16) - x0 - r.originX, Math.round((p.x + p.y) * 8) - 8 - p.z - y0 - r.originY, false);
    }
  }

  private paintVeil(data: Uint8ClampedArray, x0: number, y0: number, age: number): void {
    for (let py = 0; py < CHUNK; py++) for (let px = 0; px < CHUNK; px++) {
      const wx = x0 + px, wy = y0 + py;
      const u = (wx + 0.5) / 16, v = (wy + 0.5) / 8;
      const distance = borderDistance(age, (u + v) / 2, (v - u) / 2);
      if (distance < -0.3) continue;
      const i = (py * CHUNK + px) * 4;
      // Feiner heller Trittsaum genau auf der Grenze.
      if (distance > -0.16 && distance < 0.02 && tex(MID, wx, wy) > 0.42 && tex(WHITE, wx, wy) > 0.3) {
        data[i] = data[i]! * 0.55 + 226 * 0.45;
        data[i + 1] = data[i + 1]! * 0.55 + 212 * 0.45;
        data[i + 2] = data[i + 2]! * 0.55 + 160 * 0.45;
        continue;
      }
      const wisp = (tex(BIG, wx >> 1, wy) - 0.5) * 0.12;
      const a = veil(distance + (tex(MID, wx + 7, wy + 3) - 0.5) * 0.8);
      if (a > 0) veilPixel(data, i, Math.min(0.86, a + wisp * Math.min(1, a * 3) + BAYER[(wy & 3) * 4 + (wx & 3)]! * 0.02));
    }
  }

  // ───────────────────────────── Wasseranimation ─────────────────────────────

  hasWater(cellX: number, cellY: number): boolean {
    for (let y = 0; y <= WATER_CELL; y += 8) for (let x = 0; x <= WATER_CELL; x += 8) {
      if (this.waterAt(cellX * WATER_CELL + x, cellY * WATER_CELL + y) >= 0.5) return true;
    }
    return false;
  }

  /** Transparente Schicht mit wandernden Glanzlichtern und atmendem Uferschaum. */
  paintWater(cellX: number, cellY: number, frame: number): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(WATER_CELL * WATER_CELL * 4);
    const age = this.env?.age ?? 0;
    const t = frame / WATER_FRAMES;
    for (let py = 0; py < WATER_CELL; py++) for (let px = 0; px < WATER_CELL; px++) {
      const wx = cellX * WATER_CELL + px, wy = cellY * WATER_CELL + py;
      const w = this.waterAt(wx, wy);
      if (w < 0.5 || (w < 0.98 && this.waterAt(wx, wy - 4) < 0.5)) continue;
      let alpha = 0;
      const n = tex(BIG, wx, wy) * 3 + tex(MID, wx, wy);
      const breathe = Math.sin((t + n) * Math.PI * 2);
      if (w < 0.56 + breathe * 0.035) alpha = 0.85;
      else if (w > 0.63 && w < 0.67 + breathe * 0.03 && tex(SMALL, wx, wy) > 0.45) alpha = 0.34;
      else {
        // Strichförmige Glanzlichter; jede Zeile hat eigene Phase und driftet flussabwärts.
        const row = wy >> 1;
        const cell = Math.floor((wx - row * 5) / 13);
        const h = hash2(cell, row, 611);
        if (h > 0.72 && (wy & 1) === 0) {
          const phase = (h * 91 + t) % 1;
          const x = wx - row * 5 - cell * 13 - Math.floor(phase * 5);
          const len = 2 + Math.floor(Math.sin(phase * Math.PI) * 5);
          if (x >= 0 && x < len) alpha = Math.sin(phase * Math.PI) * 0.62;
        }
      }
      if (alpha <= 0.04) continue;
      const u = (wx + 0.5) / 16, v = (wy + 0.5) / 8;
      const fade = 1 - Math.min(1, veil(borderDistance(age, (u + v) / 2, (v - u) / 2)) * 1.25);
      const o = (py * WATER_CELL + px) * 4;
      out[o] = 232;
      out[o + 1] = 248;
      out[o + 2] = 252;
      out[o + 3] = alpha * fade * 255;
    }
    return out;
  }
}

function veilPixel(data: Uint8ClampedArray, i: number, a: number): void {
  const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
  const luma = r * 0.3 + g * 0.55 + b * 0.15;
  const gray = Math.min(0.72, a * 0.95), fog = a * 0.74;
  data[i] = (r + (luma * 0.86 - r) * gray) * (1 - fog) + MIST.r * fog;
  data[i + 1] = (g + (luma * 1.02 - g) * gray) * (1 - fog) + MIST.g * fog;
  data[i + 2] = (b + (luma * 1.16 - b) * gray) * (1 - fog) + MIST.b * fog;
}

/** Wendet den Nebelschleier auf ein komplettes Bild an (für Objekte jenseits der Grenze). */
export function veilRaster(rgba: Uint8ClampedArray, amount: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < out.length; i += 4) if (out[i + 3]! > 0) veilPixel(out, i, amount);
  return out;
}

function blit(out: PixelBuffer, r: Raster, dx: number, dy: number, shadowOnly: boolean): void {
  const src = r.rgba, dst = out.data;
  const x0 = Math.max(0, -dx), x1 = Math.min(r.width, out.width - dx);
  for (let y = Math.max(0, -dy); y < Math.min(r.height, out.height - dy); y++) {
    for (let x = x0; x < x1; x++) {
      const s = (y * r.width + x) * 4, a = src[s + 3]!;
      if (a === 0 || (a === SHADOW_ALPHA) !== shadowOnly) continue;
      const d = ((y + dy) * out.width + x + dx) * 4;
      if (shadowOnly) {
        dst[d] = dst[d]! * 0.7 + 7;
        dst[d + 1] = dst[d + 1]! * 0.7 + 6;
        dst[d + 2] = dst[d + 2]! * 0.74 + 15;
      } else {
        dst[d] = src[s]!;
        dst[d + 1] = src[s + 1]!;
        dst[d + 2] = src[s + 2]!;
      }
    }
  }
}

