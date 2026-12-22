/** Leben im Dorf: Bewohner, Karren, Vögel, Schmetterlinge/Glühwürmchen, Wolkenschatten und Nebelschwaden. */
import { MAP } from '../../game/data/balance';
import { rasterize } from '../raster';
import { context, createCanvas, pixelsToCanvas, type SpriteStore } from '../sprites';
import { WORLD } from '../terrain';
import { COL, MAT, Voxels, hash3, shade } from '../voxel';
import { borderDistance, smoothNoise, veil } from './grid';

// ───────────────────────────── Bewohner-Sprites ─────────────────────────────

/** Buchstaben: h Haar/Hut, H Krempe, s Haut, b Kleid, B Schatten, a Akzent, l Bein, o Schuh, t Werkzeug, m Metall. */
const FRONT = ['.hhh.', 'Hhsss', '.sss.', '.bbb.', 'bbabb', 'sbaBs', '.bbB.'];
const BACK = ['.hhh.', 'HhhhH', '.hhh.', '.bbb.', 'bbbbb', 'sbbBs', '.bbB.'];
const LEGS = [['.l.l.', '.o.o.'], ['l..l.', 'o..o.'], ['.l..l', '.o..o']];
const DRESS = [['bbbBB', '.o.o.'], ['bbbBB', 'o..o.'], ['bbbBB', '.o..o']];

interface Outfit {
  colors: Record<string, number>;
  dress?: boolean;
  child?: boolean;
  tool?: 'spear' | 'axe' | 'sack' | 'basket' | 'staff';
  /** Frühestes Zeitalter dieser Tracht. */
  age: number;
}
const skin = [0xf2c8a0, 0xe0a878, 0xc08458, 0x94603c];
const OUTFITS: readonly Outfit[] = [
  { age: 0, colors: { h: 0x7d5030, H: 0, s: skin[0]!, b: 0x9cae54, B: 0x7a8a40, a: 0x5a3c22, l: 0x6e5236, o: 0x3a2a20 } },
  { age: 0, colors: { h: 0xe3c264, H: 0xd0a848, s: skin[1]!, b: 0xb07a45, B: 0x8c5e34, a: 0xe8dcc0, l: 0x5a6680, o: 0x3a2a20 }, tool: 'basket' },
  { age: 0, dress: true, colors: { h: 0xa84e2c, H: 0, s: skin[0]!, b: 0x5e86b8, B: 0x476a98, a: 0xf0e8d8, o: 0x3a2a20 } },
  { age: 0, colors: { h: 0x8a5230, H: 0, s: skin[1]!, b: 0xd0564a, B: 0xa63e38, a: 0x5a3c22, l: 0x4e4658, o: 0x2e2420 }, tool: 'axe' },
  { age: 0, dress: true, colors: { h: 0x57382c, H: 0, s: skin[2]!, b: 0xe0a648, B: 0xb27a2c, a: 0xf6eeda, o: 0x3a2a20 }, tool: 'basket' },
  { age: 0, child: true, colors: { h: 0xd9a94e, H: 0, s: skin[0]!, b: 0x72a85a, B: 0x568644, a: 0x568644, l: 0x7a5c3c, o: 0x3a2a20 } },
  { age: 1, colors: { h: 0x8c8a94, H: 0x6e6c78, s: skin[1]!, b: 0x6a7a94, B: 0x515f78, a: 0xc9c3b4, l: 0x4e4658, o: 0x2e2420 }, tool: 'sack' },
  { age: 1, colors: { h: 0xb9bec8, H: 0x8d94a2, s: skin[0]!, b: 0xb03a3e, B: 0x8a2c32, a: 0xe9b949, l: 0x6d7482, o: 0x33303e }, tool: 'spear' },
  { age: 2, dress: true, colors: { h: 0xe8e2d2, H: 0, s: skin[1]!, b: 0xf0ead8, B: 0xcfc6b0, a: 0xd2a33c, o: 0x5a4a3a }, tool: 'staff' },
  { age: 3, colors: { h: 0x2f5a8a, H: 0xe9b949, s: skin[2]!, b: 0x2f6f8a, B: 0x24566c, a: 0xe9b949, l: 0xe6dcc4, o: 0x3a2a20 }, tool: 'sack' },
  { age: 4, dress: true, colors: { h: 0x7a4a2a, H: 0xe9b949, s: skin[0]!, b: 0x8a4fa8, B: 0x6a3a86, a: 0xf2d98a, o: 0x4a2a5a } },
  { age: 4, colors: { h: 0x54306a, H: 0xe9b949, s: skin[1]!, b: 0x6d3f96, B: 0x522e74, a: 0xe9b949, l: 0xf0e8d8, o: 0x33303e } },
];

