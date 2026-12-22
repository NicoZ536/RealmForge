/** Verteilt Naturobjekte deterministisch auf der Landschaft (rein dekorativ bzw. Ziele fürs Sammeln). */
import { MAP } from '../../game/data/balance';
import type { GatherId } from '../../game/types';
import { GRID_MIN, GRID_SIZE, T, borderDistance, clampGrid, gridIndex, hash2, onMap, smoothNoise, veil } from './grid';
import type { Mountains } from './mountains';

export interface Prop {
  /** Schlüssel in NATURE_MODELS oder 'mountain' (Felskachel) bzw. 'marker' (Grenzstein). */
  key: string;
  variant: number;
  /** Mittelpunkt in Kachelkoordinaten. */
  x: number;
  y: number;
  /** Standhöhe in Pixeln (Bäume auf Felsstufen). */
  z: number;
  tile: number;
  gather: GatherId | null;
  veil: number;
  /** Weit außerhalb des Gebiets: wird ins Gelände eingebacken. */
  baked: boolean;
}

/** Ab diesem Abstand zur Grenze (Kacheln) werden Objekte ins Gelände gebacken. */
const BAKE_DISTANCE = 4;

export const PROP_GATHER: Readonly<Record<string, GatherId>> = {
  oak: 'wood', pine: 'wood', birch: 'wood', stump: 'wood', rock: 'stone', bigrock: 'stone', crag: 'stone', mountain: 'stone',
  berrybush: 'food', mushrooms: 'food', goldpile: 'gold', claymound: 'clay', flaxpatch: 'fiber',
};

/** Garantierte Sammelstellen nahe dem Rathaus: bevorzugte Kacheln, danach Suche in wachsenden Ringen. */
const START_PROPS: readonly { keys: readonly string[]; count: number; near: readonly (readonly [number, number])[] }[] = [
  { keys: ['goldpile'], count: 1, near: [[23, 20], [20, 22], [23, 22], [18, 17]] },
  { keys: ['oak', 'birch', 'oak', 'pine', 'birch', 'oak'], count: 6, near: [[16, 18], [15, 19], [23, 23], [17, 16], [24, 22], [16, 24]] },
  { keys: ['bigrock', 'rock', 'rock'], count: 3, near: [[22, 17], [23, 19], [24, 21]] },
  { keys: ['berrybush'], count: 3, near: [[18, 19], [19, 23], [16, 20]] },
  { keys: ['claymound'], count: 2, near: [[22, 24], [21, 24]] },
  { keys: ['flaxpatch'], count: 2, near: [[20, 25], [21, 26]] },
];

export interface PropWorld {
  seed: number;
  age: number;
  grid: Uint8Array;
  mountains: Mountains;
  distance: Float32Array;
  /** Belegte Spielkacheln (y*size+x). */
  occupied: ReadonlySet<number>;
  /** Freizuhaltende Kacheln in Rasterzählung (gridIndex), auch außerhalb der Spielkarte. */
  reserved: ReadonlySet<number>;
  variants(key: string): number;
}

function make(w: PropWorld, key: string, x: number, y: number, tx: number, ty: number, z = 0): Prop {
  const border = borderDistance(w.age, tx + 0.5, ty + 0.5);
  return {
    key, x, y, z, tile: gridIndex(tx, ty),
    variant: Math.floor(hash2(tx, ty, w.seed + 31) * 4096) % Math.max(1, w.variants(key)),
    gather: onMap(tx, ty) && border <= 0 ? (PROP_GATHER[key] ?? null) : null,
    veil: veil(border),
    baked: border > BAKE_DISTANCE,
  };
}

