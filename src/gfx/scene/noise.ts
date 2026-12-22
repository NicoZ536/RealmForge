/** Vorberechnete, kachelbare Rauschtexturen – ein Nachschlagen je Pixel statt teurer Neuberechnung. */
import { hash2 } from './grid';

const N = 256;

function noiseTexture(size: number, seed: number): Float32Array {
  const out = new Float32Array(N * N);
  const cells = N / size;
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i++) lattice[i] = hash2(i % cells, Math.floor(i / cells), seed);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = x / size, gy = y / size;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const jx = (ix + 1) % cells, jy = (iy + 1) % cells;
    let fx = gx - ix, fy = gy - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const top = lattice[iy * cells + ix]! * (1 - fx) + lattice[iy * cells + jx]! * fx;
    const bottom = lattice[jy * cells + ix]! * (1 - fx) + lattice[jy * cells + jx]! * fx;
    out[y * N + x] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

/** Strukturgrößen 32, 16, 4 und 1 Pixel. */
export const BIG = noiseTexture(32, 1);
export const MID = noiseTexture(16, 2);
export const SMALL = noiseTexture(4, 3);
export const WHITE = noiseTexture(1, 4);

export function tex(t: Float32Array, x: number, y: number): number {
  return t[((y & 255) << 8) + (x & 255)]!;
}
