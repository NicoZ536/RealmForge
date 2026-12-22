import { COL, MAT, TILE, Voxels, hash3, mix, shade, type Paint, type RGB } from '../voxel';
import { blob, bush, crystal, figure, foliage, leafTree, paving, put } from './parts-special';
import type { ModelRegistry } from './types';

const PETALS: readonly RGB[] = [0xe8476a, 0xf6d04d, 0xffffff, 0x7f86f2, 0xf28ac0, 0xf08b3c];
const hedge = (z0: number, z1: number, c: RGB = 0x3f8a44): Paint => foliage(c, z0, z1);

/** Wasser mit wandernden Glanzlichtern. */
const ripple = (frame: number, c: RGB = 0x4aa3d8): Paint => (x, y) => ((x * 2 + y * 3 + frame * 3) % 13 === 0 ? 0xd8f4ff : (x + y * 2 + frame * 2) % 7 === 0 ? mix(c, 0xffffff, 0.28) : shade(c, 0.95 + hash3(x, y, 2) * 0.1));

/** Eine Handbreit Blüten auf Stielen. */
function bloom(m: Voxels, x: number, y: number, z: number, h: number, c: RGB): void {
  m.box(x, y, z, 1, 1, h, MAT.flat(0x5c9a45)).set(x, y, z + h, c);
}

