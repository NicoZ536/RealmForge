/**
 * Erweitertes Kachelraster der Szene: Die Spielkarte (40×40) wird nach allen Seiten mit derselben
 * Landschaftsformel fortgesetzt, damit der Bildausschnitt nie an einer Kartenkante endet.
 */
import { MAP } from '../../game/data/balance';
import { generateTerrain, riverY } from '../../game/engine/world';
import type { TerrainId } from '../../game/types';

export const GRID_MIN = -42;
export const GRID_SIZE = 126;
const GRID_MAX = GRID_MIN + GRID_SIZE - 1;

export const T = { grass: 0, meadow: 1, fertile: 2, forest: 3, rock: 4, water: 5, sand: 6 } as const;
const CODE: Record<TerrainId, number> = T;

export const gridIndex = (x: number, y: number): number => (y - GRID_MIN) * GRID_SIZE + (x - GRID_MIN);
export const clampGrid = (v: number): number => (v < GRID_MIN ? GRID_MIN : v > GRID_MAX ? GRID_MAX : v);
export const onMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MAP.size && y < MAP.size;

export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** Fortsetzung der Karte; gleiche Regeln wie engine/world.ts, nur ohne Startlichtung. */
function outerTerrain(x: number, y: number, seed: number): number {
  const n = smoothNoise(x / 4.5, y / 4.5, seed);
  const n2 = smoothNoise(x / 3, y / 3, seed + 91);
  const river = Math.abs(y - riverY(x, seed));
  if (river < 1.25) return T.water;
  if (river < 1.9 && n2 > 0.6) return T.sand;
  if ((x + y) / 2 < 7.5 + n * 5) return T.rock;
  if (river < 3.4 && n2 > 0.45) return T.fertile;
  if (n > 0.36) return T.forest;
  return n2 > 0.66 ? T.meadow : T.grass;
}

export function buildGrid(seed: number): Uint8Array {
  const inner = generateTerrain(seed);
  const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (let y = GRID_MIN; y <= GRID_MAX; y++) {
    for (let x = GRID_MIN; x <= GRID_MAX; x++) {
      grid[gridIndex(x, y)] = onMap(x, y) ? CODE[inner[y * MAP.size + x] ?? 'grass'] : outerTerrain(x, y, seed);
    }
  }
  return grid;
}

/** Abstand (Kacheln) jeder Felskachel zum nächsten Nicht-Fels, gedeckelt auf 7. */
export function rockDistance(grid: Uint8Array): Float32Array {
  const d = new Float32Array(grid.length);
  const cap = 7;
  for (let i = 0; i < d.length; i++) d[i] = grid[i] === T.rock ? cap : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE ? cap : d[y * GRID_SIZE + x]!);
  const S = GRID_SIZE;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (d[i]! > 0) d[i] = Math.min(d[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
  }
  for (let y = S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) {
    const i = y * S + x;
    if (d[i]! > 0) d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
  }
  return d;
}

/** Abstand eines Punktes (Kacheln) zur Gebietsgrenze; > 0 = außerhalb. Passt zu inTerritory(). */
export function borderDistance(age: number, fx: number, fy: number): number {
  const r = MAP.territory[age] ?? 7;
  const dx = Math.abs(fx - MAP.center), dy = Math.abs(fy - MAP.center);
  return Math.cbrt(dx * dx * dx + dy * dy * dy) - r;
}

/** Stärke des Nebelschleiers 0..~0.8 in Abhängigkeit vom Grenzabstand. */
export function veil(distance: number): number {
  if (distance <= -0.15) return 0;
  const t = Math.min(1, (distance + 0.15) / 1.3);
  return t * t * (3 - 2 * t) * 0.3 + Math.min(0.4, Math.max(0, distance - 1) * 0.026);
}
export const MIST = { r: 0x9f, g: 0xbf, b: 0xc8 } as const;

/** Deckkraft, mit der raster.ts weiche Bodenschatten ablegt. */
export const SHADOW_ALPHA = 84;
