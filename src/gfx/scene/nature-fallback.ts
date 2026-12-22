/** Schlichte Naturobjekte als Rückfallebene, falls NATURE_MODELS einen Schlüssel nicht kennt. */
import type { PropModel } from '../models/types';
import { COL, MAT, TILE, Voxels, hash3, shade } from '../voxel';

const vox = (h: number) => new Voxels(TILE, TILE, h);
const crown = (c: number) => (x: number, y: number, z: number) => {
  const n = hash3(x >> 1, y >> 1, z >> 1);
  return shade(c, (n > 0.72 ? 1.22 : n < 0.28 ? 0.8 : 1) * (0.86 + z * 0.011));
};

function tree(trunk: number, leaf: number, v: number): Voxels {
  const m = vox(34);
  const h = 8 + (v % 3);
  m.cylinder(8, 8, 0, 1.2, h + 3, MAT.noisy(trunk));
  m.ellipsoid(8, 8, h + 7, 5.6, 5.6, 6.5, crown(leaf));
  m.ellipsoid(5 + (v % 2) * 5, 9, h + 4, 3.6, 3.6, 3.6, crown(leaf));
  return m;
}
function pine(v: number): Voxels {
  const m = vox(38);
  const h = 26 + (v % 3) * 3;
  m.cylinder(8, 8, 0, 1, 6, COL.darkWood);
  for (let k = 4; k < h; k++) {
    const seg = (k - 4) % 6;
    m.cylinder(8, 8, k, Math.max(0.4, 6 * (1 - (k - 4) / (h - 3)) + 1.3 - seg * 0.42), 1, crown(0x3d7a4e));
  }
  return m;
}
function stones(rx: number, h: number, v: number): Voxels {
  const m = vox(h + 4);
  const c = MAT.noisy(0x9f9a92, 0.2);
  m.ellipsoid(8, 8, 0, rx, rx * 0.8, h, c);
  m.ellipsoid(4 + (v % 2) * 8, 11, 0, rx * 0.45, rx * 0.45, h * 0.5, c);
  return m;
}
function shrub(leaf: number, dots: number | null): Voxels {
  const m = vox(12);
  const base = crown(leaf);
  m.ellipsoid(8, 8, 3, 5, 4.6, 4.6, dots === null ? base : (x, y, z) => (hash3(x, y, z) > 0.8 ? dots : base(x, y, z)));
  return m;
}
function sprigs(n: number, h: number, stem: number, tips: readonly number[], v: number): Voxels {
  const m = vox(h + 3);
  for (let i = 0; i < n; i++) {
    const x = 2 + Math.floor(hash3(i, v, 1) * 12), y = 2 + Math.floor(hash3(i, v, 2) * 12);
    const k = Math.max(1, h - Math.floor(hash3(i, v, 3) * 3));
    m.box(x, y, 0, 1, 1, k, stem);
    m.set(x, y, k, tips[i % tips.length]!);
  }
  return m;
}
function mound(c: number, r: number, h: number, dots: (n: number) => number | null): Voxels {
  const m = vox(h + 3);
  m.ellipsoid(8, 8, 0, r, r, h, (x, y, z) => dots(hash3(x, y, z)) ?? shade(c, 0.88 + hash3(x >> 1, y >> 1, z) * 0.24));
  return m;
}

export const NATURE_FALLBACK: Record<string, PropModel> = {
  oak: { variants: 3, build: (v) => tree(0x6b4a2c, 0x5b9a40, v) },
  birch: { variants: 3, build: (v) => tree(0xe6e0d2, 0x8db84c, v) },
  pine: { variants: 3, build: pine },
  bush: { variants: 2, build: () => shrub(0x5f9a44, null) },
  berrybush: { variants: 2, build: () => shrub(0x4e8a3e, 0xd23a4c) },
  rock: { variants: 3, build: (v) => stones(4.4, 5, v) },
  bigrock: { variants: 3, build: (v) => stones(6.6, 10, v) },
  crag: { variants: 3, build: (v) => stones(7.4, 20, v) },
  stump: { variants: 1, build: () => vox(6).cylinder(8, 8, 0, 2.6, 4, COL.darkWood).cylinder(8, 8, 4, 2, 1, COL.lightWood) },
  reeds: { variants: 2, build: (v) => sprigs(12, 8, 0x7f9a48, [0x7a4f2c, 0x9db35a], v) },
  flowers: { variants: 4, build: (v) => sprigs(12, 2, 0x4f8f3a, [[0xf4d35e, 0xffffff], [0xe76f8a, 0xffd6e0], [0x7d8ff0, 0xffffff], [0xe05a4a, 0xf4d35e]][v % 4]!, v) },
  mushrooms: { variants: 2, build: (v) => sprigs(4, 2, 0xf0e6d2, [0xc2413b, 0xa87848], v) },
  goldpile: {
    variants: 1,
    build: () => {
      const m = mound(COL.gold, 6, 3, (n) => (n > 0.75 ? 0xffe28a : null));
      m.box(5, 5, 1, 7, 5, 5, MAT.planks(COL.wood));
      m.box(5, 9, 1, 7, 1, 5, COL.darkWood).box(8, 10, 3, 1, 1, 2, COL.gold);
      return m.box(6, 6, 6, 5, 3, 2, (x, y, z) => (hash3(x, y, z) > 0.5 ? 0xffe28a : COL.gold));
    },
  },
  claymound: { variants: 2, build: () => mound(0xb8693f, 6.4, 6, (n) => (n > 0.85 ? 0xd58a58 : null)) },
  flaxpatch: { variants: 2, build: (v) => sprigs(26, 7, 0x8fae55, [0x7fa8f0, 0xb8cc74], v) },
};
