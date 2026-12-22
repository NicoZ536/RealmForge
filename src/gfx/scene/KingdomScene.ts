/**
 * Lebendige Dorfansicht (Canvas 2D, isometrische Pixel-Art) – frameworkfrei.
 *
 *   const scene = new KingdomScene(canvas, {
 *     getState: () => state,
 *     onTapBuilding: (uid) => …,                 // fertiges Gebäude (auch während eines Ausbaus)
 *     onTapConstruction: (uid) => …,             // optional: Baustelle eines Neubaus; sonst onTapBuilding
 *     onGather: (id, x, y) => …,                 // Baum/Fels/Beeren/Lehm/Truhe/Flachs angetippt, jeder Fingertipp zählt
 *     onTapEmpty: (tile) => …,                   // freie Kachel {x, y}
 *     onPlacementChange: (placement) => …,       // optional: Bauvorschau bewegt oder Gültigkeit geändert
 *     onTapWonder: (id) => …,                    // optional: Weltwunder, das am Rand des Reichs als Kulisse steht
 *     onReady: () => …,                          // optional: das erste vollständige Bild steht; bis dahin bleibt die Fläche leer
 *     reducedMotion: () => boolean, dayNight: () => boolean, showGrid: () => boolean,
 *   });
 *   scene.start(); scene.stop(); scene.destroy();
 *   scene.resize();                              // Größe folgt automatisch per ResizeObserver, manuell möglich
 *   scene.setInsets({ top, bottom });            // von der Oberfläche verdeckte Ränder; wirkt auf focus*
 *   scene.focusTile(x, y, zoom?, instant?); scene.focusBuilding(uid, zoom?);
 *   scene.setSelected(uid | null);
 *   scene.beginPlacement({ type, rot, x, y, uid? }); scene.updatePlacement({ x?, y?, rot? });
 *   scene.getPlacement();                        // { type, x, y, rot, uid, ok, error, bonus } | null
 *   scene.endPlacement();
 *   scene.spawnFloat('+3 Holz', { x, y }, 'gain');   // 'gain' | 'crit' | 'gold' | 'info' | 'error'
 *   scene.burst('coins', { x, y } | uid);        // BurstKind aus gfx/particles.ts
 *   scene.screenOf(uid);                         // Mittelpunkt eines Gebäudes in CSS-Pixeln | null
 *   scene.setTimeOfDay(0..1 | null);             // feste Tageszeit, null = automatischer Lauf
 *   scene.setMood({ storm: true, … });           // Stimmungen aus scene/mood.ts, blenden weich über
 *   scene.setQuiet(true);                        // von Blatt oder Dialog verdeckt: nur noch wenige Bilder je Sekunde
 *   scene.stats                                  // { frame, fps, draws } für Messungen
 *
 * Alle Bildschirmkoordinaten sind CSS-Pixel relativ zum Canvas. Der Spielzustand wird nur gelesen;
 * Neubauten, Ausbauten, Rodungen und Zeitalterwechsel erkennt die Szene selbst.
 * Gezeichnet wird in einen Puffer mit 1 Pixel je Kunstpixel, der am Ende einmal scharf hochskaliert wird.
 */
import { MAP } from '../../game/data/balance';
import { BUILDING_MAP } from '../../game/data/buildings';
import { adjacencyBonus, derived, footprint } from '../../game/engine/derived';
import { slotsOf } from '../../game/engine/staffing';
import { inTerritory, terrainAt } from '../../game/engine/world';
import { checkPlacement, constructionQueue, upgradeBlocker, type PlacementCheck } from '../../game/systems/buildings';
import { siteWonder } from '../../game/systems/wonders';
import type { Building, BuildingTypeId, GameState, GatherId, Rotation, WonderId } from '../../game/types';
import { modelFor, visualTier } from '../models/index';
import type { Anchor, BuildingModel, Tier } from '../models/types';
import { Particles, type BurstKind } from '../particles';
import { HALF_H, HALF_W, tileToWorld, worldToTile, type Raster } from '../raster';
import { SpriteStore, context, createCanvas, outlineOf, pixelsToCanvas, type Sprite } from '../sprites';
import { CHUNK, TerrainPainter, WATER_CELL, WATER_FRAMES, WORLD, veilRaster } from '../terrain';
import { TILE } from '../voxel';
import { BAR_WIDTH, bubble, drawBar, levelPill, type Badge, type BadgeIcon } from './badges';
import { Camera } from './camera';
import { DAY_LENGTH, lightAt } from './daylight';
import { T, gridIndex } from './grid';
import { GestureInput } from './input';
import { Life, type Walker } from './life';
import { MONUMENT_SIZE, monumentTiles, monumentsOf, type Monument } from './monuments';
import { MoodLayer, type SceneMood, type Yard } from './mood';
import { MOUNTAIN_MAX } from './mountains';
import type { Prop } from './props';

export interface ScreenPoint { x: number; y: number }
export interface Tile { x: number; y: number }
export type FloatStyle = 'gain' | 'crit' | 'gold' | 'info' | 'error';
export interface PlacementRequest { type: BuildingTypeId; rot: Rotation; x: number; y: number; /** Beim Versetzen: das bestehende Gebäude. */ uid?: number }
export interface Placement { type: BuildingTypeId; x: number; y: number; rot: Rotation; uid: number | null; ok: boolean; error: string | null; /** Nachbarschaftsbonus an dieser Stelle (0,1 = +10 %). */ bonus: number }

export interface SceneOptions {
  getState: () => GameState;
  onTapBuilding: (uid: number) => void;
  onTapConstruction?: (uid: number) => void;
  onGather: (id: GatherId, screenX: number, screenY: number) => void;
  onTapEmpty: (tile: Tile) => void;
  onPlacementChange?: (placement: Placement) => void;
  onTapWonder?: (id: WonderId) => void;
  onReady?: () => void;
  reducedMotion?: () => boolean;
  dayNight?: () => boolean;
  showGrid?: () => boolean;
}

/** Laufende Darstellung eines Gebäudes. */
interface View {
  b: Building;
  uid: number;
  type: BuildingTypeId;
  model: BuildingModel;
  /** Grundfläche nach Drehung und Weltposition der oberen Rautenspitze. */
  w: number;
  d: number;
  wx: number;
  wy: number;
  level: number;
  sprite: Sprite | null;
  /** Ruhebild bewegter Gebäude: Grundlage der Leuchtebene, die so nicht mit jedem Bewegungsbild neu entsteht. */
  still: Sprite | null;
  /** Weltwunder ohne eigenes Gebäude: reine Kulisse. */
  monument: Monument | null;
  popAt: number;
  icon: BadgeIcon | null;
  tone: 'warn' | 'info' | 'work';
  mark: 'up' | 'star' | null;
  waiting: boolean;
  smoke: Anchor[];
  sparks: Anchor[];
  sparkle: Anchor[];
  anchorTier: number;
  emitIn: number;
  /** Lage der Zustandsblase in CSS-Pixeln (Treffertest). */
  bx: number;
  by: number;
  bw: number;
}

/** Wohnhäuser gleicher Art unterscheiden sich in Dach-, Wand- und Ladenfarben. */
const houseVariant = (b: { type: BuildingTypeId; uid: number }): number => (BUILDING_MAP[b.type].category === 'housing' ? b.uid % 3 : 0);

/** Tiefensortierter Bildteil: senkrechter Gebäudestreifen, Naturobjekt oder Felskachel. */
interface Item {
  key: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  view: View | null;
  strip: number;
  prop: Prop | null;
  dx: number;
  dy: number;
  sprite: Sprite | null;
  wobble: number;
}

interface Float { text: string; x: number; y: number; at: number; style: FloatStyle; drift: number }

const FLOAT_STYLE: Record<FloatStyle, { color: string; size: number; time: number }> = {
  gain: { color: '#ffffff', size: 19, time: 0.95 },
  crit: { color: '#ffd75e', size: 27, time: 1.25 },
  gold: { color: '#ffd75e', size: 20, time: 1.05 },
  info: { color: '#d8ecff', size: 16, time: 1.6 },
  error: { color: '#ff9d8f', size: 16, time: 1.6 },
};
const NO_YARD: ReadonlySet<BuildingTypeId> = new Set<BuildingTypeId>(['d_tree', 'd_flowers', 'd_bench', 'd_lantern', 'd_garden', 'd_banner']);
const GATHER_HEIGHT: Record<GatherId, number> = { wood: 22, stone: 7, food: 7, gold: 9, clay: 6, fiber: 6 };
const BACKDROP = '#8fb3ab';
const WATER_SLOTS = 120;
/** Mindestabstand zweier Bilder in ms: in Ruhe rund 30, hinter Blättern und Dialogen rund 8 je Sekunde. */
const REST_MS = 30, QUIET_MS = 120;
/** Rechenzeit je Bild, solange das erste noch entsteht, und Höchstwartezeit darauf. */
const FIRST_BUDGET_MS = 26, FIRST_LIMIT_MS = 6000;
/** Überstand der Leuchtebene über das Bild hinaus: So viel lässt sich schieben, ohne sie neu aufzubauen. */
const GLOW_MARGIN = 48;