/** Objekte einer einzelnen Kachel. */
function scatter(w: PropWorld, tx: number, ty: number, out: Prop[]): void {
  const t = w.grid[gridIndex(tx, ty)]!;
  if (t === T.water) return;
  const { seed } = w;
  const r = hash2(tx, ty, seed + 11), r2 = hash2(tx, ty, seed + 12), r3 = hash2(tx, ty, seed + 13), r4 = hash2(tx, ty, seed + 14);
  const at = (dx: number, dy: number) => w.grid[gridIndex(clampGrid(tx + dx), clampGrid(ty + dy))]!;
  const near = (code: number) => at(1, 0) === code || at(-1, 0) === code || at(0, 1) === code || at(0, -1) === code;
  const add = (key: string, ox = 0.5 + (r2 - 0.5) * 0.4, oy = 0.5 + (r3 - 0.5) * 0.4, z = 0) => {
    out.push(make(w, key, tx + ox, ty + oy, tx, ty, z));
  };

  if (t === T.rock) {
    out.push(make(w, 'mountain', tx + 0.5, ty + 0.5, tx, ty));
    const d = w.distance[gridIndex(tx, ty)]!;
    if (d <= 2.5 && r < 0.3) {
      const z = w.mountains.heightAt(tx + 0.5, ty + 0.5);
      if (z < 26) add(r4 < 0.8 ? 'pine' : 'bush', 0.5, 0.5, z);
    }
    return;
  }
  if (t === T.forest) {
    const north = (tx + ty) / 2 < 15;
    const stand = smoothNoise(tx / 5, ty / 5, seed + 44);
    const mixed = r4 < 0.16;
    const key = north || stand > 0.62 ? (mixed ? 'birch' : 'pine') : stand < 0.34 ? (mixed ? 'oak' : 'birch') : mixed ? 'pine' : 'oak';
    // Direkt südlich der Grenze nur niedriger Bewuchs, sonst verdecken fremde Bäume die eigenen Gebäude.
    const border = borderDistance(w.age, tx + 0.5, ty + 0.5);
    if (border > 0 && border < 1.7 && tx + ty > MAP.size) {
      if (r < 0.7) add(r4 < 0.7 ? 'bush' : 'stump');
      return;
    }
    if (r < 0.95) add(key);
    if (r2 > 0.72) add(r3 > 0.62 ? 'bush' : r3 > 0.45 ? 'mushrooms' : r3 > 0.3 ? 'stump' : 'pine', r4 < 0.5 ? 0.12 : 0.9, r4 < 0.5 ? 0.88 : 0.14);
    return;
  }
  const shore = near(T.water);
  if (shore && r < 0.3) return add('reeds');
  if ((shore || t === T.sand) && r > 0.92) return add('claymound');
  if (t === T.sand) {
    if (r2 < 0.12) add('rock');
    return;
  }
  if (near(T.rock) && r < 0.24) return add(r2 < 0.35 ? 'crag' : 'bigrock');
  if (near(T.forest) && r < 0.2) return add(r2 < 0.34 ? 'berrybush' : r2 < 0.75 ? 'bush' : 'stump');
  if (t === T.fertile) {
    if (r < 0.1) add(w.age >= 1 ? 'flaxpatch' : 'flowers');
    else if (r < 0.2) add('flowers');
    return;
  }
  if (t === T.meadow) {
    if (r < 0.42) add('flowers');
    else if (r < 0.47) add('bush');
    else if (r < 0.5) add('birch');
    return;
  }
  if (r < 0.06) add('flowers');
  else if (r < 0.085) add('bush');
  else if (r < 0.105) add('rock');
  else if (r < 0.12) add('mushrooms');
  else if (r < 0.14) add('oak');
}

function startProps(w: PropWorld, taken: Set<number>, out: Prop[]): void {
  const free = (x: number, y: number): boolean => {
    if (!onMap(x, y) || taken.has(gridIndex(x, y)) || w.occupied.has(y * MAP.size + x)) return false;
    const t = w.grid[gridIndex(x, y)]!;
    return (t === T.grass || t === T.meadow || t === T.fertile) && borderDistance(w.age, x + 0.5, y + 0.5) < -0.3;
  };
  for (const group of START_PROPS) {
    if (group.keys[0] === 'flaxpatch' && w.age < 1) continue;
    let placed = 0;
    const put = (x: number, y: number) => {
      const key = group.keys[placed % group.keys.length]!;
      taken.add(gridIndex(x, y));
      out.push(make(w, key, x + 0.5, y + 0.5, x, y));
      placed++;
    };
    for (const [x, y] of group.near) if (placed < group.count && free(x, y)) put(x, y);
    // Überbaut oder am Wasser: Mindestens eine Sammelstelle je Art rückt auf die nächste freie Wiese in der Bildmitte.
    if (placed === 0) {
      const salt = group.keys[0]!.length * 7 + group.count;
      const spot = nextFree(salt, w.seed, (x, y) => Math.abs(x - y) <= 4 && free(x, y)) ?? nextFree(salt, w.seed, free);
      if (spot) put(spot[0], spot[1]);
    }
  }
}

