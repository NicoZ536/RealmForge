/** Kamera der Dorfansicht. Weltpixel ↔ CSS-Pixel, Trägheit, Grenzen und Einrasten auf ganze Gerätepixel. */
import { MAP } from '../../game/data/balance';
import { WORLD } from '../terrain';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
const CENTER_Y = MAP.center * 16;

export class Camera {
  /** Weltpixel in der Bildmitte. */
  x = 0;
  y = CENTER_Y;
  /** CSS-Pixel je Kunstpixel. */
  zoom = 2;
  width = 1;
  height = 1;
  dpr = 1;
  /** Von der Bedienoberfläche verdeckte Ränder (CSS-Pixel). */
  insetTop = 0;
  insetBottom = 0;
  private vx = 0;
  private vy = 0;
  private goal: { x: number; y: number; zoom: number } | null = null;
  private pinching = false;
  private radius = 7;

  get moving(): boolean { return this.goal !== null || this.vx !== 0 || this.vy !== 0 || this.pinching || this.zoom !== this.snapped(); }

  setTerritory(age: number): void { this.radius = MAP.territory[age] ?? 7; }

  toWorldX(sx: number): number { return this.x + (sx - this.width / 2) / this.zoom; }
  toWorldY(sy: number): number { return this.y + (sy - this.height / 2) / this.zoom; }
  toScreenX(wx: number): number { return (wx - this.x) * this.zoom + this.width / 2; }
  toScreenY(wy: number): number { return (wy - this.y) * this.zoom + this.height / 2; }

  stop(): void {
    this.vx = this.vy = 0;
    this.goal = null;
  }

  pan(dx: number, dy: number): void {
    this.goal = null;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  fling(vx: number, vy: number): void {
    const cap = 2600;
    this.vx = Math.max(-cap, Math.min(cap, vx));
    this.vy = Math.max(-cap, Math.min(cap, vy));
    if (Math.hypot(this.vx, this.vy) < 60) this.vx = this.vy = 0;
  }

  /** Zoomt so, dass der Weltpunkt unter (sx, sy) stehen bleibt. */
  pinch(sx: number, sy: number, factor: number, dx: number, dy: number): void {
    this.goal = null;
    this.pinching = true;
    const wx = this.toWorldX(sx - dx), wy = this.toWorldY(sy - dy);
    this.zoom = Math.max(MIN_ZOOM * 0.92, Math.min(MAX_ZOOM * 1.06, this.zoom * factor));
    this.x = wx - (sx - this.width / 2) / this.zoom;
    this.y = wy - (sy - this.height / 2) / this.zoom;
    this.clamp();
  }

  pinchEnd(): void { this.pinching = false; }

  focus(wx: number, wy: number, zoom = this.zoom): void {
    const z = this.snap(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)));
    this.vx = this.vy = 0;
    // Bildmitte des freien Bereichs zwischen den verdeckten Rändern.
    this.goal = { x: wx, y: wy + (this.insetBottom - this.insetTop) / 2 / z, zoom: z };
  }

  /** Sofort ohne Fahrt ans Ziel. */
  jump(): void {
    if (!this.goal) return;
    ({ x: this.x, y: this.y, zoom: this.zoom } = this.goal);
    this.goal = null;
    this.clamp();
  }

  private snap(zoom: number): number { return Math.max(1, Math.round(zoom * this.dpr)) / this.dpr; }
  private snapped(): number { return this.snap(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom))); }

  update(dt: number, touching: boolean): void {
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 8);
      this.zoom += (this.goal.zoom - this.zoom) * k;
      this.x += (this.goal.x - this.x) * k;
      this.y += (this.goal.y - this.y) * k;
      const px = this.x, py = this.y;
      this.clamp();
      const blocked = Math.abs(px - this.x) + Math.abs(py - this.y) > 0.01;
      const near = Math.hypot(this.goal.x - this.x, this.goal.y - this.y) * this.zoom < 0.5 || blocked;
      if (near && Math.abs(this.goal.zoom - this.zoom) < 0.01) {
        this.zoom = this.goal.zoom;
        this.goal = null;
      }
      return;
    }
    if (this.vx !== 0 || this.vy !== 0) {
      const bx = this.x, by = this.y;
      this.x -= (this.vx * dt) / this.zoom;
      this.y -= (this.vy * dt) / this.zoom;
      this.clamp();
      if (this.x === bx) this.vx = 0;
      if (this.y === by) this.vy = 0;
      const drag = Math.exp(-dt * 3.6);
      this.vx *= drag;
      this.vy *= drag;
      if (Math.hypot(this.vx, this.vy) < 14) this.vx = this.vy = 0;
    }
    if (!touching && !this.pinching) {
      const target = this.snapped();
      if (this.zoom !== target) {
        this.zoom += (target - this.zoom) * (1 - Math.exp(-dt * 16));
        if (Math.abs(this.zoom - target) < 0.004) this.zoom = target;
      }
    }
  }

  clamp(): void {
    // Die Bildmitte bleibt über dem eigenen Gebiet (plus Rand); das Weltbild wird nie verlassen.
    const rx = this.radius * 16 * 0.95 + 30, ry = this.radius * 8 * 1.45 + 30;
    const shift = (this.insetBottom - this.insetTop) / 2 / this.zoom;
    this.x = Math.max(-rx, Math.min(rx, this.x));
    this.y = Math.max(CENTER_Y - ry + Math.min(0, shift), Math.min(CENTER_Y + ry + Math.max(0, shift), this.y));
    const hw = this.width / 2 / this.zoom, hh = this.height / 2 / this.zoom;
    const x0 = WORLD.x + hw, x1 = WORLD.x + WORLD.width - hw, y0 = WORLD.y + hh, y1 = WORLD.y + WORLD.height - hh;
    this.x = x0 > x1 ? WORLD.x + WORLD.width / 2 : Math.max(x0, Math.min(x1, this.x));
    this.y = y0 > y1 ? WORLD.y + WORLD.height / 2 : Math.max(y0, Math.min(y1, this.y));
  }
}