const CELL_W = 13, CELL_H = 15;
/** Kachel des Bewohner-Atlas: Fußpunkt bei (6, 13). Spalten = Schritt + 3·Rückansicht + 6·gespiegelt. */
function buildPeople(): HTMLCanvasElement {
  const canvas = createCanvas(CELL_W * 12, CELL_H * OUTFITS.length);
  const ctx = context(canvas);
  const temp = new Int32Array(CELL_W * CELL_H);
  OUTFITS.forEach((outfit, row) => {
    for (let col = 0; col < 12; col++) {
      const step = col % 3, back = col % 6 >= 3, mirror = col >= 6;
      temp.fill(-1);
      const rows = [...(back ? BACK : FRONT), ...(outfit.dress ? DRESS : LEGS)[step]!];
      if (outfit.child) rows.splice(5, 2);
      const top = 13 - rows.length + (step > 0 ? 1 : 0);
      const put = (x: number, y: number, c: number) => {
        const X = mirror ? 12 - x : x;
        if (X >= 0 && y >= 0 && X < CELL_W && y < CELL_H) temp[y * CELL_W + X] = c;
      };
      rows.forEach((line, y) => {
        // Beine bleiben am Boden, der Oberkörper wippt.
        const py = y >= rows.length - 2 ? 13 - (rows.length - y) : top + y;
        for (let x = 0; x < 5; x++) {
          const ch = line[x]!;
          const c = outfit.colors[ch === 'H' && !outfit.colors.H ? '.' : ch];
          if (c) put(4 + x, py, c);
        }
      });
      switch (outfit.tool) {
        case 'spear': for (let y = -3; y < 8; y++) put(10, top + y, y < -1 ? 0xd4dae4 : 0x8a5f38); break;
        case 'staff': for (let y = -2; y < 8; y++) put(10, top + y, y < 0 ? 0xf2d06a : 0x8a5f38); break;
        case 'axe': for (let y = 1; y < 6; y++) put(9 + (y < 3 ? 1 : 0), top + y, 0x8a5f38); put(9, top, 0xc7ced8); put(10, top, 0xc7ced8); put(11, top, 0x9aa3b0); put(11, top + 1, 0x9aa3b0); break;
        case 'sack': for (let y = 2; y < 5; y++) for (let x = 0; x < 3; x++) put(2 + x, top + y, x === 0 ? 0xb99a66 : 0xd8bd88); break;
        case 'basket': for (let x = 0; x < 4; x++) { put(8 + x, top + 5, 0xb07a3e); put(8 + x, top + 6, 0x8a5c2e); } put(9, top + 4, 0xd23a4c); put(10, top + 4, 0xe9b949); break;
        default: break;
      }
      for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
        const c = temp[y * CELL_W + x]!;
        if (c >= 0) {
          ctx.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
        } else {
          const near = (x > 0 && temp[y * CELL_W + x - 1]! >= 0) || (x < CELL_W - 1 && temp[y * CELL_W + x + 1]! >= 0)
            || (y > 0 && temp[(y - 1) * CELL_W + x]! >= 0) || (y < CELL_H - 1 && temp[(y + 1) * CELL_W + x]! >= 0);
          if (!near) continue;
          ctx.fillStyle = '#33233a';
        }
        ctx.fillRect(col * CELL_W + x, row * CELL_H + y, 1, 1);
      }
    }
  });
  return canvas;
}

