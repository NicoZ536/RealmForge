/**
 * Gestensteuerung über Pointer Events: Tippen (auch mehrere Finger gleichzeitig), Schieben, Zoomen, Ziehen eines Objekts.
 * Alle Koordinaten sind CSS-Pixel relativ zum Canvas.
 */
export interface GestureHandlers {
  /** Erster Finger liegt auf: Trägheit stoppen. Liefert true, wenn ein Objekt gegriffen wird. */
  press(x: number, y: number): boolean;
  tap(x: number, y: number): void;
  pan(dx: number, dy: number): void;
  /** Schieben beendet; Geschwindigkeit in CSS-Pixeln pro Sekunde. */
  fling(vx: number, vy: number): void;
  drag(x: number, y: number): void;
  dragEnd(): void;
  pinch(midX: number, midY: number, factor: number, dx: number, dy: number): void;
  pinchEnd(): void;
}

const TAP_DISTANCE = 10;
const TAP_TIME = 350;

interface Finger { x0: number; y0: number; x: number; y: number; at: number; moved: boolean }
type Mode = 'none' | 'pan' | 'drag' | 'pinch';

export class GestureInput {
  private readonly fingers = new Map<number, Finger>();
  private mode: Mode = 'none';
  private grabbed = false;
  private distance = 0;
  private midX = 0;
  private midY = 0;
  private readonly trail: { x: number; y: number; at: number }[] = [];
  private readonly abort = new AbortController();

  constructor(private readonly target: HTMLElement, private readonly on: GestureHandlers) {
    const { signal } = this.abort;
    const active = { passive: false, signal } as const;
    target.style.touchAction = 'none';
    target.style.userSelect = 'none';
    target.style.setProperty('-webkit-user-select', 'none');
    target.style.setProperty('-webkit-touch-callout', 'none');
    target.style.setProperty('-webkit-tap-highlight-color', 'transparent');
    target.addEventListener('pointerdown', this.down, active);
    target.addEventListener('pointermove', this.move, active);
    target.addEventListener('pointerup', this.up, active);
    target.addEventListener('pointercancel', this.cancel, active);
    target.addEventListener('wheel', this.wheel, active);
    // iOS: Lupe, Doppeltipp-Zoom, Kontextmenü und Browser-Gesten unterbinden.
    for (const type of ['contextmenu', 'selectstart', 'touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'dblclick'] as const) {
      target.addEventListener(type, prevent, active);
    }
  }

  get touching(): boolean { return this.fingers.size > 0; }

  destroy(): void {
    this.abort.abort();
    this.fingers.clear();
  }

  private point(e: MouseEvent): { x: number; y: number } {
    const r = this.target.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly down = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { this.target.setPointerCapture(e.pointerId); } catch { /* Zeiger bereits beendet */ }
    const { x, y } = this.point(e);
    this.fingers.set(e.pointerId, { x0: x, y0: y, x, y, at: e.timeStamp, moved: false });
    if (this.fingers.size === 1) {
      this.mode = 'none';
      this.trail.length = 0;
      this.grabbed = this.on.press(x, y);
    } else if (this.mode === 'none') {
      this.measure();
    }
  };

  private readonly move = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    const { x, y } = this.point(e);
    const dx = x - f.x, dy = y - f.y;
    f.x = x;
    f.y = y;
    if (!f.moved && Math.hypot(x - f.x0, y - f.y0) >= TAP_DISTANCE) {
      f.moved = true;
      if (this.fingers.size >= 2 && this.mode !== 'drag') {
        this.mode = 'pinch';
        this.measure();
        return;
      }
      if (this.mode === 'none') {
        this.mode = this.grabbed ? 'drag' : 'pan';
        this.trail.length = 0;
        if (this.mode === 'pan') return this.on.pan(x - f.x0, y - f.y0);
      }
    }
    if (this.mode === 'pinch') {
      const { distance, midX, midY } = this;
      this.measure();
      if (distance > 0) this.on.pinch(this.midX, this.midY, this.distance / distance, this.midX - midX, this.midY - midY);
    } else if (this.mode === 'drag') {
      this.on.drag(x, y);
    } else if (this.mode === 'pan' && f.moved) {
      this.on.pan(dx, dy);
      this.trail.push({ x, y, at: e.timeStamp });
      if (this.trail.length > 8) this.trail.shift();
    }
  };

  private readonly up = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    this.fingers.delete(e.pointerId);
    if (!f.moved && e.timeStamp - f.at < TAP_TIME && this.mode !== 'pinch' && this.mode !== 'drag') this.on.tap(f.x, f.y);
    this.finish(e.timeStamp);
  };

  private readonly cancel = (e: PointerEvent): void => {
    if (this.fingers.delete(e.pointerId)) this.finish(e.timeStamp);
  };

  private finish(now: number): void {
    if (this.mode === 'pinch') {
      if (this.fingers.size >= 2) return this.measure();
      if (this.fingers.size === 1) {
        // Ein Finger bleibt liegen: nahtlos weiterschieben.
        this.on.pinchEnd();
        this.mode = 'pan';
        this.trail.length = 0;
        for (const f of this.fingers.values()) f.moved = true;
        return;
      }
      this.on.pinchEnd();
    } else if (this.fingers.size > 0) {
      return;
    } else if (this.mode === 'drag') {
      this.on.dragEnd();
    } else if (this.mode === 'pan') {
      const recent = this.trail.filter((p) => now - p.at < 100);
      const a = recent[0], b = recent[recent.length - 1];
      const dt = a && b ? (b.at - a.at) / 1000 : 0;
      this.on.fling(a && b && dt > 0.012 ? (b.x - a.x) / dt : 0, a && b && dt > 0.012 ? (b.y - a.y) / dt : 0);
    }
    this.mode = 'none';
  }

  private measure(): void {
    const [a, b] = [...this.fingers.values()];
    if (!a || !b) return;
    this.distance = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
    this.midX = (a.x + b.x) / 2;
    this.midY = (a.y + b.y) / 2;
  }

  private readonly wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const { x, y } = this.point(e);
    this.on.pinch(x, y, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), 0, 0);
    this.on.pinchEnd();
  };
}

function prevent(e: Event): void {
  if (e.cancelable) e.preventDefault();
}
