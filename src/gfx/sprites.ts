/**
 * Sprite-Verwaltung: rastert Voxelmodelle bei Bedarf und legt sie als Canvas ab.
 *
 *   const store = new SpriteStore();
 *   store.building('mill', 1, 0, 0)          → Sprite | null   (null = angefordert, noch in Arbeit)
 *   store.construction('mill', 0, 0, 0.4)    → Sprite | null
 *   store.wonder('lighthouse', 2, 0)         → Sprite | null
 *   store.prop('oak', 1, veil)               → Sprite | null
 *   store.pump(4)                            // je Bild aufrufen: arbeitet höchstens ~4 ms im Hauptthread
 *
 * Gebäude entstehen in einem Web Worker (Rückfall: Hauptthread), Naturobjekte direkt.
 * Je Sprite liegen Farbe, Bodenschatten, Leuchtebene, Treffermaske und Lichthöfe getrennt vor.
 */
import type { BuildingTypeId, WonderId } from '../game/types';
import { NATURE_MODELS } from './models/nature';
import type { PropModel, Tier } from './models/types';
import { WONDER_MODELS } from './models/wonders';
import { rasterize, type Raster } from './raster';
import { NATURE_FALLBACK } from './scene/nature-fallback';
import { runJob, splitRaster, type Halo, type SpriteData, type SpriteJob } from './scene/sprite-jobs';
import type { WorkerReply, WorkerRequest } from './scene/sprite-worker';
import { veilRaster } from './terrain';
import { COL, MAT, TILE, Voxels } from './voxel';

export interface Sprite {
  width: number;
  height: number;
  /** Lage des Kachelursprungs (obere Rautenspitze) im Sprite. */
  originX: number;
  originY: number;
  color: HTMLCanvasElement;
  /** Bodenschatten; gleiche Maße und gleicher Ursprung. */
  shadow: HTMLCanvasElement | null;
  /** Selbstleuchtende Pixel für die Nacht. */
  glow: HTMLCanvasElement | null;
  /** 1 = deckendes Pixel (Treffertest). */
  mask: Uint8Array;
  /** Lichthöfe relativ zum Ursprung. */
  halos: Halo[];
  outline: HTMLCanvasElement | null;
  used: number;
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  return canvas;
}

export function context(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', options);
  if (!ctx) throw new Error('Canvas 2D wird nicht unterstützt');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

export function pixelsToCanvas(rgba: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): HTMLCanvasElement {
  const canvas = createCanvas(width, height);
  context(canvas).putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas;
}

function toSprite(d: SpriteData): Sprite {
  const layer = (px: Uint8ClampedArray<ArrayBuffer> | null) => (px ? pixelsToCanvas(px, d.width, d.height) : null);
  return {
    width: d.width, height: d.height, originX: d.originX, originY: d.originY, mask: d.mask, halos: d.halos,
    color: pixelsToCanvas(d.color, d.width, d.height), shadow: layer(d.shadow), glow: layer(d.glow), outline: null, used: 0,
  };
}

export const rasterToSprite = (r: Raster, shadow = true): Sprite => toSprite(splitRaster(r, shadow));

/** Einfarbige Außenkontur eines Sprites (Auswahlrahmen); wird beim ersten Zugriff erzeugt. */
export function outlineOf(s: Sprite, color = 0xffe9a0): HTMLCanvasElement {
  if (s.outline) return s.outline;
  const out = new Uint8ClampedArray(s.width * s.height * 4);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < s.width && y < s.height && s.mask[y * s.width + x] === 1;
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
    if (solid(x, y) && solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1)) continue;
    if (!solid(x, y) && !solid(x - 1, y) && !solid(x + 1, y) && !solid(x, y - 1) && !solid(x, y + 1)) continue;
    out.set([color >> 16, (color >> 8) & 255, color & 255, 255], (y * s.width + x) * 4);
  }
  s.outline = pixelsToCanvas(out, s.width, s.height);
  return s.outline;
}

export const natureModel = (key: string): PropModel | undefined => NATURE_MODELS[key] ?? NATURE_FALLBACK[key];

/** Grenzstein; jede dritte Marke trägt ein Wimpelchen. */
function markerModel(variant: number): Voxels {
  const m = new Voxels(TILE, TILE, 18);
  m.box(6, 6, 0, 4, 4, 5, MAT.stone(COL.lightStone)).box(6, 6, 5, 4, 4, 1, 0xd8d3c4).box(7, 7, 6, 2, 2, 1, 0xd8d3c4);
  if (variant === 1) {
    m.box(8, 8, 6, 1, 1, 10, COL.darkWood);
    m.box(9, 8, 11, 5, 1, 4, (x, _y, z) => (z === 13 && x > 12 ? COL.gold : 0x3f66b5)).clear(13, 8, 11);
  }
  return m;
}

const CONSTRUCTION_STEPS = 8;
/** Obergrenze des Bildspeichers in Pixeln (×4 Byte je Ebene). */
const PIXEL_BUDGET = 6_000_000;

export class SpriteStore {
  private readonly sprites = new Map<string, Sprite>();
  private readonly rasters = new Map<string, Raster>();
  /** Offene Aufträge: Funktionen laufen im Hauptthread, Datenaufträge bevorzugt im Worker. */
  private readonly jobs = new Map<string, SpriteJob | (() => Sprite)>();
  private readonly inflight = new Map<string, SpriteJob>();
  private worker: Worker | null = null;
  private clock = 0;
  private pixels = 0;