/** Karren mit Zugtier, Blickrichtung +x; `load` bestimmt die Ladung. */
function cartModel(load: number, step: number): Voxels {
  const m = new Voxels(28, 28, 18);
  const y = 10, hide = [0x8a5a34, 0x6e6a72, 0xb08a5c][load % 3]!;
  const fur = MAT.noisy(hide, 0.14);
  // Zugtier
  m.box(17, y + 2, 4, 8, 4, 4, fur);
  m.box(23, y + 2, 7, 3, 3, 4, fur).box(25, y + 2, 8, 3, 3, 3, fur).set(27, y + 4, 9, 0x2a1e18);
  m.box(17, y + 3, 8, 6, 2, 1, shade(hide, 0.55)).box(22, y + 3, 10, 2, 1, 2, shade(hide, 0.5));
  for (const [x, o] of [[17, 0], [23, 1]] as const) {
    const s = (step + o) % 2;
    m.box(x + s, y + 2, 0, 1, 1, 4, shade(hide, 0.75)).box(x + 1 - s, y + 5, 0, 1, 1, 4, shade(hide, 0.75));
  }
  // Deichsel und Wagen
  m.box(12, y + 1, 5, 7, 1, 1, COL.darkWood).box(12, y + 6, 5, 7, 1, 1, COL.darkWood);
  m.box(1, y, 4, 12, 8, 1, COL.darkWood).box(1, y, 5, 12, 8, 3, MAT.planks(COL.wood)).carve(2, y + 1, 5, 10, 6, 3);
  const goods = [
    (x: number, yy: number, z: number) => (hash3(x >> 1, yy >> 1, z >> 1) > 0.5 ? 0xe2c46a : 0xcaa84e),
    (x: number, yy: number, z: number) => (hash3(x >> 2, yy >> 2, z) > 0.5 ? 0x9a6a3c : 0x7f5530),
    (x: number, yy: number, z: number) => (hash3(x >> 1, yy >> 1, z) > 0.6 ? 0xc05a48 : 0x5e86b8),
  ][load % 3]!;
  m.ellipsoid(6.5, y + 3.5, 6, 5, 3, 4.5, goods);
  for (const wy of [y - 1, y + 8]) for (let a = 0; a < 20; a++) {
    const x = 6.5 + Math.cos((a / 20) * Math.PI * 2) * 3.4, z = 3.4 + Math.sin((a / 20) * Math.PI * 2) * 3.4;
    m.set(x, wy, z, 0x4a2f1c);
    if (a % 5 === step) m.line(6.5, wy, 3.4, x, wy, z, 0x7a5232);
  }
  return m;
}

// ───────────────────────────── Laufwege ─────────────────────────────

/** Begehbarkeit der Spielkarte: 0 gesperrt, 1 Wiese, 3 Umgebung von Gebäuden, 9 Weg. */
export type WalkGrid = Uint8Array;

export interface Walker {
  cart: boolean;
  look: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Laufrichtung 0 +x, 1 +y, 2 −x, 3 −y. */
  dir: number;
  speed: number;
  wait: number;
  phase: number;
  /** Ein-/Ausblenden 0..1. */
  alpha: number;
  leaving: boolean;
}

export interface Area { left: number; top: number; right: number; bottom: number }

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const S = MAP.size;

interface Bird { x: number; y: number; vx: number; vy: number; phase: number; height: number; on: boolean }
interface Flutter { x: number; y: number; ox: number; oy: number; phase: number; tone: number }