export const DECOR_MODELS: ModelRegistry = {
  road: {
    build: () => {
      const m = new Voxels(TILE, TILE, 3);
      m.box(0, 0, 0, 16, 16, 1, paving(0xbfb09a, 4));
      for (let i = 0; i < 16; i++) for (const s of [0, 15]) {
        if (hash3(i >> 1, s, 1) > 0.35) m.set(i, s, 1, shade(0xa99a86, 0.9 + hash3(i, s, 2) * 0.2));
        if (hash3(s, i >> 1, 3) > 0.35) m.set(s, i, 1, shade(0xa99a86, 0.9 + hash3(s, i, 4) * 0.2));
      }
      return m;
    },
  },

  d_tree: {
    build: () => {
      const m = new Voxels(TILE, TILE, 34);
      m.cylinder(7, 7, 0, 5.6, 2, MAT.noisy(0xb9b2a4, 0.16)).cylinder(7, 7, 1, 4.4, 1, MAT.soil(0x6d4a30));
      leafTree(m, 7, 7, 1, 27, 7.5, 0xf09cbc, 5, 0x6b4636, 0xffffff);
      for (const [x, y] of [[13, 12], [3, 13], [10, 14], [14, 6], [12, 9]] as const) m.set(x, y, 0, 0xf7bcd0);
      return m;
    },
  },

  d_flowers: {
    build: () => {
      const m = new Voxels(TILE, TILE, 12);
      m.box(1, 1, 0, 14, 14, 2, MAT.stone(0xb7aa98)).box(2, 2, 1, 12, 12, 1, MAT.soil(0x65432b));
      for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
        const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (ring < 1.6) continue;
        const c = PETALS[(Math.floor(ring) + 1) % 5]!;
        if ((x + y) % 2 === 0) bloom(m, x, y, 2, ring > 5 ? 1 : ring > 3 ? 2 : 3, hash3(x, y, 4) > 0.75 ? mix(c, 0xffffff, 0.4) : c);
        else m.box(x, y, 2, 1, 1, ring > 4 ? 1 : 2, MAT.leaves(0x4d8f3f));
      }
      bush(m, 7, 7, 2, 2.6, 0x4d9446, 0xffd9e6, 3);
      return m;
    },
  },

  d_bench: {
    build: () => {
      const m = new Voxels(TILE, TILE, 14);
      m.box(1, 5, 0, 14, 9, 1, paving(0xc4b69f, 4));
      const wood = (x: number, y: number, z: number): RGB => shade(0xb5763c, 0.92 + hash3(x >> 2, y, z) * 0.16);
      for (const x of [2, 12]) {
        m.box(x, 6, 1, 1, 5, 3, MAT.flat(0x4a4650)).box(x, 5, 1, 1, 1, 9, MAT.flat(0x4a4650)).box(x, 6, 6, 1, 5, 1, MAT.flat(0x4a4650)).box(x, 10, 4, 1, 1, 2, MAT.flat(0x4a4650));
      }
      m.box(2, 6, 4, 11, 5, 1, (x, y, z) => (y === 8 ? shade(0x8a5528, 1) : wood(x, y, z)));
      m.box(2, 5, 6, 11, 1, 2, wood).box(2, 5, 9, 11, 1, 1, wood);
      bush(m, 13, 3, 0, 2.6, 0x4f9440, 0xf7d0e0, 1); bush(m, 3, 2, 0, 2.4, 0x5a9b42, undefined, 4); bush(m, 8, 2, 0, 2.2, 0x4f9440, 0xf6d04d, 6);
      return m;
    },
  },

  d_lantern: {
    build: () => {
      const m = new Voxels(TILE, TILE, 28);
      const iron = 0x3f3c4a;
      m.cylinder(7, 7, 0, 3.4, 1, MAT.noisy(0xb4ada2, 0.14)).cylinder(7, 7, 1, 2.2, 1, MAT.noisy(0xa39c93, 0.14));
      m.box(7, 7, 2, 1, 1, 13, MAT.flat(iron)).box(6, 7, 2, 3, 1, 2, MAT.flat(iron)).box(7, 6, 2, 1, 3, 2, MAT.flat(iron));
      m.set(6, 7, 13, COL.gold).set(8, 7, 13, COL.gold).set(7, 6, 13, COL.gold).set(7, 8, 13, COL.gold);
      m.box(5, 5, 15, 5, 5, 1, MAT.flat(iron)).box(5, 5, 16, 5, 5, 4, MAT.glow(0xffc65a)).box(6, 6, 16, 3, 3, 4, MAT.glow(0xfff0b8));
      for (const x of [5, 9]) for (const y of [5, 9]) m.box(x, y, 16, 1, 1, 4, MAT.flat(iron));
      m.box(7, 9, 17, 1, 1, 2, MAT.glow(0xfff3c4)).box(9, 7, 17, 1, 1, 2, MAT.glow(0xfff3c4));
      m.hip(4, 4, 20, 7, 7, MAT.flat(0x57536a), 1).set(7, 7, 25, COL.gold);
      m.set(3, 11, 0, 0xf6d04d).set(4, 11, 0, 0x5c9a45).set(11, 12, 0, 0xffffff).set(12, 11, 0, 0x5c9a45);
      return m;
    },
  },

  d_banner: {
    frames: 4, fps: 4,
    build: ({ frame }) => {
      const m = new Voxels(TILE, TILE, 34);
      m.box(4, 4, 0, 7, 7, 1, MAT.stone(0xb0a99d)).box(5, 5, 1, 5, 5, 2, MAT.stone(0x9f988e));
      m.box(7, 7, 3, 1, 1, 26, MAT.flat(0x8a5f38)).box(6, 6, 3, 3, 3, 1, MAT.flat(COL.gold));
      m.box(7, 7, 29, 1, 1, 1, MAT.flat(COL.gold)).box(6, 7, 30, 3, 1, 1, MAT.flat(COL.gold)).box(7, 6, 30, 1, 3, 1, MAT.flat(COL.gold)).set(7, 7, 31, 0xfff0a8);
      m.box(2, 8, 27, 12, 1, 1, MAT.flat(0x6b4226)).set(1, 8, 27, COL.gold).set(14, 8, 27, COL.gold);
      const blue = 0x2f5fc4;
      for (let i = 0; i < 10; i++) {
        const u = 3 + i;
        const point = Math.floor(Math.abs(i - 4.5) * 0.9); // Schwalbenspitze
        for (let k = 0; k < 18 - (4 - point); k++) {
          const z = 26 - k;
          const swing = Math.round(Math.sin(k * 0.42 - (frame * Math.PI) / 2) * (k / 18) * 1.7);
          const fold = Math.sin(i * 1.1 + k * 0.3 - (frame * Math.PI) / 2);
          const dx = Math.abs(i - 4.5), kk = k - 7;
          const lion = (kk >= 0 && kk < 6 && dx < 3 - Math.abs(kk - 2.5) * 0.7) || (kk === -2 && (dx < 1 || Math.abs(dx - 2.5) < 0.6)) || (kk === -1 && dx < 3);
          const edge = i === 0 || i === 9 || k === 17 - (4 - point);
          m.set(u, 9 + swing, z, edge || lion ? shade(COL.gold, 1 + fold * 0.1) : shade(blue, 1 + fold * 0.13));
        }
      }
      return m;
    },
  },

  d_garden: {
    build: () => {
      const m = new Voxels(32, 32, 30);
      m.box(1, 1, 0, 30, 30, 1, (x, y) => {
        const path = Math.abs(x - 15.5) < 2.6 || Math.abs(y - 15.5) < 2.6 || Math.hypot(x - 15.5, y - 15.5) < 7;
        return path ? shade(0xe2d3b0, 0.93 + hash3(x, y, 1) * 0.12) : shade(0x78ad4a, (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 1.03 : 0.95);
      });
      // Heckenumrandung mit Durchgängen
      for (let i = 1; i < 31; i++) if (Math.abs(i - 15.5) > 3.4) for (const s of [1, 29]) {
        const h = s === 1 ? 6 : 3;
        m.box(i, s, 1, 1, 2, h, hedge(0, h + 1)).box(s, i, 1, 2, 1, h, hedge(0, h + 1));
      }
      // Rosenbeete in den vier Vierteln
      for (const [qx, qy, c] of [[5, 5, 0xe8476a], [21, 5, 0xffffff], [5, 21, 0xf6d04d]] as const) {
        m.box(qx, qy, 1, 6, 6, 1, MAT.soil(0x65432b));
        for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
          const q = hash3(qx + x, qy + y, 6);
          m.box(qx + x, qy + y, 2, 1, 1, 1 + (q > 0.5 ? 1 : 0), MAT.leaves(0x4a8f3e));
          if ((x + y) % 2 === 0) m.set(qx + x, qy + y, 3 + (q > 0.5 ? 1 : 0), q > 0.8 ? mix(c, 0xffffff, 0.4) : shade(c, 0.94 + q * 0.12));
        }
      }
      // Formschnittkegel an den Wegkreuzungen
      for (const [x, y] of [[4, 12], [12, 4], [27, 12], [19, 4]] as const) {
        m.box(x, y, 1, 1, 1, 2, MAT.flat(0x6b4226));
        for (let k = 0; k < 13; k++) m.cylinder(x, y, 3 + k, 2.5 * (1 - k / 14) + 0.2, 1, hedge(1, 17, 0x3b8545));
      }
      // Mittelrondell mit gestutzter Kugel
      m.cylinder(15, 15, 1, 4, 2, MAT.noisy(0xcfc6b4, 0.12)).cylinder(15, 15, 2, 3, 1, MAT.soil(0x65432b));
      for (let a = 0; a < 10; a++) m.set(15 + Math.cos(a * 0.628) * 3, 15 + Math.sin(a * 0.628) * 3, 3, PETALS[a % 3]!);
      m.box(15, 15, 3, 1, 1, 4, MAT.flat(0x6b4226));
      blob(m, 15, 15, 9, 3.6, 3.6, 3.4, hedge(5, 13, 0x4d9a48), 0.08); blob(m, 15, 15, 14.5, 2.2, 2.2, 2.2, hedge(12, 17, 0x55a44c), 0.05);
      // Der Pfau schlägt sein Rad
      const px = 24, py = 24;
      for (let i = -5; i <= 5; i++) for (let k = 0; k <= 8; k++) {
        const r = Math.hypot(i, k);
        if (r > 6.8) continue;
        m.set(px + i, py - 2, 3 + k, r > 5.6 ? 0x1c7f86 : r > 4.4 ? ((i + k) % 2 === 0 ? 0xf6cf52 : 0x2f6fd0) : (i * 2 + k) % 3 === 0 ? 0x62d39a : 0x23a080);
      }
      m.box(px, py - 1, 1, 1, 1, 2, MAT.flat(0xb98a4a)).box(px - 1, py - 1, 3, 3, 3, 3, MAT.flat(0x2a5fd0)).box(px, py + 1, 6, 1, 1, 3, MAT.flat(0x3f86ea)).set(px, py + 2, 8, 0xf2c244).set(px, py + 1, 9, 0x8ff0e0);
      return m;
    },
  },

  d_fountain: {
    frames: 4, fps: 6,
    build: ({ frame }) => {
      const m = new Voxels(32, 32, 34);
      const cx = 15, cy = 15;
      const marble: Paint = (x, y, z) => shade(0xd9d2c4, 0.94 + hash3(x >> 1, y >> 1, z) * 0.1);
      m.cylinder(cx, cy, 0, 14, 1, paving(0xc7bba6, 4));
      m.cylinder(cx, cy, 1, 11.6, 4, marble).cylinder(cx, cy, 4, 10.2, 1, ripple(frame));
      m.cylinder(cx, cy, 5, 11.6, 1, (x, y, z) => shade(typeof marble === 'function' ? marble(x, y, z) : marble, 1.06));
      for (let y = 4; y < 27; y++) for (let x = 4; x < 27; x++) if (Math.hypot(x - cx, y - cy) < 10.3) { m.clear(x, y, 5); }
      m.cylinder(cx, cy, 4, 10.2, 1, ripple(frame));
      m.cylinder(cx, cy, 4, 2.6, 7, marble).cylinder(cx, cy, 11, 5.6, 1, marble).cylinder(cx, cy, 12, 6.2, 1, marble).cylinder(cx, cy, 12, 5, 1, ripple(frame + 1));
      m.cylinder(cx, cy, 12, 1.5, 6, marble).cylinder(cx, cy, 18, 3, 1, marble).cylinder(cx, cy, 18, 2, 1, ripple(frame + 2));
      m.box(cx, cy, 19, 1, 1, 2, MAT.flat(COL.gold));
      const drop = (x: number, y: number, z: number, i: number) => m.set(x, y, z, i % 3 === frame % 3 ? 0xffffff : i % 2 ? 0xa9e2fb : 0x7cc8f0);
      // Überlaufende Strahlen in zwei Etagen
      for (let a = 0; a < 8; a++) {
        const c = Math.cos((a * Math.PI) / 4), s = Math.sin((a * Math.PI) / 4);
        for (let t = 0; t <= 9; t++) { const r = 6 + t * 0.32; drop(cx + c * r, cy + s * r, 13 - t + (t === 0 ? 0 : 0), t + a + frame); }
        if (a % 2 === 0) for (let t = 0; t <= 5; t++) drop(cx + c * (3 + t * 0.28), cy + s * (3 + t * 0.28), 18 - t, t + frame);
      }
      for (let k = 0; k < 5; k++) drop(cx, cy, 21 + k, k + frame);
      for (let a = 0; a < 6; a++) { const t = ((frame + a) % 4) / 4; drop(cx + Math.cos(a * 1.05) * (0.6 + t * 1.7), cy + Math.sin(a * 1.05) * (0.6 + t * 1.7), 25 - t * t * 5, a); }
      for (const [x, y] of [[4, 4], [26, 4], [4, 26], [26, 26]] as const) { m.box(x - 1, y - 1, 0, 3, 3, 3, marble); bush(m, x, y, 3, 2.4, 0x4f9440, 0xf28ac0, x + y); }
      return m;
    },
  },

  d_statue: {
    build: () => {
      const m = new Voxels(TILE, TILE, 42);
      const stone = MAT.stone(0xcbc3b4);
      m.box(1, 1, 0, 14, 14, 1, paving(0xc9bda8, 4)).box(2, 2, 1, 12, 12, 1, stone);
      m.box(4, 4, 2, 8, 8, 9, MAT.noisy(0xd6cfc0, 0.08)).box(3, 3, 2, 10, 10, 1, MAT.flat(0xbdb4a4)).box(3, 3, 11, 10, 10, 1, MAT.flat(0xe4ddd0));
      m.panel('+y', 11, 6, 5, 4, 3, MAT.flat(COL.gold)).panel('+x', 11, 6, 5, 4, 3, MAT.flat(COL.gold)).panel('-y', 4, 6, 5, 4, 3, MAT.flat(COL.gold)).panel('-x', 4, 6, 5, 4, 3, MAT.flat(COL.gold));
      figure(m, 7, 7, 12, 0xe0a838, 0xffe98f, 0xf9e08c);
      for (const [x, y] of [[2, 13], [13, 13], [13, 2]] as const) { m.set(x, y, 2, 0x5c9a45).set(x, y, 3, 0xe8476a); }
      return m;
    },
  },

  d_obelisk: {
    frames: 4, fps: 3,
    build: ({ frame }) => {
      const m = new Voxels(TILE, TILE, 46);
      const pulse = [0, 0.18, 0.36, 0.18][frame % 4]!;
      m.box(2, 2, 0, 12, 12, 1, MAT.stone(0x7d7a90)).box(3, 3, 1, 10, 10, 2, MAT.stone(0x6b6880)).box(4, 4, 3, 8, 8, 1, MAT.flat(0x8f8ca6));
      for (let k = 0; k < 28; k++) {
        const inset = Math.floor(k / 10);
        const w = 6 - inset;
        const o = 5 + inset / 2;
        m.box(Math.floor(o), Math.floor(o), 4 + k, w, w, 1, (x, y, z) => {
          const rune = k > 3 && k < 25 && k % 6 < 4 && ((x + z * 2) % 5 === 0 || (y + z) % 4 === 1) && x > Math.floor(o) && y > Math.floor(o) && (x < Math.floor(o) + w - 1 || y < Math.floor(o) + w - 1);
          return rune ? MAT.glow(mix(0x5fd9ee, 0xffffff, pulse)) as RGB : shade(0x3d3a63, 0.94 + hash3(x, y, z >> 1) * 0.14);
        });
      }
      crystal(m, 7, 7, 32 + (frame === 2 ? 1 : 0), 12, 3, mix(0x8f7bff, 0xffffff, pulse));
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2) + (frame * Math.PI) / 8;
        const x = 7 + Math.cos(a) * 5.5, y = 7 + Math.sin(a) * 5.5;
        m.set(x, y, 26 + (i % 2) * 3, MAT.glow(0x9ff3ff)).set(x, y, 27 + (i % 2) * 3, MAT.glow(0x6fd8f0));
      }
      crystal(m, 13, 12, 0, 5, 1.2, 0x7fe3ea); crystal(m, 3, 13, 0, 4, 1, 0x9b7bff); crystal(m, 13, 3, 0, 4, 1, 0x9b7bff);
      put(m, '+y', 10, 7, 2, 1, MAT.glow(0x7fe3ea));
      return m;
    },
  },
};
