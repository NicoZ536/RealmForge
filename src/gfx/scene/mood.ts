/**
 * Stimmung über dem Dorf: Was im Reich gerade geschieht, sieht man ihm an. Jede Stimmung blendet weich ein und aus.
 *   storm    Regen und dunkles Licht        drought  warmes, staubiges Licht
 *   harvest  Stroh wirbelt über den Höfen   festival Wimpelketten und Konfetti am Rathaus
 *   raid     Rauchsäulen jenseits der Grenze
 */
import { MAP } from '../../game/data/balance';
import type { Particles } from '../particles';
import { HALF_H, HALF_W } from '../raster';
import { hash2 } from './grid';

export const MOODS = ['storm', 'drought', 'harvest', 'festival', 'raid'] as const;
export type MoodId = (typeof MOODS)[number];
export type SceneMood = Partial<Record<MoodId, boolean>>;

/** Lichtfarbe (multipliziert) je Stimmung bei voller Stärke. */
const TINT: Partial<Record<MoodId, readonly [number, number, number]>> = {
  storm: [160, 176, 206], drought: [255, 226, 176], harvest: [255, 244, 214], raid: [240, 220, 212],
};
/** Dauer der Überblendung in Sekunden. */
const FADE = 2.5;
/** Höhe der Festmasten in Kunstpixeln. */
const MAST = 26;
const FLAGS = ['#e4572e', '#f2c14e', '#5fa8d3', '#7cc36a', '#c79bf2', '#f7f0dc'] as const;
/** Richtungen der Rauchsäulen, bevorzugt hinter dem Dorf; in Kacheln von der Mitte gesehen. */
const FIRES: readonly (readonly [number, number])[] = [[-0.5, -1], [-1, -0.35], [0.45, -1]];

export interface Yard { wx: number; wy: number; w: number; d: number }

export class MoodLayer {
  private readonly level: Record<MoodId, number> = { storm: 0, drought: 0, harvest: 0, festival: 0, raid: 0 };
  private readonly wait: Record<MoodId, number> = { storm: 0, drought: 0, harvest: 0, festival: 0, raid: 0 };
  private wanted: SceneMood = {};
  private time = 0;

  constructor(private readonly particles: Particles) {}

  set(mood: SceneMood): void { this.wanted = mood; }
  strength(id: MoodId): number { return this.level[id]; }

  /** `farms` und `hall` sind sichtbare Höfe bzw. das Rathaus in Weltpixeln. */
  update(dt: number, calm: boolean, age: number, farms: readonly Yard[], hall: Yard | null, bounds: { left: number; right: number; top: number; bottom: number }): void {
    this.time += calm ? 0 : dt;
    for (const id of MOODS) {
      const goal = this.wanted[id] ? 1 : 0, step = dt / FADE;
      this.level[id] = calm ? goal : this.level[id] < goal ? Math.min(goal, this.level[id] + step) : Math.max(goal, this.level[id] - step);
    }
    // Bei „Weniger Bewegung“ bleiben Licht, Wimpel und – sparsam – der Rauch als Warnung.
    if (this.due('raid', dt, calm ? 0.8 : 0.26)) this.smoke(age);
    if (calm) return;
    if (this.due('storm', dt, 0.05)) {
      const x = bounds.left + Math.random() * (bounds.right - bounds.left), y = bounds.top + Math.random() * (bounds.bottom - bounds.top);
      this.particles.emit('drop', x, y, 0, 0.6);
    }
    if (this.due('drought', dt, 0.35)) {
      this.particles.emit('dust', bounds.left + Math.random() * (bounds.right - bounds.left), bounds.top + Math.random() * (bounds.bottom - bounds.top), 3, 0.7);
    }
    if (farms.length > 0 && this.due('harvest', dt, 0.7 / Math.min(4, farms.length))) {
      const f = farms[Math.floor(Math.random() * farms.length)]!;
      const u = Math.random() * f.w, t = Math.random() * f.d;
      for (let i = 0; i < 3; i++) this.particles.emit('straw', f.wx + (u - t) * HALF_W, f.wy + (u + t) * HALF_H, 6, 0.6);
    }
    if (hall && this.due('festival', dt, 0.45)) {
      // Handvoll um Handvoll, mal links, mal rechts vor dem Haus geworfen.
      const x = hall.wx + (Math.random() - 0.5) * (hall.w + hall.d) * HALF_W, y = hall.wy + (hall.w + hall.d) * HALF_H * 0.8;
      for (let i = 0; i < 9; i++) this.particles.emit('confetti', x, y, 14, 0.7);
    }
  }