const BUTTERFLY = ['#ffffff', '#ffe07a', '#ff9ec2', '#9fc4ff', '#ffb066'];

export class Life {
  readonly walkers: Walker[] = [];
  walk: WalkGrid = new Uint8Array(S * S);
  /** Blumenstandorte in Weltpixeln (x, y abwechselnd). */
  flowers: number[] = [];
  private people: HTMLCanvasElement | null = null;
  private readonly clouds: HTMLCanvasElement[] = [];
  private wisp: HTMLCanvasElement | null = null;
  private readonly birds: Bird[] = Array.from({ length: 6 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, phase: 0, height: 0, on: false }));
  private nextFlock = 6;
  private readonly flutter: Flutter[] = Array.from({ length: 7 }, (_, i) => ({ x: 0, y: 0, ox: 0, oy: 0, phase: i * 1.7, tone: i % BUTTERFLY.length }));
  private time = 0;
  private spawnIn = 0;

  constructor(private readonly store: SpriteStore) {}

  // ── Bewohner ──

  /** Zufälliger begehbarer Startplatz im sichtbaren Ausschnitt, bevorzugt auf Wegen und an Häusern. */
  private startTile(view: Area, roadOnly: boolean): number {
    let best = -1, score = 0;
    for (let n = 0; n < 40; n++) {
      const wx = view.left + Math.random() * (view.right - view.left), wy = view.top + Math.random() * (view.bottom - view.top);
      const x = Math.floor((wx / 16 + wy / 8) / 2), y = Math.floor((wy / 8 - wx / 16) / 2);
      if (x < 0 || y < 0 || x >= S || y >= S) continue;
      const w = this.walk[y * S + x]!;
      if (w === 0 || (roadOnly && w !== 9)) continue;
      const s = w + Math.random() * 9;
      if (s > score) { score = s; best = y * S + x; }
    }
    return best;
  }

  private spawn(age: number, cart: boolean, view: Area): void {
    const i = this.startTile(view, cart);
    if (i < 0) return;
    const x = i % S, y = Math.floor(i / S);
    let look = Math.floor(Math.random() * 3);
    if (!cart) {
      const known = OUTFITS.filter((o) => o.age <= age);
      // Neuere Trachten häufiger zeigen, damit der Wandel sichtbar wird.
      const pick = Math.max(Math.random(), Math.random() * (age >= 3 ? 1 : 0));
      look = OUTFITS.indexOf(known[Math.floor(pick * known.length)]!);
    }
    this.walkers.push({
      cart, look, x: x + 0.5, y: y + 0.5, tx: x, ty: y, dir: Math.floor(Math.random() * 4),
      speed: cart ? 0.62 : 0.55 + Math.random() * 0.4, wait: Math.random() * 2, phase: Math.random() * 10, alpha: 0, leaving: false,
    });
  }

  private step(w: Walker): void {
    let total = 0;
    const weight = [0, 0, 0, 0];
    for (let d = 0; d < 4; d++) {
      const nx = w.tx + DX[d]!, ny = w.ty + DY[d]!;
      if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
      const cell = this.walk[ny * S + nx]!;
      if (cell === 0 || (w.cart && cell !== 9)) continue;
      let v = cell === 9 ? 10 : cell === 3 ? 1.4 : 0.25;
      if (d === w.dir) v *= 3;
      if (d === (w.dir + 2) % 4) v *= w.cart ? 0.02 : 0.08;
      weight[d] = v;
      total += v;
    }
    if (total <= 0) {
      if (this.walk[w.ty * S + w.tx] === 0) w.leaving = true;
      w.wait = 1;
      return;
    }
    let roll = Math.random() * total;
    for (let d = 0; d < 4; d++) {
      roll -= weight[d]!;
      if (roll < 0) {
        w.dir = d;
        w.tx += DX[d]!;
        w.ty += DY[d]!;
        break;
      }
    }
    if (!w.cart && Math.random() < 0.07) w.wait = 1 + Math.random() * 3;
  }

  /** Zielpunkt auf der Kachel; auf Wegen wird rechts gegangen. */
  private laneX(w: Walker): number { return w.tx + 0.5 + (w.cart ? 0 : w.dir === 1 ? -0.2 : w.dir === 3 ? 0.2 : 0); }
  private laneY(w: Walker): number { return w.ty + 0.5 + (w.cart ? 0 : w.dir === 0 ? 0.2 : w.dir === 2 ? -0.2 : 0); }

  update(dt: number, population: number, age: number, night: number, calm: boolean, view: Area): void {
    this.time += dt;
    let wanted = Math.min(24, Math.floor(population), Math.ceil(2 + Math.sqrt(Math.max(0, population)) * 1.5));
    if (night > 0.6) wanted = Math.ceil(wanted * 0.4);
    let people = 0, carts = 0;
    for (const w of this.walkers) if (!w.leaving) { if (w.cart) carts++; else people++; }
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawnIn = people < wanted * 0.6 ? 0.06 : 0.6;
      if (people < wanted) this.spawn(age, false, view);
      else if (people > wanted) { const w = this.walkers.find((o) => !o.cart && !o.leaving); if (w) w.leaving = true; }
      const wantedCarts = age < 2 || night > 0.6 ? 0 : age < 4 ? 1 : 2;
      if (carts < wantedCarts && Math.random() < 0.2) this.spawn(age, true, view);
      else if (carts > wantedCarts) { const w = this.walkers.find((o) => o.cart && !o.leaving); if (w) w.leaving = true; }
    }
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i]!;
      w.alpha = Math.max(0, Math.min(1, w.alpha + (w.leaving ? -dt : dt) * 1.6));
      if (w.leaving && w.alpha <= 0) {
        this.walkers.splice(i, 1);
        continue;
      }
      // Wer weit aus dem Bild gerät, macht Platz für Bewohner im Blickfeld.
      const px = (w.x - w.y) * 16, py = (w.x + w.y) * 8;
      if (px < view.left - 90 || px > view.right + 90 || py < view.top - 90 || py > view.bottom + 90) { w.leaving = true; w.alpha = 0; }
      if (w.wait > 0) { w.wait -= dt; continue; }
      if (this.walk[w.ty * S + w.tx] === 0) w.leaving = true;
      const gx = this.laneX(w), gy = this.laneY(w);
      const dx = gx - w.x, dy = gy - w.y, d = Math.hypot(dx, dy);
      const move = w.speed * dt * (calm ? 0.7 : 1);
      if (d <= move) {
        w.x = gx;
        w.y = gy;
        this.step(w);
      } else {
        w.x += (dx / d) * move;
        w.y += (dy / d) * move;
        w.phase += move * (w.cart ? 5 : 6.5);
      }
    }
    if (!calm) this.updateAir(dt, night);
  }

  /** Zeichnet einen Bewohner oder Karren (Weltkoordinaten). */
  drawWalker(ctx: CanvasRenderingContext2D, w: Walker): void {
    const sx = Math.round((w.x - w.y) * 16), sy = Math.round((w.x + w.y) * 8);
    const moving = w.wait <= 0;
    if (w.cart) {
      const step = moving ? Math.floor(w.phase) % 2 : 0;
      const s = this.store.custom(`cart|${w.look}|${w.dir}|${step}`, () => rasterize(cartModel(w.look, step).rotated(w.dir)));
      if (!s) return;
      ctx.globalAlpha = w.alpha;
      ctx.fillStyle = 'rgba(20,22,52,0.26)';
      ctx.fillRect(sx - 11, sy - 2, 24, 5);
      ctx.drawImage(s.color, sx - s.originX, sy - 14 - s.originY);
      ctx.globalAlpha = 1;
      return;
    }
    this.people ??= buildPeople();
    const frame = moving ? [0, 1, 0, 2][Math.floor(w.phase) & 3]! : 0;
    const back = w.dir >= 2, mirror = w.dir === 1 || w.dir === 2;
    ctx.globalAlpha = w.alpha;
    ctx.fillStyle = 'rgba(20,22,52,0.28)';
    ctx.fillRect(sx - 2, sy - 1, 7, 2);
    ctx.drawImage(this.people, (frame + (back ? 3 : 0) + (mirror ? 6 : 0)) * CELL_W, w.look * CELL_H, CELL_W, CELL_H, sx - 6, sy - 13, CELL_W, CELL_H);
    ctx.globalAlpha = 1;
  }

  // ── Luft ──

  private updateAir(dt: number, night: number): void {
    this.nextFlock -= dt;
    if (this.nextFlock <= 0 && night < 0.4) {
      this.nextFlock = 18 + Math.random() * 26;
      const right = Math.random() < 0.5 ? 1 : -1;
      const y = 120 + Math.random() * 380;
      const count = 2 + Math.floor(Math.random() * 5);
      this.birds.forEach((b, i) => {
        b.on = i < count;
        b.x = -right * (420 + i * 11 + Math.random() * 6);
        b.y = y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 8;
        b.vx = right * (34 + Math.random() * 3);
        b.vy = -5 + Math.random() * 3;
        b.phase = Math.random() * 6;
        b.height = 70;
      });
    }
    for (const b of this.birds) {
      if (!b.on) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.phase += dt * 9;
      if (Math.abs(b.x) > 520) b.on = false;
    }
    if (this.flowers.length === 0) return;
    for (const f of this.flutter) {
      f.phase += dt;
      if (f.x === 0 || Math.random() < dt * 0.05) {
        const i = Math.floor((Math.random() * this.flowers.length) / 2) * 2;
        f.x = this.flowers[i]!;
        f.y = this.flowers[i + 1]!;
      }
      f.ox += (f.x + Math.sin(f.phase * 1.3) * 9 - f.ox) * dt * (f.ox === 0 ? 100 : 0.8);
      f.oy += (f.y - 9 + Math.sin(f.phase * 2.1) * 5 - f.oy) * dt * (f.oy === 0 ? 100 : 0.8);
    }
  }

  drawAir(ctx: CanvasRenderingContext2D, night: number): void {
    if (night < 0.5) {
      for (const f of this.flutter) {
        if (f.x === 0) continue;
        const x = Math.round(f.ox), y = Math.round(f.oy);
        ctx.fillStyle = BUTTERFLY[f.tone]!;
        if (Math.floor(f.phase * 9) % 2) { ctx.fillRect(x - 1, y - 1, 1, 2); ctx.fillRect(x + 1, y - 1, 1, 2); } else ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillStyle = '#3a2a3a';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    for (const b of this.birds) {
      if (!b.on) continue;
      const x = Math.round(b.x), y = Math.round(b.y - b.height);
      ctx.fillStyle = 'rgba(20,22,52,0.2)';
      ctx.fillRect(x + 20, Math.round(b.y), 5, 2);
      const up = Math.sin(b.phase) > 0;
      ctx.fillStyle = '#3b3550';
      ctx.fillRect(x - 1, y + 1, 3, 2);
      ctx.fillStyle = '#f7f5f0';
      ctx.fillRect(x - 1, y, 3, 2);
      if (up) { ctx.fillRect(x - 3, y - 2, 2, 1); ctx.fillRect(x - 2, y - 1, 1, 1); ctx.fillRect(x + 2, y - 2, 2, 1); ctx.fillRect(x + 2, y - 1, 1, 1); } else { ctx.fillRect(x - 4, y + 1, 3, 1); ctx.fillRect(x + 2, y + 1, 3, 1); }
      ctx.fillStyle = '#f0a63a';
      ctx.fillRect(x + (b.vx > 0 ? 2 : -2), y, 1, 1);
    }
  }

  /** Glühwürmchen (nach der Nachtabdunklung, additiv). */
  drawFireflies(ctx: CanvasRenderingContext2D, night: number): void {
    if (night < 0.5) return;
    for (const f of this.flutter) {
      if (f.x === 0) continue;
      for (let k = 0; k < 3; k++) {
        const pulse = Math.sin(f.phase * 1.9 + k * 2.4);
        if (pulse < 0) continue;
        const x = Math.round(f.ox + Math.sin(f.phase * 0.7 + k * 2) * (14 + k * 8)), y = Math.round(f.oy + Math.cos(f.phase * 0.9 + k * 3) * (6 + k * 4));
        ctx.globalAlpha = pulse * night * 0.28;
        ctx.fillStyle = '#c8ff7a';
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.globalAlpha = pulse * night;
        ctx.fillStyle = '#f0ffb0';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── Wolken und Nebel ──

  private cloud(index: number): HTMLCanvasElement {
    let c = this.clouds[index];
    if (!c) {
      const w = 220, h = 110;
      const px = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const ex = (x / w) * 2 - 1, ey = (y / h) * 2 - 1;
        const n = smoothNoise(x / 26, y / 13, 70 + index) * 0.65 + smoothNoise(x / 9, y / 5, 80 + index) * 0.35;
        const v = 1.05 - Math.hypot(ex, ey) + (n - 0.5) * 1.15;
        const a = v > 0.42 ? 1 : v > 0.3 ? ((x + y) & 1 ? 1 : 0.35) : v > 0.2 ? ((x + y * 2) & 3 ? 0 : 0.6) : 0;
        px.set([28, 34, 78, a * 40], (y * w + x) * 4);
      }
      c = this.clouds[index] = pixelsToCanvas(px, w, h);
    }
    return c;
  }

  drawClouds(ctx: CanvasRenderingContext2D, strength: number): void {
    if (strength <= 0.02) return;
    ctx.globalAlpha = strength;
    for (let i = 0; i < 4; i++) {
      const span = WORLD.width + 300;
      const x = ((this.time * (5 + i * 0.8) + i * 430) % span) + WORLD.x - 260;
      ctx.drawImage(this.cloud(i % 3), Math.round(x), 20 + ((i * 197) % 460));
    }
    ctx.globalAlpha = 1;
  }

  drawMist(ctx: CanvasRenderingContext2D, age: number, left: number, top: number, right: number, bottom: number): void {
    if (!this.wisp) {
      const w = 120, h = 34;
      const px = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = 1 - Math.hypot((x / w) * 2 - 1, (y / h) * 2 - 1) + (smoothNoise(x / 14, y / 5, 9) - 0.5) * 0.9;
        const a = v > 0.55 ? 70 : v > 0.36 ? 46 : v > 0.2 && (x + y) & 1 ? 30 : 0;
        px.set([214, 230, 236, a], (y * w + x) * 4);
      }
      this.wisp = pixelsToCanvas(px, w, h);
    }
    for (let i = 0; i < 26; i++) {
      const x = ((((i * 211 + this.time * (3 + (i % 5))) % 1300) + 1300) % 1300) - 650;
      const y = ((i * 137) % 760) - 60 + Math.sin(this.time * 0.13 + i) * 8;
      if (x > right || x + 120 < left || y > bottom || y + 34 < top) continue;
      const wx = x + 60, wy = y + 17;
      const fade = veil(borderDistance(age, (wx / 16 + wy / 8) / 2, (wy / 8 - wx / 16) / 2) - 0.6);
      if (fade < 0.05) continue;
      ctx.globalAlpha = Math.min(0.9, fade * 1.7);
      ctx.drawImage(this.wisp, Math.round(x), Math.round(y));
    }
    ctx.globalAlpha = 1;
  }
}
