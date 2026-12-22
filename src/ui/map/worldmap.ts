/**
 * Gemalte Weltkarte: neun Regionen, fünf Nachbarreiche, Meer, Fluss, Straßen und Siedlungen.
 *
 * `terrain(width)`     Landschaft ohne Spielstand (einmal je Breite, zwischengespeichert)
 * `composeMap(t, v)`   fertiges Bild zu einem Spielstand; Unentdecktes erscheint als Tuschezeichnung unter Nebel
 * Reine Berechnung ohne DOM. 1 Kartenpixel entspricht 2 CSS-Pixeln.
 */
import { REGIONS, REGION_MAP } from '../../game/data/regions';
import { KINGDOM_MAP } from '../../game/data/kingdoms';
import type { KingdomId, RegionId } from '../../game/types';
import { Pix, bayer, blend, noise, scaleColor } from '../../gfx/pixel';
import * as S from './mapsprites';

export const MAP_RATIO = 1.8;
export type Area = RegionId | KingdomId;
export interface Spot { x: number; y: number }

/** Lage der Reiche in Prozent; die Regionen bringen ihre Lage in den Daten mit. */
const KINGDOM_SPOTS: Record<KingdomId, Spot> = {
  aldermark: { x: 90, y: 50.5 }, veyra: { x: 14, y: 93 }, thornwall: { x: 10, y: 38 }, sunhold: { x: 52, y: 95.5 }, frostgard: { x: 87, y: 7 },
};
export const AREAS: readonly Area[] = [...REGIONS.map((r) => r.id), 'aldermark', 'veyra', 'thornwall', 'sunhold', 'frostgard'];
export const isRegion = (area: Area): area is RegionId => area in REGION_MAP;
/** Mittelpunkt in Prozent. */
export const spotOf = (area: Area): Spot => (isRegion(area) ? REGION_MAP[area].map : KINGDOM_SPOTS[area]);

export interface RegionView { status: 'unknown' | 'exploring' | 'discovered' | 'claimed'; /** 0..1 */ progress: number; road: number; outpost: number; buildings: number }
export interface MapView { regions: Record<RegionId, RegionView>; kingdoms: Record<KingdomId, boolean>; age: number }

// ───────────────────────────── Rauschen und Linien ─────────────────────────────