  /** Rasterdaten eines Naturobjekts (auch für das Geländebild benötigt). */
  readonly natureRaster = (key: string, variant: number): Raster | null => {
    const id = `${key}|${variant}`;
    let r = this.rasters.get(id);
    if (!r) {
      const model = key === 'marker' ? null : natureModel(key);
      if (!model && key !== 'marker') return null;
      r = rasterize(model ? model.build(variant % Math.max(1, model.variants)) : markerModel(variant));
      this.rasters.set(id, r);
    }
    return r;
  };

  readonly natureVariants = (key: string): number => (key === 'marker' ? 2 : (natureModel(key)?.variants ?? 1));

  constructor() {
    if (typeof Worker === 'undefined') return;
    try {
      const worker = new Worker(new URL('./scene/sprite-worker.ts', import.meta.url), { type: 'module' });
      worker.addEventListener('message', (e: MessageEvent<WorkerReply>) => this.receive(e.data));
      worker.addEventListener('error', () => this.dropWorker());
      this.worker = worker;
    } catch {
      this.worker = null;
    }
  }

  private receive({ key, data }: WorkerReply): void {
    const job = this.inflight.get(key);
    this.inflight.delete(key);
    if (!job || this.sprites.has(key)) return;
    this.keep(key, toSprite(data ?? runJob(job)));
  }

  /** Worker nicht verfügbar (z. B. alte Browser): Aufträge zurück in den Hauptthread. */
  private dropWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const [key, job] of this.inflight) this.jobs.set(key, job);
    this.inflight.clear();
  }

  private keep(key: string, sprite: Sprite): void {
    sprite.used = this.clock;
    this.sprites.set(key, sprite);
    this.pixels += sprite.width * sprite.height;
  }

  private request(key: string, make: SpriteJob | (() => Sprite)): Sprite | null {
    const hit = this.sprites.get(key);
    if (hit) {
      hit.used = this.clock;
      return hit;
    }
    if (!this.jobs.has(key) && !this.inflight.has(key)) this.jobs.set(key, make);
    return null;
  }

  building(type: BuildingTypeId, tier: Tier, rot: number, frame: number, variant = 0): Sprite | null {
    return this.request(`b|${type}|${tier}|${rot}|${frame}|${variant}`, { kind: 'building', type, tier, rot, frame, variant });
  }

  construction(type: BuildingTypeId, tier: Tier, rot: number, progress: number, variant = 0): Sprite | null {
    const step = Math.max(0, Math.min(CONSTRUCTION_STEPS - 1, Math.floor(progress * CONSTRUCTION_STEPS)));
    return this.request(`c|${type}|${tier}|${rot}|${step}|${variant}`, { kind: 'construction', type, tier, rot, progress: step / (CONSTRUCTION_STEPS - 1), variant });
  }

  wonder(id: WonderId, stage: number, rot: number): Sprite | null {
    if (!WONDER_MODELS[id]) return null;
    return this.request(`w|${id}|${stage}|${rot}`, { kind: 'wonder', id, stage, rot });
  }

  /** Naturobjekt; `veil` 0..1 legt den Nebelton des Umlands darüber. */
  prop(key: string, variant: number, veil: number): Sprite | null {
    const level = Math.round(veil * 12);
    return this.request(`p|${key}|${variant}|${level}`, () => {
      const r = this.natureRaster(key, variant);
      if (!r) throw new Error(`Unbekanntes Naturobjekt: ${key}`);
      if (level === 0) return rasterToSprite(r, false);
      // Schattenpixel behalten ihren Alphawert, damit sie erkannt und entfernt werden.
      return rasterToSprite({ ...r, rgba: veilRaster(r.rgba, level / 12), glow: null }, false);
    });
  }

  /** Beliebiges weiteres Sprite über denselben Zwischenspeicher. */
  custom(key: string, make: () => Raster, shadow = false): Sprite | null {
    return this.request(`x|${key}`, () => rasterToSprite(make(), shadow));
  }

  get pending(): number { return this.jobs.size + this.inflight.size; }

  /**
   * Arbeitet Aufträge ab, bis das Zeitbudget (ms) erschöpft ist. Datenaufträge gehen an den Worker;
   * mit `sync` entsteht alles sofort im Hauptthread (erstes Bild).
   */
  pump(budget: number, sync = false): void {
    this.clock++;
    const start = performance.now();
    for (const [key, job] of this.jobs) {
      if (typeof job !== 'function' && this.worker && !sync) {
        // Wenige Aufträge gleichzeitig: Was gerade sichtbar wird, kommt so schneller an die Reihe.
        if (this.inflight.size >= 3) continue;
        this.jobs.delete(key);
        this.inflight.set(key, job);
        const request: WorkerRequest = { key, job };
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker, kein Fenster
        this.worker.postMessage(request);
        continue;
      }
      if (performance.now() - start >= budget) break;
      this.jobs.delete(key);
      this.keep(key, typeof job === 'function' ? job() : toSprite(runJob(job)));
    }
    if (this.pixels > PIXEL_BUDGET) this.evict();
  }

  private evict(): void {
    const old = [...this.sprites.entries()].filter(([, s]) => this.clock - s.used > 240).sort((a, b) => a[1].used - b[1].used);
    for (const [key, s] of old) {
      if (this.pixels < PIXEL_BUDGET * 0.75) break;
      this.sprites.delete(key);
      this.pixels -= s.width * s.height;
      // Safari gibt Canvas-Speicher erst mit der Größe 0 zuverlässig frei; Breite 0 markiert das Sprite als verworfen.
      s.width = 0;
      for (const c of [s.color, s.shadow, s.glow, s.outline]) if (c) c.width = c.height = 0;
    }
  }

  /** Gibt alles frei und beendet den Worker. */
  destroy(): void {
    this.sprites.clear();
    this.rasters.clear();
    this.jobs.clear();
    this.inflight.clear();
    this.worker?.terminate();
    this.worker = null;
    this.pixels = 0;
  }
}