function nextFree(salt: number, seed: number, free: (x: number, y: number) => boolean): [number, number] | null {
  for (let r = 3; r < 19; r++) {
    const steps = r * 8, start = Math.floor(hash2(r, salt, seed) * steps);
    for (let i = 0; i < steps; i++) {
      const a = (((start + i) % steps) / steps) * Math.PI * 2;
      const x = Math.round(MAP.center + Math.cos(a) * r), y = Math.round(MAP.center + Math.sin(a) * r);
      if (free(x, y)) return [x, y];
    }
  }
  return null;
}

/** Grenzsteine in gleichmäßigen Abständen entlang der Gebietsgrenze. */
function markers(w: PropWorld, out: Prop[]): void {
  const r = (MAP.territory[w.age] ?? 7) + 0.35;
  let px = Infinity, py = Infinity, n = 0;
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const k = r / Math.cbrt(Math.abs(c) ** 3 + Math.abs(s) ** 3);
    const x = MAP.center + c * k, y = MAP.center + s * k;
    if (Math.hypot(x - px, y - py) < 2.6) continue;
    const tx = Math.floor(x), ty = Math.floor(y);
    const t = w.grid[gridIndex(clampGrid(tx), clampGrid(ty))]!;
    px = x; py = y;
    if (t === T.water || t === T.rock) continue;
    out.push({ key: 'marker', variant: n++ % 3 === 0 ? 1 : 0, x, y, z: 0, tile: gridIndex(clampGrid(tx), clampGrid(ty)), gather: null, veil: 0, baked: false });
  }
}

/** Zufallsobjekte einer Kachelmenge; `inside` wählt Spielkarte bzw. Umland. */
function scatterAll(w: PropWorld, inside: boolean, taken: ReadonlySet<number>, out: Prop[]): void {
  const from = inside ? 0 : GRID_MIN, to = inside ? MAP.size : GRID_MIN + GRID_SIZE;
  for (let ty = from; ty < to; ty++) {
    for (let tx = from; tx < to; tx++) {
      if (w.reserved.has(gridIndex(tx, ty))) continue;
      if (inside) {
        if (w.occupied.has(ty * MAP.size + tx) || taken.has(gridIndex(tx, ty))) continue;
        // Rund um das Rathaus bleibt die Wiese offen; dort stehen nur die Startobjekte und Blumen.
        if (Math.hypot(tx - MAP.center, ty - MAP.center) < 4.2 && hash2(tx, ty, w.seed + 60) > 0.35) continue;
      } else {
        if (onMap(tx, ty)) continue;
        // Auf das sichtbare Weltrechteck beschränken.
        const sx = (tx - ty) * 16, sy = (tx + ty) * 8;
        if (sx < -740 || sx > 740 || sy < -290 || sy > 990) continue;
      }
      scatter(w, tx, ty, out);
    }
  }
}

/** Objekte des Umlands; hängen nur vom Zeitalter (Nebel) ab. */
export function outerProps(w: PropWorld): Prop[] {
  const out: Prop[] = [];
  scatterAll(w, false, new Set(), out);
  markers(w, out);
  return out;
}

/** Objekte auf der Spielkarte; ändern sich mit jeder Bebauung. */
export function innerProps(w: PropWorld): Prop[] {
  const out: Prop[] = [];
  const taken = new Set<number>();
  startProps(w, taken, out);
  scatterAll(w, true, taken, out);
  return out;
}
