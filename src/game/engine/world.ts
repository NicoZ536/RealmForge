import { MAP } from '../data/balance';
import type { GameState, TerrainId } from '../types';

const SIZE = MAP.size;
const cache = new Map<number, TerrainId[]>();

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - xi), fy = s(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** y-Position (Kachel, Fließkomma) der Flussmitte je x. */
export function riverY(x: number, seed: number): number {
  return 27 + Math.sin(x * 0.26 + (seed % 7)) * 2.2 + (x - 20) * 0.12;
}

/**
 * Erzeugt das Tal: Gebirge im Norden (kleine x+y = oben im Bild), Fluss im Süden,
 * Wälder an den Rändern und eine sichere Lichtung um den Startpunkt.
 */
export function generateTerrain(seed: number): TerrainId[] {
  const cached = cache.get(seed);
  if (cached) return cached;
  const tiles = Array.from({ length: SIZE * SIZE }, (): TerrainId => 'grass');
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const n = smoothNoise(x / 4.5, y / 4.5, seed);
      const n2 = smoothNoise(x / 3, y / 3, seed + 91);
      const fromCenter = Math.hypot(x - MAP.center, y - MAP.center);
      const river = Math.abs(y - riverY(x, seed));
      let t: TerrainId = n2 > 0.66 ? 'meadow' : 'grass';
      if (n > 0.56 && fromCenter > 4.6) t = 'forest';
      if (fromCenter > 16 && n > 0.36) t = 'forest';
      if (river < 3.4 && river > 1.2 && n < 0.62) t = n2 > 0.45 ? 'fertile' : t === 'forest' ? 'forest' : 'grass';
      // Gebirgszug im Norden sowie ein Felssporn, der in das Startgebiet ragt.
      const ridge = (x + y) / 2;
      if (ridge < 7.5 + n * 5) t = 'rock';
      if (Math.hypot(x - 26, y - 13) < 1.6 + n * 1.4) t = 'rock';
      if (river < 1.25) t = 'water';
      else if (river < 1.9 && n2 > 0.6) t = 'sand';
      if (fromCenter < 3.6 && t !== 'water') t = t === 'meadow' ? 'meadow' : 'grass';
      tiles[i] = t;
    }
  }
  cache.set(seed, tiles);
  return tiles;
}

export function terrainAt(state: GameState, x: number, y: number): TerrainId | null {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return null;
  const i = y * SIZE + x;
  const t = generateTerrain(state.map.seed)[i] ?? null;
  return t === 'forest' && state.map.cleared.includes(i) ? 'grass' : t;
}

/** Liegt die Kachel im aktuell beanspruchten Gebiet? */
export function inTerritory(state: Pick<GameState, 'age'>, x: number, y: number): boolean {
  const r = MAP.territory[state.age] ?? 7;
  // Superellipse: weiche Ecken, aber mehr Platz als ein Kreis.
  const dx = Math.abs(x + 0.5 - MAP.center) / r;
  const dy = Math.abs(y + 0.5 - MAP.center) / r;
  return dx * dx * dx + dy * dy * dy <= 1;
}