/** Weiches Flächenrauschen 0..1. */
function soft(x: number, y: number, scale: number, seed: number): number {
  const gx = x / scale, gy = y / scale, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = noise(ix, iy, seed), b = noise(ix + 1, iy, seed), c = noise(ix, iy + 1, seed), d = noise(ix + 1, iy + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
function polyline(points: readonly (readonly [number, number])[], at: number): number {
  const first = points[0]!;
  if (at <= first[0]) return first[1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
    if (at <= x1) return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
  }
  return points[points.length - 1]![1];
}
/** Küstenlinie: Höhe (%) → westliche Landgrenze (%). */
const SHORE = [[58, -8], [63, 3], [68, 8], [73, 11], [79, 15], [84, 23], [88, 29], [93, 34], [100, 38]] as const;
const RIVER: readonly Spot[] = [{ x: 61, y: 46 }, { x: 55, y: 50 }, { x: 57, y: 55 }, { x: 54, y: 61 }, { x: 46, y: 64.5 }, { x: 38, y: 65 }, { x: 33, y: 69 }, { x: 24, y: 70 }, { x: 16, y: 72.5 }, { x: 6, y: 74 }];

/** Punkte eines glatten Linienzugs in Kartenpixeln, etwa ein Punkt je Pixel. */
function spline(points: readonly Spot[]): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[Math.min(points.length - 1, i + 2)]!;
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
    for (let k = 0; k < n; k++) {
      const t = k / n, q = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      out.push({ x: q(p0.x, p1.x, p2.x, p3.x), y: q(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** Wegverlauf zwischen zwei Regionen in Prozent der Kartenfläche, von `a` nach `b`. */
export function linkPath(a: RegionId, b: RegionId): Spot[] {
  const flip = AREAS.indexOf(a) > AREAS.indexOf(b);
  const from = spotOf(flip ? b : a), to = spotOf(flip ? a : b), seed = AREAS.indexOf(a) * AREAS.indexOf(b) + 3;
  const dx = to.x - from.x, dy = (to.y - from.y) * MAP_RATIO, bend = (noise(seed, 5, 2) - 0.5) * 0.36;
  const mid = (t: number, k: number): Spot => ({ x: from.x + dx * t - dy * bend * k, y: from.y + (dy * t + dx * bend * k) / MAP_RATIO });
  const scaled = [from, mid(0.33, 1), mid(0.68, -0.6), to].map((p) => ({ x: p.x * 2, y: p.y * 2 * MAP_RATIO }));
  const path = spline(scaled).map((p) => ({ x: p.x / 2, y: p.y / 2 / MAP_RATIO }));
  return flip ? path.toReversed() : path;
}

/** Kürzester Weg über Nachbarregionen; `open` begrenzt die Zwischenstationen. */
export function routeTo(from: RegionId, to: RegionId, open: (id: RegionId) => boolean): RegionId[] {
  const before = new Map<RegionId, RegionId | null>([[from, null]]);
  const queue: RegionId[] = [from];
  for (let id = queue.shift(); id; id = queue.shift()) {
    if (id === to) break;
    if (id !== from && !open(id)) continue;
    for (const next of REGION_MAP[id].links) if (!before.has(next)) { before.set(next, id); queue.push(next); }
  }
  if (!before.has(to)) return [from, to];
  const out: RegionId[] = [];
  for (let id: RegionId | null | undefined = to; id; id = before.get(id)) out.unshift(id);
  return out;
}
export const routePath = (route: readonly RegionId[]): Spot[] => route.slice(1).flatMap((id, i) => linkPath(route[i]!, id));

// ───────────────────────────── Landschaft ─────────────────────────────

const SEA = 255;
interface Thing { x: number; y: number; area: number; stamp: S.Stamp; shadow: number }
export interface Terrain {
  width: number;
  height: number;
  /** Gebiet je Pixel (Index in AREAS) oder 255 = Meer. */
  owner: Uint8Array;
  /** Nächstes Nachbargebiet und Abstand zur Grenze. */
  second: Uint8Array;
  margin: Float32Array;
  ground: Pix;
  river: Uint8Array;
  things: Thing[];
}

interface Biome { tones: readonly [number, number, number]; weight: number }
const BIOMES: Record<Area, Biome> = {
  green_valley: { tones: [0x6fa644, 0x86bb4f, 0xa2cc5e], weight: 1.08 },
  dark_forest: { tones: [0x2f5636, 0x3d6a3c, 0x4b7a42], weight: 1 },
  mountains: { tones: [0x7a8266, 0x8d9472, 0xa3a786], weight: 1.04 },
  fertile_plains: { tones: [0xc89a3c, 0xddb54c, 0xecca66], weight: 1 },
  coast: { tones: [0x86ae58, 0x9fc06a, 0xbfcf80], weight: 1 },
  desert: { tones: [0xd08c4a, 0xe2a75c, 0xf0c17a], weight: 1.12 },
  ruins: { tones: [0x77805a, 0x8c9068, 0xa5a47c], weight: 1.02 },
  northlands: { tones: [0xc3d3e8, 0xdde8f4, 0xf6fbff], weight: 1.04 },
  magic_highlands: { tones: [0x5c4f96, 0x7565b2, 0x8f86cc], weight: 1.06 },
  aldermark: { tones: [0x8ea64a, 0xa8bb5a, 0xc6cc70], weight: 0.66 },
  veyra: { tones: [0x7fb06a, 0x9cc57e, 0xc4d79a], weight: 0.5 },
  thornwall: { tones: [0x4c5a48, 0x5d6d54, 0x728063], weight: 0.62 },
  sunhold: { tones: [0xdcb56a, 0xecca82, 0xf8dfa2], weight: 0.62 },
  frostgard: { tones: [0xafc6e4, 0xcfdff2, 0xeef6ff], weight: 0.72 },
};
const at = (area: Area): number => AREAS.indexOf(area);

const terrains = new Map<number, Terrain>();
export function terrain(width: number): Terrain {
  let hit = terrains.get(width);
  if (!hit) {
    if (terrains.size > 2) terrains.clear();
    terrains.set(width, (hit = buildTerrain(width)));
  }
  return hit;
}

function buildTerrain(W: number): Terrain {
  const H = Math.round(W * MAP_RATIO), n = W * H;
  const owner = new Uint8Array(n), second = new Uint8Array(n), margin = new Float32Array(n), river = new Uint8Array(n), ground = new Pix(W, H);
  const centers = AREAS.map((a) => { const s = spotOf(a); return { x: (s.x / 100) * W, y: (s.y / 100) * H, w: BIOMES[a].weight }; });
  const unit = W / 196;
  const island = centers[at('veyra')]!;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, amp = 22 * unit;
    const wx = x + (soft(x, y, 22 * unit, 11) - 0.5) * amp + (soft(x, y, 7 * unit, 12) - 0.5) * 7 * unit;
    const wy = y + (soft(x, y, 22 * unit, 13) - 0.5) * amp + (soft(x, y, 7 * unit, 14) - 0.5) * 7 * unit;
    const isle = Math.hypot((wx - island.x) / (17 * unit), (wy - island.y) / (11 * unit)) < 1;
    const shore = polyline(SHORE, (wy / H) * 100);
    let best = 1e9, next = 1e9, b = 0, s = 0;
    for (let k = 0; k < centers.length; k++) {
      if (k === at('veyra')) continue;
      const c = centers[k]!, d = Math.hypot(wx - c.x, wy - c.y) / c.w;
      if (d < best) { next = best; s = b; best = d; b = k; } else if (d < next) { next = d; s = k; }
    }
    const sea = (wx / W) * 100 < shore;
    owner[i] = isle ? at('veyra') : sea ? SEA : b;
    second[i] = isle || sea ? owner[i]! : s;
    margin[i] = isle || sea ? 99 : (next - best) / 2;
  }

  // Abstand Land ↔ Meer (zwei Durchläufe, Schachbrettmaß)
  const dist = new Float32Array(n).fill(99);
  for (let i = 0; i < n; i++) {
    const sea = owner[i] === SEA, x = i % W;
    if ((x > 0 && (owner[i - 1] === SEA) !== sea) || (x < W - 1 && (owner[i + 1] === SEA) !== sea) || (i >= W && (owner[i - W] === SEA) !== sea) || (i < n - W && (owner[i + W] === SEA) !== sea)) dist[i] = 0;
  }
  const relax = (i: number, j: number, d: number) => { if (j >= 0 && j < n && dist[j]! + d < dist[i]!) dist[i] = dist[j]! + d; };
  for (let i = 0; i < n; i++) { if (i % W) relax(i, i - 1, 1); relax(i, i - W, 1); relax(i, i - W - 1, 1.4); relax(i, i - W + 1, 1.4); }
  for (let i = n - 1; i >= 0; i--) { if (i % W < W - 1) relax(i, i + 1, 1); relax(i, i + W, 1); relax(i, i + W + 1, 1.4); relax(i, i + W - 1, 1.4); }

  for (const p of spline(RIVER.map((s) => ({ x: (s.x / 100) * W, y: (s.y / 100) * H })))) {
    const wide = (0.8 + (1 - p.x / W) * 1.5) * unit;
    for (let y = Math.floor(p.y - wide - 1); y <= p.y + wide + 1; y++) for (let x = Math.floor(p.x - wide - 1); x <= p.x + wide + 1; x++) {
      if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= wide) river[y * W + x] = 1;
    }
  }

  const toneAt = (k: number, x: number, y: number): number => {
    const { tones } = BIOMES[AREAS[k]!];
    let v = soft(x, y, 13, 31) * 0.62 + soft(x, y, 5, 32) * 0.38;
    // Dünen, Felder und Schneewehen geben jeder Landschaft eine eigene Handschrift.
    if (k === at('desert') || k === at('sunhold')) v = 0.5 + 0.5 * Math.sin((y + soft(x, y, 16, 33) * 26 + x * 0.22) * 0.62) * (0.5 + soft(x, y, 20, 34) * 0.5);
    if (k === at('fertile_plains') || k === at('aldermark')) {
      const cell = noise(Math.floor((x + y * 0.4) / 11), Math.floor((y - x * 0.12) / 7), 35);
      if (cell > 0.42) return blend(tones[cell > 0.8 ? 0 : 1], (Math.floor(x * 0.5 + (cell > 0.7 ? y : -y)) & 3) < 2 ? 0xfff0a0 : 0x9a7030, 0.2 + (cell > 0.86 ? 0.14 : 0));
    }
    const step = v + (bayer(x, y) - 0.5) * 0.24;
    return tones[step < 0.4 ? 0 : step < 0.66 ? 1 : 2];
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = owner[i]!, d = dist[i]!;
    let c: number;
    if (k === SEA) {
      const depth = Math.min(1, d / (26 * unit)) + (bayer(x, y) - 0.5) * 0.22 + (soft(x, y, 18, 41) - 0.5) * 0.3;
      c = depth < 0.12 ? 0x7fd0cc : depth < 0.3 ? 0x4fa9bd : depth < 0.62 ? 0x3787ad : 0x2b6c99;
      const row = soft(x, y * 3, 9, 42);
      if (d > 3 && row > 0.74 && y % 5 === 1) c = blend(c, 0xd6f4f4, 0.4);
      const above = i >= W && owner[i - W] !== SEA, above2 = i >= 2 * W && owner[i - 2 * W] !== SEA;
      if (above) c = 0x8a6a48; else if (above2) c = 0x5f4a40; else if (d < 1.2) c = 0xe6fbf4;
    } else {
      // Ränder verzahnen sich gerastert
      const mix = margin[i]! < 3 * unit && bayer(x, y) > 0.5 + margin[i]! / (6 * unit);
      c = toneAt(mix ? second[i]! : k, x, y);
      const slope = soft(x - 1.4, y - 1.4, 9, 31) - soft(x + 1.4, y + 1.4, 9, 31);
      if (slope > 0.17) c = scaleColor(c, 1.07); else if (slope < -0.17) c = blend(scaleColor(c, 0.9), 0x4a3a80, 0.07);
      if (d < 4.4 * unit + (soft(x, y, 6, 43) - 0.5) * 4) c = d < 1.2 ? 0xd9bd80 : bayer(x, y) > 0.7 ? 0xe3cd94 : 0xefdca8;
      if (river[i]) {
        const bank = !river[i - W] || !river[i - 1];
        c = bank ? 0x3a86a8 : bayer(x, y) > 0.8 ? 0xa6e2e4 : 0x5cb6cc;
      } else if (river[i + W] || river[i + 1]) c = scaleColor(c, 0.8);
      const speck = noise(x, y, 44);
      if (speck > 0.972) c = blend(c, 0xffffff, 0.24); else if (speck < 0.03) c = scaleColor(c, 0.86);
    }
    ground.set(x, y, c);
  }
  return { width: W, height: H, owner, second, margin, ground, river, things: plant(W, H, unit, owner, dist, river, centers) };
}

/** Bewuchs und Wahrzeichen, nach Tiefe sortiert. */
function plant(W: number, H: number, unit: number, owner: Uint8Array, dist: Float32Array, river: Uint8Array, centers: readonly Spot[]): Thing[] {
  const things: Thing[] = [];
  const taken: { x: number; y: number; r: number }[] = [];
  const add = (x: number, y: number, stamp: S.Stamp, shadow: number) => things.push({ x, y, area: owner[Math.min(H - 1, Math.round(y)) * W + Math.round(x)] ?? 0, stamp, shadow });
  const free = (x: number, y: number, r: number) => {
    const i = Math.round(y) * W + Math.round(x);
    if (x < 2 || y < 6 || x >= W - 2 || y >= H - 1 || dist[i]! < 3 || river[i] || river[i + 2] || river[i - 2] || river[i + W * 2] || river[i - W * 2]) return false;
    return !taken.some((t) => Math.hypot(x - t.x, (y - t.y) * 1.3) < t.r + r);
  };
  centers.forEach((c, k) => {
    const kingdom = !isRegion(AREAS[k]!);
    taken.push({ x: c.x, y: c.y, r: (kingdom ? 13 : 12) * unit });
  });

  /** Große Motive je Gebiet: gestreut um den Mittelpunkt, mit Abstand zueinander. */
  const scatter = (area: Area, count: number, r: number, make: (v: number) => S.Stamp, shadow: number, reach = 46) => {
    const c = centers[at(area)]!, k = at(area);
    for (let i = 0, placed = 0; i < count * 14 && placed < count; i++) {
      const a = noise(i, k, 51) * Math.PI * 2, d = Math.sqrt(noise(i, k, 52)) * reach * unit, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
      if (x < 4 || x > W - 4 || y < 8 || y > H - 2 || owner[Math.round(y) * W + Math.round(x)] !== k || !free(x, y, r * 0.5)) continue;
      taken.push({ x, y, r: r * 0.5 });
      add(x, y, make(i), shadow);
      placed++;
    }
  };
  const m = (area: Area, count: number, w: number, h: number, tone: number, snow: number) =>
    scatter(area, count, w * 0.74, (v) => S.mountain(v % 4, Math.round(w * (0.8 + (v % 4) * 0.12)), Math.round(h * (0.8 + (v % 3) * 0.16)), tone, snow), w * 0.42);
  m('mountains', 11, 24, 21, 0x8b8a9a, 0.26); m('mountains', 9, 14, 11, 0x9a968e, 0);
  m('northlands', 5, 25, 22, 0x8fa0c4, 0.62); m('northlands', 4, 15, 12, 0x9db0d2, 0.5);
  m('magic_highlands', 5, 20, 19, 0x75619e, 0.12);
  m('frostgard', 2, 17, 15, 0x8fa0c4, 0.7);
  m('desert', 4, 18, 11, 0xc2683c, 0); m('ruins', 3, 15, 11, 0x8a8478, 0); m('thornwall', 2, 14, 11, 0x5f5f6c, 0);
  scatter('magic_highlands', 9, 9, (v) => S.crystal(v % 6, [0x6fe0ff, 0xc48aff, 0xff8ad8][v % 3]!), 3);
  scatter('ruins', 10, 10, (v) => S.column(v), 4);
  scatter('fertile_plains', 1, 14, () => S.mill(), 5, 26); scatter('fertile_plains', 8, 9, (v) => S.haystack(v), 3); scatter('aldermark', 3, 9, (v) => S.haystack(v), 3);
  scatter('desert', 9, 9, (v) => S.cactus(v), 2); scatter('desert', 3, 9, (v) => S.palm(v), 3); scatter('sunhold', 4, 9, (v) => S.palm(v), 3); scatter('veyra', 2, 8, (v) => S.palm(v), 3);
  scatter('coast', 4, 9, (v) => S.palm(v), 3);

  /** Dichte und Artenwahl des Bewuchses je Gebiet. */
  const flora: Partial<Record<Area, [number, (v: number) => S.Stamp]>> = {
    dark_forest: [0.95, (v) => (v % 4 === 0 ? S.leafTree(v % 5, 0x3f7a3c, 4) : S.pine(v % 5, v % 3 ? 0x2f6640 : 0x3b7a48))],
    green_valley: [0.24, (v) => (v % 5 === 0 ? S.bush(v % 3, 0x5f9a3e) : S.leafTree(v % 5, v % 3 ? 0x5a9a3e : 0x76b04a))],
    mountains: [0.26, (v) => (v % 3 ? S.pine(v % 5, 0x4a7a56) : S.rock(v % 4, 0x9a968e))],
    fertile_plains: [0.07, (v) => S.leafTree(v % 5, 0x8aa63c)],
    coast: [0.2, (v) => (v % 3 ? S.leafTree(v % 5, 0x6ba04c) : S.bush(v % 3, 0x7fae50))],
    ruins: [0.2, (v) => (v % 3 ? S.leafTree(v % 5, 0x6f7f48) : S.bush(v % 3, 0x66744a))],
    northlands: [0.34, (v) => S.pine(v % 5, 0x3f6f70, true)], frostgard: [0.4, (v) => S.pine(v % 5, 0x3f6f70, true)],
    magic_highlands: [0.2, (v) => S.leafTree(v % 5, v % 2 ? 0xb068c0 : 0x4f9aa8)],
    desert: [0.05, (v) => S.rock(v % 4, 0xc87a48)], sunhold: [0.05, (v) => S.rock(v % 4, 0xd0a05c)],
    aldermark: [0.18, (v) => S.leafTree(v % 5, 0x6f9a3e)], veyra: [0.1, (v) => S.leafTree(v % 5, 0x5f9a50)],
    thornwall: [0.5, (v) => (v % 2 ? S.bush(v % 3, 0x39512f) : S.pine(v % 5, 0x3c4f38))],
  };
  const cell = 6;
  for (let gy = 1; gy < H / cell; gy++) for (let gx = 0; gx < W / cell; gx++) {
    const x = (gx + 0.15 + noise(gx, gy, 61) * 0.7) * cell, y = (gy + 0.15 + noise(gx, gy, 62) * 0.7) * cell;
    const k = owner[Math.min(H - 1, Math.round(y)) * W + Math.min(W - 1, Math.round(x))]!;
    if (k === SEA) continue;
    const kind = flora[AREAS[k]!];
    if (!kind || noise(gx, gy, 63) * (0.55 + soft(x, y, 16, 64) * 0.9) > kind[0] * 0.8 || !free(x, y, 1.5)) continue;
    add(x, y, kind[1](Math.floor(noise(gx, gy, 65) * 60)), 3);
  }
  return things.sort((a, b) => a.y - b.y);
}

// ───────────────────────────── Spielstand einzeichnen ─────────────────────────────

const REALM = 0x2f62b8;
const hex = (value: string): number => parseInt(value.slice(1), 16);
export const CASTLES: Record<KingdomId, S.CastleLook> = {
  aldermark: { wall: 0xddd2bc, roof: hex(KINGDOM_MAP.aldermark.crest.bg), flag: hex(KINGDOM_MAP.aldermark.crest.fg), style: 'keep' },
  veyra: { wall: 0xeee6da, roof: hex(KINGDOM_MAP.veyra.crest.bg), flag: 0xf4c14a, style: 'harbor' },
  thornwall: { wall: 0x77727e, roof: hex(KINGDOM_MAP.thornwall.crest.bg), flag: hex(KINGDOM_MAP.thornwall.crest.fg), style: 'thorn' },
  sunhold: { wall: 0xf2dcae, roof: hex(KINGDOM_MAP.sunhold.crest.bg), flag: 0xc8453a, style: 'dome' },
  frostgard: { wall: 0xa77e58, roof: hex(KINGDOM_MAP.frostgard.crest.bg), flag: hex(KINGDOM_MAP.frostgard.crest.fg), style: 'hall' },
};

/** Tuscheton auf Pergament für unerforschtes Land. */
function sketch(c: number, x: number, y: number): number {
  const lum = (((c >> 16) & 255) * 0.35 + ((c >> 8) & 255) * 0.5 + (c & 255) * 0.15) / 255;
  const step = lum + (bayer(x, y) - 0.5) * 0.1;
  return step < 0.2 ? 0x8a6a45 : step < 0.34 ? 0xb39668 : step < 0.5 ? 0xceb585 : step < 0.68 ? 0xdcc697 : 0xe8d6ab;
}

/** Straßenbelag je Stufe: Pfad, Schotterweg, Pflasterstraße. */
const ROADS = [
  { half: 0.5, tone: 0xe2c48c, edge: 0 }, { half: 0.9, tone: 0xcf9f62, edge: 0x7d5630 }, { half: 1.4, tone: 0xdcc191, edge: 0x7d5c3c }, { half: 1.7, tone: 0xe4dccb, edge: 0x6f6460 },
] as const;

export function composeMap(t: Terrain, view: MapView): Pix {
  const { width: W, height: H } = t, p = new Pix(W, H), unit = W / 196;
  p.rgba.set(t.ground.rgba);
  const px = (s: Spot): Spot => ({ x: (s.x / 100) * W, y: (s.y / 100) * H });
  const known = (id: RegionId) => view.regions[id].status === 'discovered' || view.regions[id].status === 'claimed';
  const claimed = (id: RegionId) => view.regions[id].status === 'claimed';

  // Wege: nur zwischen bekannten Regionen; der schwächere Ausbau bestimmt die Stufe.
  const occupied = new Uint8Array(W * H);
  for (const a of REGIONS) for (const b of a.links) {
    if (AREAS.indexOf(a.id) > AREAS.indexOf(b) || !known(a.id) || !known(b)) continue;
    const level = !claimed(a.id) || !claimed(b) ? -1 : a.id === 'green_valley' ? view.regions[b].road : Math.min(view.regions[a.id].road, view.regions[b].road);
    const style = ROADS[Math.max(0, level)]!, path = linkPath(a.id, b).map(px);
    const paint = (half: number, tone: (i: number, x: number, y: number) => number | null) => path.forEach((s, i) => {
      const steps = 3, n = path[i + 1] ?? s;
      for (let k = 0; k < steps; k++) {
        const cx = s.x + ((n.x - s.x) * k) / steps, cy = s.y + ((n.y - s.y) * k) / steps;
        for (let y = Math.floor(cy - half); y <= cy + half; y++) for (let x = Math.floor(cx - half); x <= cx + half; x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > half + 0.4) continue;
          const c = tone(i, x, y);
          if (c !== null) p.set(x, y, t.river[y * W + x] && level >= 0 ? 0x9a6a3c : c);
          for (let j = -2; j <= 5; j++) for (let l = -3; l <= 3; l++) if (x + l >= 0 && x + l < W && y + j >= 0 && y + j < H) occupied[(y + j) * W + x + l] = 1;
        }
      }
    });
    if (style.edge && level > 0) paint(style.half + 1, () => style.edge);
    paint(style.half, (i, x, y) => (level <= 0 && Math.floor(i / (level < 0 ? 2 : 4)) % 2 === 1 ? null : level === 3 && (x + y) % 3 === 0 ? 0xb7ab9c : noise(x, y, 71) > 0.8 ? scaleColor(style.tone, 0.88) : style.tone));
  }

  // Siedlungen und Burgen, gemeinsam mit dem Bewuchs nach Tiefe sortiert
  const builds: Thing[] = [];
  for (const area of AREAS) {
    const c = px(spotOf(area)), k = at(area);
    const add = (dx: number, dy: number, stamp: S.Stamp, shadow = 4) => builds.push({ x: c.x + dx, y: c.y + dy, area: k, stamp, shadow });
    if (!isRegion(area)) { if (view.kingdoms[area]) add(0, 5, S.castle(area, CASTLES[area]), 13); continue; }
    const r = view.regions[area];
    if (area === 'green_valley') home(view.age, add);
    else if (r.status === 'claimed') outpost(r, add);
    else if (r.status === 'discovered') add(0, 3, S.flag(0xf4ead0, 11), 2);
  }
  for (const th of [...t.things, ...builds].sort((a, b) => a.y - b.y)) {
    const i = Math.round(th.y) * W + Math.round(th.x);
    if (occupied[i] && !builds.includes(th)) continue;
    if (th.shadow > 0) S.shade(p, th.x + th.shadow * 0.45, th.y, th.shadow, Math.max(1, th.shadow * 0.34));
    S.put(p, th.stamp, th.x, th.y);
  }

  reveal(t, view, p, unit);
  return p;
}

function home(age: number, add: (dx: number, dy: number, s: S.Stamp, shadow?: number) => void): void {
  const roofs = [0xb0573a, 0xa3462f, 0x8a5a36];
  if (age === 0) { add(-7, 1, S.tent(0, 0xe6d2a4)); add(6, 3, S.tent(1, 0xd9b98a)); add(0, 6, S.campfire(), 2); add(1, -2, S.flag(REALM), 2); return; }
  const ring: readonly [number, number][] = [[-10, 3], [10, 4], [-4, 9], [5, 10], [-14, 9], [14, 10], [0, 14], [-9, 14], [10, 15]];
  ring.slice(0, 2 + age + Math.max(0, age - 3)).forEach(([dx, dy], i) => add(dx, dy, S.house(i, age >= 6 ? 0xd9a02c : roofs[i % 3]!)));
  if (age === 1) { add(0, 2, S.house(1, 0xa3462f), 5); add(1, -5, S.flag(REALM), 2); }
  else if (age === 2) { add(0, 2, S.watch(true, REALM), 5); add(1, -14, S.flag(REALM, 8), 0); }
  else add(0, 5, S.castle('home', { wall: age >= 5 ? 0xf0e8dc : 0xd8cfc4, roof: age >= 6 ? 0xe0a92e : REALM, flag: 0xf2c14a, size: age >= 5 ? 3 : age === 4 ? 2 : 1 }), 12);
}
function outpost(r: RegionView, add: (dx: number, dy: number, s: S.Stamp, shadow?: number) => void): void {
  const o = r.outpost;
  if (o === 0) add(0, 3, S.tent(0, 0xdfc79a));
  else if (o < 3) add(0, 4, S.watch(false, 0x9a5a34), 5);
  else if (o < 5) add(0, 4, S.watch(true, REALM), 5);
  else add(0, 5, S.castle('fort', { wall: 0xc9c2ba, roof: REALM, flag: 0xf2c14a, size: 1 }), 9);
  if (o < 5) add(7, 1, S.flag(REALM, 9), 1);
  ([[-9, 5], [9, 7]] as const).slice(0, r.buildings).forEach(([dx, dy], i) => add(dx, dy, S.house(i + 1, 0xa3462f)));
  if (o >= 2) add(-3, 10, S.house(0, 0x8a5a36));
  if (o >= 4) add(5, 11, S.house(2, 0xb0573a));
}

/** Legt Unerforschtes als Tuschezeichnung unter Nebel und zieht die Grenzen nach. */
function reveal(t: Terrain, view: MapView, p: Pix, unit: number): void {
  const { width: W, height: H, owner, second, margin } = t;
  const seen = AREAS.map((a) => (isRegion(a) ? (view.regions[a].status === 'unknown' ? 0 : view.regions[a].status === 'exploring' ? view.regions[a].progress : 1) : view.kingdoms[a] ? 1 : 0));
  const seaSeen = seen[at('coast')]! >= 1 || seen[at('veyra')]! >= 1;
  const spots = AREAS.map((a) => { const s = spotOf(a); return { x: (s.x / 100) * W, y: (s.y / 100) * H }; });
  const kingdomTone = (a: Area): number => (isRegion(a) ? 0 : hex(KINGDOM_MAP[a].crest.bg));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = owner[i]!;
    if (k === SEA) {
      if (!seaSeen) p.set(x, y, blend(sketch(p.color(x, y), x, y), 0x8fb0a4, 0.4));
      continue;
    }
    let show = seen[k]!;
    if (show > 0 && show < 1) {
      const c = spots[k]!, d = Math.hypot(x - c.x, y - c.y) / (46 * unit);
      show = d + (soft(x, y, 6, 81) - 0.5) * 0.4 < show * 1.1 ? 1 : 0;
    } else if (show === 0 && seen[second[i]!]! >= 1) show = margin[i]! < 5 * unit && bayer(x, y) > 0.3 + margin[i]! / (7 * unit) ? 1 : 0;
    if (show >= 1) continue;
    let c = sketch(p.color(x, y), x, y);
    // Nebelbänke mit heller Oberkante
    const f = (ox: number, oy: number) => soft(x + ox, y * 1.7 + oy, 21 * unit, 82) * 0.6 + soft(x + ox, y * 1.7 + oy, 8 * unit, 83) * 0.4;
    const fog = f(0, 0);
    if (fog > 0.5) c = blend(c, fog - f(-2, -3) > 0.03 ? 0xfffaea : fog > 0.6 ? 0xf6ecd4 : 0xeee0c0, Math.min(0.92, Math.floor((fog - 0.44) * 9 + bayer(x, y)) * 0.42));
    p.set(x, y, c);
  }
  // Grenzen: eigenes Land in Blau und Gold, Nachbarreiche in ihrer Farbe
  const own = (k: number) => k !== SEA && isRegion(AREAS[k]!) && view.regions[AREAS[k] as RegionId].status === 'claimed';
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, k = owner[i]!;
    if (k === SEA) continue;
    const near = [owner[i - 1]!, owner[i + 1]!, owner[i - W]!, owner[i + W]!].filter((o) => o !== k && o !== SEA);
    if (near.length === 0) continue;
    if (own(k)) {
      if (near.some((o) => !own(o))) p.set(x, y, (x + y) % 6 < 4 ? 0x2c56a4 : 0xffd76a);
      else if ((x + y) % 5 < 2) p.set(x, y, 0xfff4cc, 0.5);
    } else if (!isRegion(AREAS[k]!) && view.kingdoms[AREAS[k] as KingdomId]) p.set(x, y, (x + y) % 6 < 4 ? kingdomTone(AREAS[k]!) : 0xfff0c8);
    else if (seen[k]! >= 1 && (x + y) % 4 < 2) p.set(x, y, 0xfff8e0, 0.8);
  }
}