  private due(id: MoodId, dt: number, every: number): boolean {
    if (this.level[id] < 0.5) return false;
    this.wait[id] -= dt;
    if (this.wait[id] > 0) return false;
    this.wait[id] = every * (0.7 + Math.random() * 0.6);
    return true;
  }

  private smoke(age: number): void {
    const r = (MAP.territory[age] ?? 7) + 2.5;
    for (const [dx, dy] of FIRES) {
      const k = r / Math.cbrt(Math.abs(dx) ** 3 + Math.abs(dy) ** 3), x = MAP.center + dx * k, y = MAP.center + dy * k;
      for (let i = 0; i < 3; i++) this.particles.emit('soot', (x - y) * HALF_W + (Math.random() - 0.5) * 10, (x + y) * HALF_H, 4);
      if (Math.random() < 0.5) this.particles.emit('spark', (x - y) * HALF_W, (x + y) * HALF_H, 3, 0.6);
    }
  }

  /** Mischfarbe aller Stimmungen; null, wenn keine wirkt. */
  tint(): string | null {
    let r = 1, g = 1, b = 1;
    for (const id of MOODS) {
      const c = TINT[id], k = this.level[id];
      if (!c || k <= 0) continue;
      r *= 1 - (1 - c[0] / 255) * k;
      g *= 1 - (1 - c[1] / 255) * k;
      b *= 1 - (1 - c[2] / 255) * k;
    }
    return r > 0.998 && g > 0.998 && b > 0.998 ? null : `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
  }

  /** Schräge Regenstriche; ortsfest in der Welt, damit sie beim Schieben nicht mitwandern. */
  drawRain(ctx: CanvasRenderingContext2D, left: number, top: number, w: number, h: number): void {
    const k = this.level.storm;
    if (k <= 0 || this.time === 0) return;
    const count = Math.min(170, Math.round((w * h) / 620) * k);
    ctx.fillStyle = '#d6ecfa';
    for (let i = 0; i < count; i++) {
      const speed = 260 + hash2(i, 3, 7) * 120, lane = hash2(i, 1, 7) * w, start = hash2(i, 2, 7) * h;
      const fall = start + this.time * speed - top;
      const y = ((fall % h) + h) % h, x = (((lane - left - Math.floor(fall / h) * 37 - y * 0.25) % w) + w) % w;
      ctx.globalAlpha = 0.3 + hash2(i, 4, 7) * 0.3;
      const long = 4 + (i % 4);
      ctx.fillRect(Math.round(left + x), Math.round(top + y), 1, long);
      ctx.fillRect(Math.round(left + x) - 1, Math.round(top + y) + long, 1, long);
    }
    ctx.globalAlpha = 1;
  }

  /** Wimpelketten zwischen drei Masten entlang der beiden vorderen Seiten des Rathauses. */
  drawPennants(ctx: CanvasRenderingContext2D, hall: Yard): void {
    const k = this.level.festival;
    if (k <= 0) return;
    ctx.globalAlpha = k;
    const masts = [
      [hall.wx - hall.d * HALF_W + 2, hall.wy + hall.d * HALF_H],
      [hall.wx + (hall.w - hall.d) * HALF_W, hall.wy + (hall.w + hall.d) * HALF_H - 2],
      [hall.wx + hall.w * HALF_W - 3, hall.wy + hall.w * HALF_H],
    ] as const;
    for (let side = 0; side < 2; side++) {
      const [ax, ay] = masts[side]!, [bx, by] = masts[side + 1]!, steps = bx - ax;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, px = ax + i, slack = Math.sin(t * Math.PI);
        const sway = this.time === 0 ? 0 : Math.sin(this.time * 2.4 + i * 0.12 + side) * 1.2 * slack;
        const py = Math.round(ay + (by - ay) * t - MAST + 2 + slack * 7 + sway), at = i % 6;
        ctx.fillStyle = '#3a2418';
        ctx.fillRect(px, py, 1, 1);
        if (at === 5 || i < 2 || i > steps - 2) continue;
        ctx.fillStyle = FLAGS[(Math.floor(i / 6) + side * 3) % FLAGS.length]!;
        ctx.fillRect(px, py + 1, 1, at === 0 || at === 4 ? 2 : at === 2 ? 6 : 4);
      }
    }
    for (const [x, y] of masts) {
      ctx.fillStyle = '#5c3a24';
      ctx.fillRect(x, y - MAST, 2, MAST + 1);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(x, y - MAST - 2, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}