/** Vor dem Imperium gibt es keine Weltwunder. */
const WONDER_AGE = BUILDING_MAP.wonder.age;
/** Gedachtes Gebäude unter einem Weltwunder der Kulisse. */
const STANDING: Building = {
  uid: 0, type: 'wonder', level: 1, x: 0, y: 0, rot: 0, region: null, workers: 0, priority: 1, paused: false, status: 'idle', buildLeft: 0, buildTotal: 0, buildSeq: 0,
  paid: null, recipe: null, progress: 0, running: false, queue: [], cheerUntil: 0, cheerReadyAt: 0,
};

export class KingdomScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly store = new SpriteStore();
  private readonly particles = new Particles();
  private readonly life = new Life(this.store);
  private readonly camera = new Camera();
  private readonly mood = new MoodLayer(this.particles);
  private readonly input: GestureInput;
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;

  /** Kunstpixel-Puffer und Leuchtebene. */
  private readonly buffer = createCanvas(1, 1);
  private art = context(this.buffer, { alpha: false });
  private readonly glowBuffer = createCanvas(1, 1);
  private glow = context(this.glowBuffer);
  private readonly ground = createCanvas(WORLD.width, WORLD.height);
  private readonly groundCtx = context(this.ground);

  private painter: TerrainPainter | null = null;
  private readonly waterAtlas = createCanvas(WATER_CELL * WATER_FRAMES, WATER_CELL * WATER_SLOTS);
  private readonly waterCtx = context(this.waterAtlas);
  private readonly waterSlots = new Map<number, number>();
  private waterNext = 0;

  private known: GameState | null = null;
  private seed = NaN;
  private hash = NaN;
  private hiddenUid = -1;
  private readonly views = new Map<number, View>();
  private items: Item[] = [];
  private monuments: Monument[] = [];
  /** Ausschnitt und Bestandteile der fertigen Leuchtebene; `parts` in Zeichenreihenfolge. */
  private readonly glowState = { x: 0, y: 0, w: 0, h: 0, lit: false, parts: [] as (Sprite | null)[] };
  private territory: Path2D | null = null;
  private gridPattern: CanvasPattern | null = null;
  private readonly halos = new Map<number, HTMLCanvasElement>();
  private readonly diamonds = new Map<string, HTMLCanvasElement>();
  private readonly drawnWalkers: Walker[] = [];

  private running = false;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private frames = 0;
  private touchedAt = 0;
  private dayTime = 0.14;
  private fixedTime: number | null = null;
  private selected: number | null = null;
  private placement: Placement | null = null;
  private check: PlacementCheck | null = null;
  private grab: { dx: number; dy: number; x: number; y: number } | null = null;
  private floats: Float[] = [];
  private warm = false;
  private warmSince = 0;
  private quiet = false;
  readonly stats = { frame: 0, fps: 0, draws: 0, worst: 0, /** Neuaufbauten der Leuchtebene. */ glows: 0 };

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: SceneOptions) {
    this.ctx = context(canvas, { alpha: false });
    this.input = new GestureInput(canvas, {
      press: (x, y) => this.onPress(x, y),
      tap: (x, y) => this.onTap(x, y),
      pan: (dx, dy) => this.camera.pan(dx, dy),
      fling: (vx, vy) => { if (!this.calm) this.camera.fling(vx, vy); },
      drag: (x, y) => { if (this.grab) { this.grab.x = x; this.grab.y = y; this.dragGhost(); } },
      dragEnd: () => { this.grab = null; },
      pinch: (x, y, factor, dx, dy) => { this.touchedAt = this.clock; this.camera.pinch(x, y, factor, dx, dy); },
      pinchEnd: () => this.camera.pinchEnd(),
    });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.pause() : this.resume()), { signal: this.abort.signal });
    this.resize();
    this.center();
  }

  /** Blick auf das Rathaus in der Mitte des Landes. */
  private center(): void {
    this.camera.focus(0, MAP.center * TILE + 8, 2);
    this.camera.jump();
  }

  // ───────────────────────────── Öffentliche Steuerung ─────────────────────────────

  start(): void {
    if (this.running) return;
    this.running = true;
    this.resume();
  }

  stop(): void {
    this.running = false;
    this.pause();
  }

  destroy(): void {
    this.stop();
    this.abort.abort();
    this.input.destroy();
    this.observer.disconnect();
    this.store.destroy();
    for (const c of [this.ground, this.buffer, this.glowBuffer, this.waterAtlas]) c.width = c.height = 0;
  }

  resize(): void {
    const width = Math.max(1, this.canvas.clientWidth), height = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cam = this.camera;
    if (cam.width === width && cam.height === height && cam.dpr === dpr) return;
    cam.width = width;
    cam.height = height;
    cam.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.imageSmoothingEnabled = false;
    // Puffer für die kleinste Zoomstufe (inklusive Überschwingen beim Zoomen).
    for (const c of [this.buffer, this.glowBuffer]) {
      c.width = Math.ceil(width / 0.92) + 8;
      c.height = Math.ceil(height / 0.92) + 8;
    }
    this.art.imageSmoothingEnabled = this.glow.imageSmoothingEnabled = false;
    this.glowState.w = 0;
    cam.clamp();
    if (this.raf) this.render(0);
  }

  setInsets(insets: { top?: number; bottom?: number }): void {
    this.camera.insetTop = insets.top ?? this.camera.insetTop;
    this.camera.insetBottom = insets.bottom ?? this.camera.insetBottom;
  }

  focusTile(x: number, y: number, zoom?: number, instant = false): void {
    this.camera.setTerritory(this.options.getState().age);
    this.camera.focus((x - y) * HALF_W, (x + y + 1) * HALF_H, zoom);
    this.touchedAt = this.clock;
    if (instant || this.calm) this.camera.jump();
  }

  focusBuilding(uid: number, zoom?: number): void {
    const b = this.options.getState().buildings.find((o) => o.uid === uid);
    if (!b || b.region) return;
    const [w, d] = footprint(b);
    this.focusTile(b.x + w / 2 - 0.5, b.y + d / 2 - 0.5, zoom);
  }

  setSelected(uid: number | null): void { this.selected = uid; }

  setTimeOfDay(time: number | null): void { this.fixedTime = time; }

  setMood(mood: SceneMood): void { this.mood.set(mood); }

  setQuiet(quiet: boolean): void { this.quiet = quiet; }

  beginPlacement(request: PlacementRequest): void {
    this.placement = { type: request.type, rot: request.rot, x: request.x, y: request.y, uid: request.uid ?? null, ok: false, error: null, bonus: 0 };
    this.hiddenUid = request.uid ?? -1;
    this.selected = null;
    this.grab = null;
    this.validate();
    const [w, d] = footprint(this.placement);
    this.focusTile(request.x + w / 2 - 0.5, request.y + d / 2 - 0.5, Math.max(this.camera.zoom, 2));
  }

  updatePlacement(change: { x?: number; y?: number; rot?: Rotation }): void {
    const p = this.placement;
    if (!p) return;
    if (change.rot !== undefined && change.rot !== p.rot) {
      // Um die Mitte drehen, damit die Vorschau nicht wegspringt.
      const [w0, d0] = footprint(p);
      p.rot = change.rot;
      const [w1, d1] = footprint(p);
      p.x += Math.floor((w0 - w1) / 2);
      p.y += Math.floor((d0 - d1) / 2);
    }
    p.x = Math.max(0, Math.min(MAP.size - 1, change.x ?? p.x));
    p.y = Math.max(0, Math.min(MAP.size - 1, change.y ?? p.y));
    this.validate();
  }

  getPlacement(): Placement | null { return this.placement ? { ...this.placement } : null; }

  endPlacement(): void {
    this.placement = null;
    this.check = null;
    this.grab = null;
    this.hiddenUid = -1;
  }

  spawnFloat(text: string, at: ScreenPoint, style: FloatStyle = 'gain'): void {
    if (this.floats.length > 28) this.floats.shift();
    this.floats.push({ text, x: at.x, y: at.y - 14, at: this.clock, style, drift: this.calm ? 0 : (Math.random() - 0.5) * 34 });
  }

  burst(kind: BurstKind, target: ScreenPoint | number): void {
    if (typeof target === 'number') {
      const v = this.views.get(target);
      if (v) this.burstAt(v, kind);
      return;
    }
    const wx = this.camera.toWorldX(target.x), wy = this.camera.toWorldY(target.y);
    this.particles.burst(kind, wx, wy + 8, 8, this.calm ? 0.4 : 1);
  }

  screenOf(uid: number): ScreenPoint | null {
    const v = this.views.get(uid);
    if (!v) return null;
    return { x: this.camera.toScreenX(v.wx + (v.w - v.d) * HALF_W * 0.5), y: this.camera.toScreenY(v.wy + (v.w + v.d) * HALF_H * 0.5) };
  }

  // ───────────────────────────── Schleife ─────────────────────────────

  private get calm(): boolean { return this.options.reducedMotion?.() ?? false; }

  private pause(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private resume(): void {
    if (!this.running || this.raf || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private readonly loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const elapsed = now - this.last;
    // Verdeckt zählt nur noch, was über dem Blatt sichtbar bleibt: die Kamerafahrt und aufsteigende Zahlen.
    const busy = this.camera.moving || this.floats.length > 0 || (!this.quiet && (this.input.touching || this.clock - this.touchedAt < 1));
    if (!busy && this.warm && elapsed < (this.quiet ? QUIET_MS : REST_MS)) return;
    this.last = now;
    const start = performance.now();
    this.render(Math.min(0.15, Math.max(0, elapsed / 1000)));
    const cost = performance.now() - start;
    this.stats.frame += (cost - this.stats.frame) * 0.08;
    this.stats.worst = Math.max(cost, this.stats.worst * 0.995);
    if (elapsed > 0) this.stats.fps += (1000 / elapsed - this.stats.fps) * 0.08;
  };

  private render(dt: number): void {
    const state = this.options.getState();
    this.clock += dt;
    this.frames++;
    if (this.input.touching) this.touchedAt = this.clock;
    this.camera.setTerritory(state.age);
    this.sync(state);
    this.autoPan(dt);
    this.camera.update(dt, this.input.touching);
    if (!this.warm && !this.prepare()) return;
    this.work();

    const calm = this.calm;
    if (this.fixedTime === null) this.dayTime = (this.dayTime + dt / DAY_LENGTH) % 1;
    const light = this.fixedTime !== null ? lightAt(this.fixedTime) : (this.options.dayNight?.() ?? true) ? lightAt(this.dayTime) : lightAt(0.3);
    this.life.update(dt, state.population.total, state.age, light.night, calm, this.bounds());
    this.updateMood(dt, state);
    this.particles.update(dt);
    this.drawWorld(state, light.tint, light.night, dt);
    this.present();
    this.drawOverlay();
  }

  /** Erledigt Rasterarbeit in kleinen Häppchen zwischen den Bildern. */
  private work(): void {
    const budget = this.input.touching || this.camera.moving ? 4 : 7;
    const start = performance.now();
    this.paintGround(start + budget * 0.5, false);
    this.store.pump(Math.max(1, budget - (performance.now() - start)));
  }

  /**
   * Vor dem ersten Bild: Boden und Sprites des Ausschnitts über mehrere Takte verteilt, statt die Seite am Stück
   * festzuhalten. Der Worker rechnet Gebäude, der Hauptthread hilft mit. Wahr, sobald alles Sichtbare fertig ist.
   */
  private prepare(): boolean {
    const start = performance.now();
    this.warmSince ||= start;
    if (this.paintGround(start + FIRST_BUDGET_MS, true)) {
      const missing = this.resolveVisible();
      const { left, top, right, bottom } = this.bounds();
      const flooded = this.drawWater(Math.floor(left), Math.floor(top), right, bottom, 3);
      if ((missing === 0 && flooded) || start - this.warmSince > FIRST_LIMIT_MS) {
        this.warm = true;
        this.warmSince = 0;
        this.options.onReady?.();
        return true;
      }
      this.store.pump(1);
      this.store.pump(FIRST_BUDGET_MS - (performance.now() - start), true);
    }
    return false;
  }

  /** Fordert alles Sichtbare an und liefert, wie viele Bilder davon noch fehlen. */
  private resolveVisible(): number {
    const { left, top, right, bottom } = this.bounds();
    let missing = 0;
    for (const v of this.views.values()) {
      if (v.type !== 'road' && v.wx > left - 90 && v.wx < right + 90 && v.wy > top - 90 && v.wy < bottom + 90 && !this.resolve(v)) missing++;
    }
    for (const it of this.items) if (it.prop && it.x1 > left && it.x0 < right && it.y1 > top && it.y0 < bottom && !this.resolveProp(it)) missing++;
    return missing;
  }

  private updateMood(dt: number, state: GameState): void {
    const b = this.bounds();
    const farms: Yard[] = [];
    let hall: Yard | null = null;
    for (const v of this.views.values()) {
      if (v.type === 'townhall') hall = v;
      else if (v.type === 'farm' && v.wx > b.left && v.wx < b.right && v.wy > b.top && v.wy < b.bottom) farms.push(v);
    }
    this.mood.update(dt, this.calm, state.age, farms, hall, b);
  }

  // ───────────────────────────── Zustand übernehmen ─────────────────────────────

  private sync(state: GameState): void {
    const { seed } = state.map;
    // Eine neue Dynastie ersetzt den Inhalt desselben Zustandsobjekts, bringt aber eine neue Landkarte mit.
    if (state !== this.known || seed !== this.seed) {
      // Neuer oder geladener Spielstand: alles frisch aufbauen, ohne Feuerwerk für „neue“ Gebäude.
      this.known = state;
      this.views.clear();
      this.life.walkers.length = 0;
      this.hash = NaN;
    }
    if (seed !== this.seed) {
      // Der Blick stünde sonst noch dort, wo zuletzt im alten Reich gebaut wurde.
      if (!Number.isNaN(this.seed)) this.center();
      this.seed = seed;
      this.painter = new TerrainPainter(this.seed, this.store.natureRaster, this.store.natureVariants);
      this.warm = false;
    }
    let h = Math.imul(state.age + 1, 7919) ^ Math.imul(state.map.cleared.length, 104729) ^ Math.imul(this.hiddenUid + 2, 31);
    if (state.age >= WONDER_AGE) for (const m of monumentsOf(state)) h = Math.imul(h ^ (m.stage * 16 - m.uid), 16777619);
    for (const b of state.buildings) {
      if (b.region) continue;
      h = Math.imul(h ^ b.uid, 16777619);
      h = Math.imul(h ^ ((b.x << 14) | (b.y << 7) | (b.rot << 2) | (b.level > 0 ? 1 : 0)), 16777619);
      const v = this.views.get(b.uid);
      if (!v) continue;
      v.b = b;
      if (b.level > v.level) {
        v.popAt = this.clock;
        if (b.type !== 'road') this.burstAt(v, v.level === 0 ? 'build' : 'upgrade');
      }
      v.level = b.level;
    }
    if (h !== this.hash) {
      this.hash = h;
      this.rebuild(state);
      if (this.placement) this.validate();
    }
    // Zustände reihum prüfen: jedes Gebäude etwa zweimal je Sekunde.
    if (this.frames % 15 === 0) this.refreshWaiting(state);
    for (const v of this.views.values()) if ((v.uid + this.frames) % 15 === 0 || v.icon === null && v.mark === null && v.emitIn < 0) this.refreshBadge(state, v);
  }

  private makeView(b: Building): View {
    return {
      b, uid: b.uid, type: b.type, model: modelFor(b.type), w: 1, d: 1, wx: 0, wy: 0, level: b.level, sprite: null, popAt: -10, icon: null, tone: 'info', mark: null,
      still: null, monument: null, waiting: false, smoke: [], sparks: [], sparkle: [], anchorTier: -1, emitIn: -1, bx: 0, by: 0, bw: 0,
    };
  }

  private rebuild(state: GameState): void {
    const painter = this.painter!;
    const before = painter.dirty.slice();
    const roads = new Set<number>(), yards = new Map<number, number>();
    const walk = new Uint8Array(MAP.size * MAP.size);
    const alive = new Set<number>();
    const first = this.views.size === 0;
    for (const b of state.buildings) {
      if (b.region) continue;
      alive.add(b.uid);
      let v = this.views.get(b.uid);
      if (!v) {
        v = this.makeView(b);
        if (!first) v.popAt = this.clock;
        this.views.set(b.uid, v);
      }
      const [w, d] = footprint(b);
      const at = tileToWorld(b.x, b.y);
      if (v.wx !== at.x || v.wy !== at.y || v.w !== w || v.d !== d) v.anchorTier = -1;
      Object.assign(v, { w, d, wx: at.x, wy: at.y });
      const kind = b.type === 'road' ? 0 : NO_YARD.has(b.type) ? 3 : b.level === 0 ? 2 : 1;
      for (let y = b.y; y < b.y + d; y++) for (let x = b.x; x < b.x + w; x++) {
        const i = y * MAP.size + x;
        if (b.type === 'road') roads.add(i); else yards.set(i, kind);
      }
    }
    this.monuments = monumentsOf(state);
    for (const m of this.monuments) {
      alive.add(m.uid);
      let v = this.views.get(m.uid);
      if (!v) this.views.set(m.uid, (v = this.makeView({ ...STANDING, uid: m.uid, x: m.x, y: m.y })));
      const at = tileToWorld(m.x, m.y);
      Object.assign(v, { monument: m, w: MONUMENT_SIZE, d: MONUMENT_SIZE, wx: at.x, wy: at.y });
    }
    for (const uid of this.views.keys()) if (!alive.has(uid)) this.views.delete(uid);
    if (this.selected !== null && !alive.has(this.selected)) this.selected = null;

    painter.setEnvironment({ age: state.age, cleared: state.map.cleared, roads, yards, landmarks: monumentTiles(this.monuments) });
    if (before.some((x) => x === 0) && painter.dirty.every((x) => x === 1)) this.resetWater();

    // Begehbarkeit für die Bewohner.
    for (let y = 0; y < MAP.size; y++) for (let x = 0; x < MAP.size; x++) {
      const i = y * MAP.size + x, t = painter.terrain(x, y);
      walk[i] = roads.has(i) ? 9 : yards.has(i) || t === T.water || t === T.rock || t === T.forest || !inTerritory(state, x, y) ? 0 : 1;
    }
    this.life.flowers.length = 0;
    for (const p of painter.props) {
      if (p.baked) continue;
      const tx = Math.floor(p.x), ty = Math.floor(p.y);
      if (p.gather && walk[ty * MAP.size + tx] === 1) walk[ty * MAP.size + tx] = 0;
      if (p.key === 'flowers' && p.veil === 0) this.life.flowers.push((p.x - p.y) * HALF_W, (p.x + p.y) * HALF_H);
    }
    for (const i of yards.keys()) {
      const x = i % MAP.size, y = Math.floor(i / MAP.size);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < MAP.size && ny < MAP.size && walk[ny * MAP.size + nx] === 1) walk[ny * MAP.size + nx] = 3;
      }
    }
    this.life.walk = walk;
    this.buildItems();
    this.territory = this.territoryPath(state);
  }

  private buildItems(): void {
    const items: Item[] = [];
    for (const v of this.views.values()) {
      if (v.type === 'road' || v.uid === this.hiddenUid) continue;
      const n = v.w + v.d;
      const bx = Math.round(v.wx / HALF_W), row = Math.round(v.wy / HALF_H);
      // Kachelkoordinaten aus der Weltposition: x − y = bx, x + y = row.
      const tx = (bx + row) / 2, ty = (row - bx) / 2;
      for (let k = 0; k < n; k++) {
        const c = k - v.d;
        // Vorderste Kachel des Grundrisses in dieser 16-px-Spalte bestimmt die Tiefe.
        let front = 0;
        for (let j = 0; j < v.d; j++) for (let i = 0; i < v.w; i++) if (i - j === c || i - j - 1 === c) front = Math.max(front, i + j);
        items.push({
          key: tx + ty + front + 1, view: v, strip: k, prop: null, dx: 0, dy: 0, sprite: null, wobble: -10,
          x0: v.wx + c * HALF_W - 4, x1: v.wx + (c + 1) * HALF_W + 4, y0: v.wy - (v.type === 'wonder' ? 136 : 110), y1: v.wy + n * HALF_H + 4,
        });
      }
    }
    for (const p of this.painter!.props) {
      if (p.baked) continue;
      const rock = p.key === 'mountain';
      const wx = Math.round((p.x - p.y) * HALF_W), wy = Math.round((p.x + p.y) * HALF_H) - HALF_H - p.z;
      items.push({
        key: p.x + p.y - (rock ? 0.4 : 0), view: null, strip: 0, prop: p, dx: wx, dy: wy, sprite: null, wobble: -10,
        x0: wx - 20, x1: wx + 22, y0: wy - (rock ? MOUNTAIN_MAX : 48), y1: wy + 18,
      });
    }
    items.sort((a, b) => a.key - b.key || a.x0 - b.x0);
    this.items = items;
    this.glowState.w = 0;
  }

  private territoryPath(state: GameState): Path2D {
    const path = new Path2D();
    for (let y = 0; y < MAP.size; y++) {
      let a = -1, b = -1;
      for (let x = 0; x < MAP.size; x++) if (inTerritory(state, x, y)) { if (a < 0) a = x; b = x; }
      if (a < 0) continue;
      path.moveTo((a - y) * HALF_W, (a + y) * HALF_H);
      path.lineTo((b + 1 - y) * HALF_W, (b + 1 + y) * HALF_H);
      path.lineTo((b - y) * HALF_W, (b + y + 2) * HALF_H);
      path.lineTo((a - y - 1) * HALF_W, (a + y + 1) * HALF_H);
      path.closePath();
    }
    return path;
  }

  private refreshWaiting(state: GameState): void {
    const slots = derived(state).builderSlots;
    const queue = constructionQueue(state);
    for (const v of this.views.values()) v.waiting = false;
    queue.forEach((b, i) => { const v = this.views.get(b.uid); if (v) v.waiting = i >= slots; });
  }

  private refreshBadge(state: GameState, v: View): void {
    const { b } = v;
    const def = BUILDING_MAP[b.type];
    if (v.emitIn < 0) v.emitIn = 0;
    if (v.monument) return;
    v.icon = null;
    v.mark = null;
    v.tone = 'info';
    if (b.buildLeft > 0) {
      v.icon = v.waiting ? 'hourglass' : 'hammer';
      v.tone = 'work';
      return;
    }
    if (def.category === 'decor') return;
    if (b.paused) v.icon = 'pause';
    else if (b.status === 'noWorkers' || (slotsOf(b) > 0 && b.workers === 0)) { v.icon = 'worker'; v.tone = 'warn'; }
    else if (b.status === 'noInput') { v.icon = 'crate'; v.tone = 'warn'; }
    else if (b.status === 'storageFull') { v.icon = 'full'; v.tone = 'warn'; }
    else if (b.status === 'idle' && def.recipes) v.icon = 'idle';
    if (b.level >= def.maxLevel && def.maxLevel > 1) v.mark = 'star';
    else if (upgradeBlocker(state, b) === null) v.mark = 'up';
  }

  // ───────────────────────────── Sprites auflösen ─────────────────────────────

  private operating(b: Building): boolean {
    if (b.level === 0 || b.paused) return false;
    return BUILDING_MAP[b.type].recipes ? b.status === 'active' : slotsOf(b) === 0 || b.workers > 0;
  }

  private resolve(v: View): Sprite | null {
    const { b } = v;
    let s: Sprite | null;
    // Aus dem Zwischenspeicher verdrängte Bilder haben keine Pixel mehr.
    if (v.sprite?.width === 0) v.sprite = null;
    if (v.still?.width === 0) v.still = null;
    let still: Sprite | null = null;
    if (v.monument) {
      s = this.store.wonder(v.monument.id, v.monument.stage, 0);
    } else if (b.level === 0) {
      s = this.store.construction(b.type, 0, b.rot, b.buildTotal > 0 ? 1 - b.buildLeft / b.buildTotal : 0, houseVariant(b));
    } else {
      const state = this.options.getState();
      const wonder = b.type === 'wonder' ? siteWonder(state) : null;
      s = wonder ? this.store.wonder(wonder, state.wonders[wonder].stage, b.rot) : null;
      if (!s) {
        const tier = visualTier(b.type, b.level);
        const n = v.model.frames ?? 1;
        const frame = n > 1 && this.operating(b) && !this.calm ? Math.floor(this.clock * (v.model.fps ?? 5) + (b.uid % n)) % n : 0;
        still = n > 1 ? this.store.building(b.type, tier, b.rot, 0, houseVariant(b)) : null;
        s = (frame ? this.store.building(b.type, tier, b.rot, frame, houseVariant(b)) : null) ?? still ?? (n > 1 ? null : this.store.building(b.type, tier, b.rot, 0, houseVariant(b)));
      }
    }
    // Bis ein neues Bild fertig ist, bleibt das alte stehen – kein Flackern.
    if (s) {
      v.sprite = s;
      v.still = still ?? s;
    }
    return v.sprite;
  }

  private resolveProp(it: Item): Sprite | null {
    const p = it.prop!;
    if (p.key !== 'mountain') return (it.sprite = this.store.prop(p.key, p.variant, p.veil));
    const level = Math.round(p.veil * 12);
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    return (it.sprite = this.store.custom(`rock|${this.seed}|${tx}|${ty}|${level}`, () => this.rockRaster(tx, ty, level / 12)));
  }

  private rockRaster(tx: number, ty: number, veil: number): Raster {
    const width = 2 * HALF_W, full = MOUNTAIN_MAX + 2 * HALF_H;
    const data = new Uint8ClampedArray(width * full * 4);
    this.painter!.mountains.paint(tx, ty, { data, width, height: full }, HALF_W, MOUNTAIN_MAX);
    let first = 0;
    while (first < full - 1) {
      let empty = true;
      for (let x = 0; x < width && empty; x++) if (data[(first * width + x) * 4 + 3]) empty = false;
      if (!empty) break;
      first++;
    }
    const cut = data.slice(first * width * 4);
    return { width, height: full - first, rgba: veil > 0 ? veilRaster(cut, veil) : cut, glow: null, originX: HALF_W, originY: MOUNTAIN_MAX - first };
  }

  // ───────────────────────────── Gelände und Wasser ─────────────────────────────

  private bounds(): { left: number; top: number; right: number; bottom: number } {
    const c = this.camera;
    const hw = c.width / 2 / c.zoom + 2, hh = c.height / 2 / c.zoom + 2;
    return { left: c.x - hw, right: c.x + hw, top: c.y - hh, bottom: c.y + hh };
  }

  /** Malt veraltete Bodenflächen, die nächsten zuerst. Wahr, wenn (im gewünschten Bereich) keine mehr aussteht. */
  private paintGround(until: number, visibleOnly: boolean): boolean {
    const painter = this.painter!;
    const { x, y } = this.camera;
    const b = this.bounds();
    for (;;) {
      let best = -1, near = Infinity;
      for (let i = 0; i < painter.dirty.length; i++) {
        if (!painter.dirty[i]) continue;
        const cx = WORLD.x + (i % WORLD.cols) * CHUNK, cy = WORLD.y + Math.floor(i / WORLD.cols) * CHUNK;
        const visible = cx < b.right && cx + CHUNK > b.left && cy < b.bottom && cy + CHUNK > b.top;
        if (visibleOnly && !visible) continue;
        const dist = Math.abs(cx + CHUNK / 2 - x) + Math.abs(cy + CHUNK / 2 - y) + (visible ? 0 : 5000);
        if (dist < near) { near = dist; best = i; }
      }
      if (best < 0) return true;
      const cx = best % WORLD.cols, cy = Math.floor(best / WORLD.cols);
      this.groundCtx.putImageData(new ImageData(painter.paintChunk(cx, cy), CHUNK, CHUNK), cx * CHUNK, cy * CHUNK);
      painter.dirty[best] = 0;
      if (performance.now() >= until) return false;
    }
  }

  private resetWater(): void {
    this.waterSlots.clear();
    this.waterNext = 0;
  }

  /** Zeichnet das Wasser und malt dabei höchstens `budget` neue Felder. Wahr, wenn keines mehr fehlt. */
  private drawWater(left: number, top: number, right: number, bottom: number, budget: number): boolean {
    const frame = this.calm ? 0 : Math.floor(this.clock * 5) % WATER_FRAMES;
    let complete = true;
    for (let cy = Math.floor(top / WATER_CELL); cy * WATER_CELL < bottom; cy++) {
      for (let cx = Math.floor(left / WATER_CELL); cx * WATER_CELL < right; cx++) {
        const key = (cy + 100) * 1000 + cx + 100;
        let slot = this.waterSlots.get(key);
        if (slot === undefined) {
          if (budget <= 0) {
            complete = false;
            continue;
          }
          if (!this.painter!.hasWater(cx, cy)) {
            this.waterSlots.set(key, -1);
            continue;
          }
          budget--;
          if (this.waterNext >= WATER_SLOTS) this.resetWater();
          slot = this.waterNext++;
          for (let f = 0; f < WATER_FRAMES; f++) {
            this.waterCtx.putImageData(new ImageData(this.painter!.paintWater(cx, cy, f), WATER_CELL, WATER_CELL), f * WATER_CELL, slot * WATER_CELL);
          }
          this.waterSlots.set(key, slot);
        }
        if (slot >= 0) this.art.drawImage(this.waterAtlas, frame * WATER_CELL, slot * WATER_CELL, WATER_CELL, WATER_CELL, cx * WATER_CELL, cy * WATER_CELL, WATER_CELL, WATER_CELL);
      }
    }
    return complete;
  }

  // ───────────────────────────── Weltbild ─────────────────────────────

  private drawWorld(state: GameState, tint: string | null, night: number, dt: number): void {
    const { art } = this;
    const { left, top, right, bottom } = this.bounds();
    const ox = Math.floor(left), oy = Math.floor(top);
    const w = Math.ceil(right) - ox, h = Math.ceil(bottom) - oy;
    const calm = this.calm;
    let draws = 0;

    art.setTransform(1, 0, 0, 1, 0, 0);
    art.fillStyle = BACKDROP;
    art.fillRect(0, 0, w, h);
    art.drawImage(this.ground, ox - WORLD.x, oy - WORLD.y, w, h, 0, 0, w, h);
    art.setTransform(1, 0, 0, 1, -ox, -oy);
    this.drawWater(ox, oy, right, bottom, 2);
    if (this.placement || this.options.showGrid?.()) this.drawGrid(ox, oy, w, h);

    // Bodenmarkierung und Schatten zuerst: nichts davon darf Gebäude überdecken.
    if (this.selected !== null) {
      const v = this.views.get(this.selected);
      if (v) this.drawFootprint(v, 0.45 + 0.2 * Math.sin(this.clock * 4));
    }
    for (const v of this.views.values()) {
      if (v.type === 'road' || v.uid === this.hiddenUid || v.wx > right + 90 || v.wx < left - 140 || v.wy > bottom + 130 || v.wy < top - 80) continue;
      const s = this.resolve(v);
      if (!s) continue;
      if (s.shadow) { art.drawImage(s.shadow, v.wx - s.originX, v.wy - s.originY); draws++; }
      this.emitFrom(v, dt, calm);
    }

    const walkers = this.drawnWalkers;
    const party = this.mood.strength('festival') > 0;
    walkers.length = 0;
    for (const p of this.life.walkers) walkers.push(p);
    walkers.sort((a, b) => a.x + a.y - b.x - b.y);
    let next = 0;
    const hidden = this.placement ? this.hiddenTiles() : null;
    const ghost = this.placement ? this.ghostArea(this.placement) : null;
    for (const it of this.items) {
      if (it.x1 < left || it.x0 > right || it.y1 < top || it.y0 > bottom) continue;
      while (next < walkers.length && walkers[next]!.x + walkers[next]!.y < it.key) this.life.drawWalker(art, walkers[next++]!);
      if (hidden && it.prop && hidden.has(it.prop.tile)) continue;
      // Was die Bauvorschau verdecken würde, wird durchscheinend.
      if (ghost && this.covers(it, ghost)) art.globalAlpha = 0.4;
      if (it.view) this.drawStrip(art, it, it.view.sprite, 'color');
      else this.drawProp(it);
      art.globalAlpha = 1;
      // Die Wimpel hängen am Rathaus: Was davor steht, verdeckt auch sie. Der mittlere Streifen kommt zuletzt.
      if (party && it.view?.type === 'townhall' && it.strip === it.view.d) this.mood.drawPennants(art, it.view);
      draws++;
    }
    while (next < walkers.length) this.life.drawWalker(art, walkers[next++]!);

    this.particles.draw(art, false);
    if (!calm) {
      this.life.drawAir(art, night);
      this.life.drawClouds(art, 1 - night);
    }
    this.life.drawMist(art, state.age, left, top, right, bottom);

    for (const color of [tint, this.mood.tint()]) {
      if (!color) continue;
      art.globalCompositeOperation = 'multiply';
      art.fillStyle = color;
      art.fillRect(ox, oy, w, h);
      art.globalCompositeOperation = 'source-over';
    }
    if (night > 0.02) this.drawNight(ox, oy, w, h, left, top, right, bottom, night);
    this.particles.draw(art, true);
    this.mood.drawRain(art, ox, oy, w, h);

    if (this.selected !== null) {
      const v = this.views.get(this.selected);
      if (v?.sprite) {
        art.globalAlpha = 0.75 + 0.25 * Math.sin(this.clock * 4);
        art.drawImage(outlineOf(v.sprite), v.wx - v.sprite.originX, v.wy - v.sprite.originY);
        art.globalAlpha = 1;
      }
    }
    if (this.placement) this.drawPlacement(state);
    this.stats.draws = draws;
  }

  /** Höhenfaktor der kurzen Stauch-Streck-Bewegung nach Fertigstellung. */
  private popScale(v: View): number {
    const t = this.clock - v.popAt;
    if (t >= 0.5 || t < 0 || this.calm) return 1;
    return 1 + Math.sin(t * 19) * 0.16 * (1 - t / 0.5);
  }

  private drawStrip(ctx: CanvasRenderingContext2D, it: Item, s: Sprite | null, layer: 'color' | 'glow'): void {
    const v = it.view!;
    if (!s) return;
    const image = layer === 'color' ? s.color : s.glow;
    if (!image) return;
    const n = v.w + v.d;
    const from = it.strip === 0 ? 0 : s.originX + (it.strip - v.d) * HALF_W;
    const to = it.strip === n - 1 ? Math.min(s.width, s.originX + v.w * HALF_W + 3) : s.originX + (it.strip - v.d + 1) * HALF_W;
    if (to <= from) return;
    const scale = this.popScale(v);
    const base = v.wy + n * HALF_H, up = v.wy - s.originY;
    if (scale === 1) ctx.drawImage(image, from, 0, to - from, s.height, v.wx - s.originX + from, up, to - from, s.height);
    else ctx.drawImage(image, from, 0, to - from, s.height, v.wx - s.originX + from, Math.round(base - (base - up) * scale), to - from, Math.round(s.height * scale));
  }

  private drawProp(it: Item): void {
    const s = this.resolveProp(it);
    if (!s) return;
    const x = it.dx - s.originX, y = it.dy - s.originY;
    const t = this.clock - it.wobble;
    if (t > 0.5 || t < 0) {
      this.art.drawImage(s.color, x, y);
      return;
    }
    // Federndes Schwanken: jede Bildscheibe versetzt, oben am stärksten.
    const tall = s.height > 36;
    const amp = (tall ? 3.4 : 1.9) * (1 - t / 0.5) * (this.calm ? 0.4 : 1);
    const slice = tall ? 4 : 3;
    for (let row = 0; row < s.height; row += slice) {
      const h = Math.min(slice, s.height - row);
      const shift = Math.round(Math.sin(t * 30) * amp * (1 - row / s.height));
      this.art.drawImage(s.color, 0, row, s.width, h, x + shift, y + row, s.width, h);
    }
  }

  /**
   * Baut die Leuchtebene nur neu auf, wenn sich Ausschnitt oder Bilder geändert haben; sonst genügt das fertige Bild.
   * Etwas Überstand fängt kleine Schwenks ab.
   */
  private updateGlow(ox: number, oy: number, w: number, h: number): void {
    const { glow, glowState: g } = this;
    let same = g.w > 0 && ox >= g.x && oy >= g.y && ox + w <= g.x + g.w && oy + h <= g.y + g.h;
    if (!same) {
      const mx = Math.min(GLOW_MARGIN, (this.glowBuffer.width - w) >> 1), my = Math.min(GLOW_MARGIN, (this.glowBuffer.height - h) >> 1);
      Object.assign(g, { x: ox - mx, y: oy - my, w: w + 2 * mx, h: h + 2 * my });
    }
    const right = g.x + g.w, bottom = g.y + g.h;
    const { parts } = g;
    let n = 0;
    for (const it of this.items) {
      if (it.x1 < g.x || it.x0 > right || it.y1 < g.y || it.y0 > bottom) continue;
      const s = it.view ? it.view.still : it.sprite;
      // Während der Stauchbewegung nach einem Ausbau ändert sich die Form in jedem Bild.
      if (parts[n] !== s || (it.view && this.popScale(it.view) !== 1)) same = false;
      parts[n++] = s;
    }
    if (parts.length !== n) same = false;
    if (same) return;
    parts.length = n;
    this.stats.glows++;

    glow.setTransform(1, 0, 0, 1, 0, 0);
    glow.globalCompositeOperation = 'source-over';
    glow.clearRect(0, 0, g.w, g.h);
    glow.setTransform(1, 0, 0, 1, -g.x, -g.y);
    // Leuchtende Fenster in Tiefenreihenfolge; Vorderes stanzt Dahinterliegendes aus.
    g.lit = false;
    for (const it of this.items) {
      if (it.x1 < g.x || it.x0 > right || it.y1 < g.y || it.y0 > bottom) continue;
      const s = it.view ? it.view.still : it.sprite;
      // Verworfene Bilder haben keine Pixel mehr.
      if (!s || s.width === 0) continue;
      if (g.lit) {
        glow.globalCompositeOperation = 'destination-out';
        if (it.view) this.drawStrip(glow, it, s, 'color');
        else glow.drawImage(s.color, it.dx - s.originX, it.dy - s.originY);
      }
      if (s.glow && it.view) {
        glow.globalCompositeOperation = 'source-over';
        this.drawStrip(glow, it, s, 'glow');
        g.lit = true;
      }
    }
  }

  private drawNight(ox: number, oy: number, w: number, h: number, left: number, top: number, right: number, bottom: number, night: number): void {
    const { art, glowState } = this;
    this.updateGlow(ox, oy, w, h);
    if (glowState.lit) {
      art.globalAlpha = Math.min(1, night * 1.1);
      art.drawImage(this.glowBuffer, ox - glowState.x, oy - glowState.y, w, h, ox, oy, w, h);
    }
    art.globalCompositeOperation = 'lighter';
    for (const v of this.views.values()) {
      const s = v.sprite;
      if (!s || s.halos.length === 0 || v.uid === this.hiddenUid || v.wx < left - 90 || v.wx > right + 90 || v.wy < top - 90 || v.wy > bottom + 130) continue;
      const flicker = this.calm ? 1 : 0.9 + 0.1 * Math.sin(this.clock * 5.3 + v.uid * 2.1) * Math.sin(this.clock * 2.7 + v.uid);
      for (const halo of s.halos) {
        const img = this.halo(halo.color, halo.size);
        art.globalAlpha = night * 0.5 * flicker;
        art.drawImage(img, v.wx + halo.x - (img.width >> 1), v.wy + halo.y - (img.height >> 1));
      }
    }
    // Nachtschwärmer tragen Laternen.
    const lamp = this.halo(0xffb65c, 0);
    for (const p of this.life.walkers) {
      if (p.alpha < 0.5) continue;
      const x = Math.round((p.x - p.y) * HALF_W) + 5, y = Math.round((p.x + p.y) * HALF_H) - 5;
      art.globalAlpha = night * 0.75;
      art.drawImage(lamp, x - (lamp.width >> 1), y - (lamp.height >> 1));
      art.fillStyle = '#ffdf8a';
      art.globalAlpha = night;
      art.fillRect(x, y, 1, 2);
    }
    this.life.drawFireflies(art, night);
    art.globalAlpha = 1;
    art.globalCompositeOperation = 'source-over';
  }

  private halo(color: number, size: number): HTMLCanvasElement {
    const q = color & 0xe0e0e0;
    const key = q * 4 + size;
    let c = this.halos.get(key);
    if (!c) {
      const r = [13, 20, 30][size] ?? 13;
      const w = r * 2 + 1, px = new Uint8ClampedArray(w * w * 4);
      const cr = ((q >> 16) & 255) + 16, cg = ((q >> 8) & 255) + 8, cb = q & 255;
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - r, (y - r) * 1.25) / r;
        if (d >= 1) continue;
        // Wenige Helligkeitsstufen statt weichem Verlauf: bleibt Pixel-Art.
        const v = Math.floor((1 - d) ** 1.7 * 6 + (((x + y) & 1) ? 0.35 : 0)) / 6;
        px.set([cr, cg, cb, v * 150], (y * w + x) * 4);
      }
      c = pixelsToCanvas(px, w, w);
      this.halos.set(key, c);
    }
    return c;
  }

  // ───────────────────────────── Partikel an Gebäuden ─────────────────────────────

  /** Rechnet einen Ankerpunkt (Rotation 0) in Voxelkoordinaten des gedrehten Modells um. */
  private rotateAnchor([x, y, z]: Anchor, type: BuildingTypeId, rot: number): Anchor {
    let [w, d] = BUILDING_MAP[type].size;
    w *= TILE;
    d *= TILE;
    for (let r = 0; r < rot; r++) {
      [x, y] = [d - 1 - y, x];
      [w, d] = [d, w];
    }
    return [x, y, z];
  }

  private emitFrom(v: View, dt: number, calm: boolean): void {
    const { b } = v;
    if (b.level === 0) {
      // Auf aktiven Baustellen staubt und hämmert es.
      if (v.waiting || calm || b.buildLeft <= 0) return;
      v.emitIn -= dt;
      if (v.emitIn > 0) return;
      v.emitIn = 0.25 + Math.random() * 0.4;
      const u = Math.random() * v.w, t = Math.random() * v.d;
      this.particles.emit(Math.random() < 0.6 ? 'dust' : 'chip', v.wx + (u - t) * HALF_W, v.wy + (u + t) * HALF_H, 4 + Math.random() * 12, 0.5);
      return;
    }
    if (!this.operating(b)) return;
    const tier: Tier = visualTier(b.type, b.level);
    if (v.anchorTier !== tier) {
      v.anchorTier = tier;
      const map = (list?: Anchor[]) => (list ?? []).map((a) => this.rotateAnchor(a, b.type, b.rot));
      v.smoke = map(v.model.smoke?.(tier));
      v.sparks = map(v.model.sparks?.(tier));
      v.sparkle = map(v.model.sparkle?.(tier));
    }
    v.emitIn -= dt;
    if (v.emitIn > 0) return;
    v.emitIn = calm ? 0.9 : 0.28 + Math.random() * 0.2;
    const home = BUILDING_MAP[b.type].category === 'housing';
    this.emitAt(v, v.smoke, 'smoke', home ? 0.4 : 0.85);
    if (calm) return;
    this.emitAt(v, v.sparks, 'spark', 0.7);
    this.emitAt(v, v.sparkle, 'sparkle', 0.55);
  }

  private emitAt(v: View, anchors: Anchor[], kind: 'smoke' | 'spark' | 'sparkle', chance: number): void {
    for (const a of anchors) {
      if (Math.random() > chance) continue;
      this.particles.emit(kind, v.wx + a[0] - a[1], v.wy + (a[0] + a[1]) / 2, a[2], kind === 'sparkle' ? 1.6 : 1);
    }
  }

  private burstAt(v: View, kind: BurstKind): void {
    const area = Math.sqrt(v.w * v.d);
    this.particles.burst(kind, v.wx + (v.w - v.d) * HALF_W * 0.5, v.wy + (v.w + v.d) * HALF_H * 0.5 + 4, 12, this.calm ? 0.4 : 0.7 + area * 0.35);
  }

  // ───────────────────────────── Raster und Bauvorschau ─────────────────────────────

  private drawGrid(ox: number, oy: number, w: number, h: number): void {
    const { art } = this;
    if (!this.gridPattern) {
      const tile = createCanvas(2 * HALF_W, 2 * HALF_H);
      const c = context(tile);
      c.fillStyle = '#fff8dc';
      for (let x = 0; x < 2 * HALF_W; x++) {
        c.fillRect(x, x >> 1, 1, 1);
        c.fillRect(x, 2 * HALF_H - 1 - (x >> 1), 1, 1);
      }
      this.gridPattern = art.createPattern(tile, 'repeat');
    }
    if (!this.gridPattern || !this.territory) return;
    art.save();
    art.clip(this.territory);
    art.globalAlpha = this.placement ? 0.24 : 0.14;
    art.fillStyle = this.gridPattern;
    art.fillRect(ox, oy, w, h);
    art.restore();
  }

  /** Kachelraute als Füllung oder Rahmen. */
  private diamond(color: string, filled: boolean): HTMLCanvasElement {
    const key = `${color}|${filled}`;
    let c = this.diamonds.get(key);
    if (!c) {
      c = createCanvas(2 * HALF_W, 2 * HALF_H);
      const d = context(c);
      d.fillStyle = color;
      for (let y = 0; y < 2 * HALF_H; y++) {
        const half = (y < HALF_H ? y + 1 : 2 * HALF_H - y) * 2;
        if (filled) d.fillRect(HALF_W - half, y, half * 2, 1);
        d.globalAlpha = 1;
        d.fillRect(HALF_W - half, y, 2, 1);
        d.fillRect(HALF_W + half - 2, y, 2, 1);
      }
      this.diamonds.set(key, c);
    }
    return c;
  }

  private drawTile(x: number, y: number, color: string, filled: boolean, alpha: number): void {
    this.art.globalAlpha = alpha;
    this.art.drawImage(this.diamond(color, filled), (x - y - 1) * HALF_W, (x + y) * HALF_H);
    this.art.globalAlpha = 1;
  }

  private drawFootprint(v: View, alpha: number): void {
    const t = worldToTile(v.wx, v.wy);
    for (let y = 0; y < v.d; y++) for (let x = 0; x < v.w; x++) this.drawTile(Math.round(t.x) + x, Math.round(t.y) + y, '#ffe08a', true, alpha);
  }

  private hiddenTiles(): Set<number> {
    const p = this.placement!, set = new Set<number>();
    const [w, d] = footprint(p);
    for (let y = p.y; y < p.y + d; y++) for (let x = p.x; x < p.x + w; x++) set.add(gridIndex(x, y));
    return set;
  }

  /** Steht das Objekt vor der Bauvorschau und verdeckt sie? Gebäude werden als Ganzes betrachtet. */
  private covers(it: Item, g: { key: number; x0: number; x1: number; y0: number; y1: number }): boolean {
    const v = it.view;
    if (!v) return it.key > g.key && it.x1 > g.x0 && it.x0 < g.x1 && it.y1 > g.y0 && it.dy - (it.sprite?.originY ?? 0) < g.y1;
    const n = v.w + v.d;
    return v.wy / HALF_H + n / 2 > g.key + 0.5 && v.wx - v.d * HALF_W < g.x1 && v.wx + v.w * HALF_W > g.x0
      && v.wy + n * HALF_H > g.y0 && v.wy - (v.sprite?.originY ?? 0) + 8 < g.y1;
  }

  private ghostArea(p: Placement): { key: number; x0: number; x1: number; y0: number; y1: number } {
    const [w, d] = footprint(p);
    const at = tileToWorld(p.x, p.y);
    return { key: p.x + p.y + 0.5, x0: at.x - d * HALF_W, x1: at.x + w * HALF_W, y0: at.y - (p.type === 'road' ? 0 : 26), y1: at.y + (w + d) * HALF_H };
  }

  private drawPlacement(state: GameState): void {
    const p = this.placement!, { art } = this;
    const pulse = this.calm ? 0 : Math.sin(this.clock * 5);
    const def = BUILDING_MAP[p.type];
    const [w, d] = footprint(p);
    const adj = def.adjacency;
    if (adj) {
      for (let y = p.y - adj.radius; y < p.y + d + adj.radius; y++) for (let x = p.x - adj.radius; x < p.x + w + adj.radius; x++) {
        if (x >= p.x && x < p.x + w && y >= p.y && y < p.y + d) continue;
        if (terrainAt(state, x, y) !== adj.terrain) continue;
        this.drawTile(x, y, '#ffe27a', true, 0.26 + pulse * 0.06);
        this.drawTile(x, y, '#ffe27a', false, 0.75);
      }
    }
    const old = p.uid === null ? null : this.views.get(p.uid);
    if (old?.sprite) {
      art.globalAlpha = 0.3;
      art.drawImage(old.sprite.color, old.wx - old.sprite.originX, old.wy - old.sprite.originY);
    }
    for (const t of this.check?.tiles ?? []) {
      this.drawTile(t.x, t.y, t.ok ? '#6fe07a' : '#ff5c58', true, 0.5 + pulse * 0.08);
      this.drawTile(t.x, t.y, t.ok ? '#d6ffd0' : '#ffd0c8', false, 0.95);
    }
    const level = p.uid === null ? 1 : (old?.b.level ?? 1);
    const at = tileToWorld(p.x, p.y);
    const s = p.type === 'road' ? null : this.store.building(p.type, visualTier(p.type, level), p.rot, 0);
    if (!s) return;
    const lift = this.grab ? 3 : 1 + Math.round((pulse + 1) * 0.5);
    art.globalAlpha = p.ok ? 0.92 : 0.66;
    art.drawImage(s.color, at.x - s.originX, at.y - s.originY - lift);
    art.globalAlpha = 1;
  }

  private validate(): void {
    const p = this.placement;
    if (!p) return;
    const state = this.options.getState();
    this.check = checkPlacement(state, p.type, p.x, p.y, p.rot, p.uid ?? -1);
    p.ok = this.check.ok;
    p.error = this.check.error;
    p.bonus = adjacencyBonus(state, p);
    this.options.onPlacementChange?.({ ...p });
  }

  /** Verschiebt die Vorschau so, dass der Greifpunkt unter dem Finger bleibt. */
  private dragGhost(): void {
    const p = this.placement, g = this.grab;
    if (!p || !g) return;
    const t = worldToTile(this.camera.toWorldX(g.x), this.camera.toWorldY(g.y));
    const x = Math.round(t.x - g.dx), y = Math.round(t.y - g.dy);
    if (x !== p.x || y !== p.y) this.updatePlacement({ x, y });
  }

  /** Am Bildrand scrollt die Karte beim Ziehen mit. */
  private autoPan(dt: number): void {
    const g = this.grab, c = this.camera;
    if (!g) return;
    const edge = 54, speed = 330 * dt;
    const left = Math.max(0, edge - g.x), right = Math.max(0, g.x - (c.width - edge));
    const up = Math.max(0, edge + c.insetTop - g.y), down = Math.max(0, g.y - (c.height - c.insetBottom - edge));
    if (left + right + up + down === 0) return;
    c.pan((Math.min(edge, left) - Math.min(edge, right)) / edge * speed, (Math.min(edge, up) - Math.min(edge, down)) / edge * speed);
    this.dragGhost();
  }

  // ───────────────────────────── Ausgabe ─────────────────────────────

  private present(): void {
    const { ctx, camera } = this;
    const scale = camera.zoom * camera.dpr;
    const { left, top, right, bottom } = this.bounds();
    const ox = Math.floor(left), oy = Math.floor(top);
    const w = Math.ceil(right) - ox, h = Math.ceil(bottom) - oy;
    const dx = Math.round((ox - camera.x) * scale + this.canvas.width / 2), dy = Math.round((oy - camera.y) * scale + this.canvas.height / 2);
    ctx.drawImage(this.buffer, 0, 0, w, h, dx, dy, w * scale, h * scale);
  }

  private stamp(b: Badge, x: number, y: number, k: number): void {
    this.ctx.drawImage(b.canvas, x, y, b.width * k, b.height * k);
  }

  private drawOverlay(): void {
    const { ctx, camera } = this;
    const { dpr, zoom } = camera;
    // Symbole in ganzen Gerätepixeln, wachsen nur gedämpft mit dem Zoom.
    const k = Math.max(1, Math.round(Math.max(1.15, Math.min(2, zoom * 0.85)) * dpr));
    const px = (wx: number) => Math.round((wx - camera.x) * zoom * dpr + this.canvas.width / 2);
    const py = (wy: number) => Math.round((wy - camera.y) * zoom * dpr + this.canvas.height / 2);
    for (const v of this.views.values()) {
      v.bw = 0;
      if (v.type === 'road' || v.uid === this.hiddenUid || !v.sprite) continue;
      const cx = px(v.wx + (v.w - v.d) * HALF_W * 0.5), foot = py(v.wy + (v.w + v.d) * HALF_H);
      const head = py(v.wy + (v.w + v.d) * HALF_H * 0.5 - v.sprite.originY + 2);
      if (cx < -80 * dpr || cx > this.canvas.width + 80 * dpr || foot < -20 * dpr || head > this.canvas.height + 60 * dpr) continue;
      const { b } = v;
      if (b.buildLeft > 0) {
        const y = foot - 5 * k;
        drawBar(ctx, cx - (BAR_WIDTH >> 1) * k, y, k, b.buildTotal > 0 ? 1 - b.buildLeft / b.buildTotal : 0, b.buildLeft, v.waiting);
      } else if (b.level > 0 && !v.monument && !this.placement && zoom >= 1.45 && BUILDING_MAP[b.type].category !== 'decor') {
        const pill = levelPill(b.level, v.mark);
        this.stamp(pill, cx - Math.round((pill.width * k) / 2), foot - 7 * k, k);
      }
      if (!v.icon || this.placement) continue;
      const bob = this.calm ? 0 : Math.round(Math.sin(this.clock * 3 + v.uid) * 1.2) * k;
      const badge = bubble(v.icon, v.tone);
      const bx = cx - Math.round((badge.width * k) / 2), by = head - (badge.height - 1) * k + bob;
      this.stamp(badge, bx, by, k);
      v.bx = bx / dpr;
      v.by = by / dpr;
      v.bw = (badge.width * k) / dpr;
    }
    this.drawFloats(dpr);
  }

  private drawFloats(dpr: number): void {
    const { ctx } = this;
    if (this.floats.length === 0) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    let gone = 0;
    for (const f of this.floats) {
      const style = FLOAT_STYLE[f.style];
      const t = (this.clock - f.at) / style.time;
      if (t >= 1) { gone++; continue; }
      const rise = this.calm ? 10 * t : 58 * (1 - (1 - t) ** 2.2);
      const grow = this.calm ? 1 : t < 0.12 ? 0.6 + (t / 0.12) * 0.55 : t < 0.22 ? 1.15 - ((t - 0.12) / 0.1) * 0.15 : 1;
      const x = Math.round((f.x + f.drift * t) * dpr), y = Math.round((f.y - rise) * dpr);
      ctx.globalAlpha = t > 0.65 ? (1 - t) / 0.35 : 1;
      ctx.font = `600 ${Math.round(style.size * grow * dpr)}px "Realm Pixel", "Alegreya Sans", sans-serif`;
      ctx.lineWidth = Math.round(4 * dpr);
      ctx.strokeStyle = '#2a2036';
      ctx.strokeText(f.text, x, y + dpr);
      ctx.fillStyle = style.color;
      ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
    if (gone > 0) this.floats = this.floats.filter((f) => (this.clock - f.at) / FLOAT_STYLE[f.style].time < 1);
  }

  // ───────────────────────────── Eingabe ─────────────────────────────

  private tileAt(x: number, y: number): Tile {
    const t = worldToTile(this.camera.toWorldX(x), this.camera.toWorldY(y));
    return { x: Math.floor(t.x), y: Math.floor(t.y) };
  }

  private onPress(x: number, y: number): boolean {
    this.touchedAt = this.clock;
    this.camera.stop();
    const p = this.placement;
    this.grab = null;
    if (!p) return false;
    const wx = this.camera.toWorldX(x), wy = this.camera.toWorldY(y);
    const [w, d] = footprint(p);
    const at = tileToWorld(p.x, p.y);
    const s = this.store.building(p.type, visualTier(p.type, 1), p.rot, 0);
    const t = worldToTile(wx, wy);
    // Großzügiger Greifbereich: Grundfläche plus halbe Kachel oder das Gebäude selbst.
    const inside = t.x > p.x - 0.7 && t.y > p.y - 0.7 && t.x < p.x + w + 0.7 && t.y < p.y + d + 0.7;
    if (!inside && !(s && this.hits(s, wx - at.x, wy - at.y))) return false;
    this.grab = { dx: t.x - p.x, dy: t.y - p.y, x, y };
    return true;
  }

  private hits(s: Sprite, x: number, y: number): boolean {
    const px = Math.floor(x + s.originX), py = Math.floor(y + s.originY);
    return px >= 0 && py >= 0 && px < s.width && py < s.height && s.mask[py * s.width + px] === 1;
  }

  private onTap(x: number, y: number): void {
    this.touchedAt = this.clock;
    const tile = this.tileAt(x, y);
    if (this.placement) {
      if (this.grab) { this.grab = null; return; }
      const [w, d] = footprint(this.placement);
      this.updatePlacement({ x: tile.x - Math.floor((w - 1) / 2), y: tile.y - Math.floor((d - 1) / 2) });
      return;
    }
    for (const v of this.views.values()) {
      if (v.bw > 0 && x >= v.bx - 3 && x <= v.bx + v.bw + 3 && y >= v.by - 3 && y <= v.by + v.bw * 1.2) return this.tapView(v);
    }
    const hit = this.pick(this.camera.toWorldX(x), this.camera.toWorldY(y), 15 / this.camera.zoom);
    if (hit?.view) this.tapView(hit.view);
    else if (hit?.prop?.gather) this.gather(hit, hit.prop.gather, x, y);
    else {
      const road = this.options.getState().buildings.find((b) => b.type === 'road' && b.x === tile.x && b.y === tile.y);
      if (road) this.options.onTapBuilding(road.uid);
      else this.options.onTapEmpty(tile);
    }
  }

  private tapView(v: View): void {
    if (v.monument) return this.options.onTapWonder?.(v.monument.id);
    if (v.b.level === 0 && this.options.onTapConstruction) {
      const s = this.screenOf(v.uid);
      if (s) this.particles.emit('chip', this.camera.toWorldX(s.x), this.camera.toWorldY(s.y), 10);
      this.options.onTapConstruction(v.uid);
      return;
    }
    v.popAt = this.clock;
    this.options.onTapBuilding(v.uid);
  }

  /** Vorderstes Objekt am Weltpixel; knapp verfehlte Sammelstellen zählen innerhalb von `slack` mit. */
  private pick(wx: number, wy: number, slack: number): Item | null {
    let near: Item | null = null, best = slack;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]!;
      if (wx < it.x0 - slack || wx > it.x1 + slack || wy < it.y0 - slack || wy > it.y1 + slack) continue;
      if (it.view) {
        const v = it.view, s = v.sprite;
        const col = Math.floor((wx - v.wx) / HALF_W) + v.d;
        const strip = Math.max(0, Math.min(v.w + v.d - 1, col));
        if (s && strip === it.strip && this.hits(s, wx - v.wx, wy - v.wy)) return it;
        continue;
      }
      const s = it.sprite, p = it.prop!;
      if (!s || !p.gather) continue;
      if (this.hits(s, wx - it.dx, wy - it.dy)) return it;
      if (p.key === 'mountain') continue;
      const cy = it.dy - (s.originY - 10) / 2 + 6;
      const miss = Math.max(Math.abs(wx - it.dx) - 7, Math.abs(wy - cy) - s.originY / 2);
      if (miss < best) { best = miss; near = it; }
    }
    // Kleine Gebäude: Tipp auf die Grundfläche genügt.
    if (!near) {
      const t = worldToTile(wx, wy);
      for (const it of this.items) {
        const v = it.view;
        if (!v || it.strip !== 0) continue;
        const o = worldToTile(v.wx, v.wy);
        if (t.x >= o.x && t.y >= o.y && t.x < o.x + v.w && t.y < o.y + v.d) return it;
      }
    }
    return near;
  }

  private gather(it: Item, id: GatherId, x: number, y: number): void {
    it.wobble = this.clock;
    const p = it.prop!;
    const scale = this.calm ? 0.4 : 1;
    const height = p.key === 'mountain' ? 6 : GATHER_HEIGHT[id];
    this.particles.burst(id, p.key === 'mountain' ? this.camera.toWorldX(x) : it.dx, p.key === 'mountain' ? this.camera.toWorldY(y) + 6 : it.dy + HALF_H + 2, height, scale);
    this.options.onGather(id, x, y);
  }
}
