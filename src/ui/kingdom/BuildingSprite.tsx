import { useEffect, useState } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import type { BuildingTypeId, WonderId } from '../../game/types';
import { constructionModel, modelFor, visualTier } from '../../gfx/models/index';
import { WONDER_MODELS } from '../../gfx/models/wonders';
import { rasterUrl } from '../../gfx/icons/url';
import { crop, noise, wave, type PixelRaster } from '../../gfx/pixel';
import { rasterize } from '../../gfx/raster';

interface Picture { url: string; width: number; height: number }
const pictures = new Map<string, Picture>();
const waiting = new Map<string, { make: () => PixelRaster; done: Set<() => void> }>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** Zeichnet je Takt ein Bild, damit Blätter sofort aufgehen und das Tippen flüssig bleibt. */
function work(): void {
  timer = null;
  const next = waiting.entries().next().value;
  if (!next) return;
  const [key, { make, done }] = next;
  waiting.delete(key);
  const raster = make();
  pictures.set(key, { url: rasterUrl(raster), width: raster.width, height: raster.height });
  for (const notify of done) notify();
  if (waiting.size > 0) timer = setTimeout(work, 0);
}

const STEPS = 8;

/** Gebäude in seiner sichtbaren Ausbaustufe, größtmöglich in ganzen Gerätepixeln; `progress` zeigt die Baustelle. */
export function BuildingSprite({ type, level = 1, progress, uid = 0, wonder, width, height, shadow = false, dim = false }: {
  type: BuildingTypeId; level?: number; /** 0..1: Neubau im Gange. */ progress?: number; /** Bestimmt die Farbvariante von Wohnhäusern. */ uid?: number;
  /** Etappe des Weltwunders statt des leeren Bauplatzes. */ wonder?: { id: WonderId; stage: number } | null;
  width: number; height: number; shadow?: boolean; dim?: boolean;
}) {
  const tier = visualTier(type, level);
  const variant = BUILDING_MAP[type].category === 'housing' ? uid % 3 : 0;
  const step = progress === undefined ? -1 : Math.min(STEPS - 1, Math.floor(progress * STEPS));
  const wonderId = wonder && wonder.stage > 0 ? wonder.id : null, wonderStage = wonder?.stage ?? 0;
  const key = `${type}|${wonderId ? `${wonderId}${wonderStage}` : tier}|${variant}|${step}|${shadow}`;
  const [, refresh] = useState(0);
  const picture = pictures.get(key);

  useEffect(() => {
    if (pictures.has(key)) return undefined;
    const notify = () => refresh((n) => n + 1);
    let job = waiting.get(key);
    if (!job) {
      const make = () => {
        const model = step >= 0 ? constructionModel(type, 0, step / (STEPS - 1), variant)
          : (wonderId && WONDER_MODELS[wonderId]?.(wonderStage)) || modelFor(type).build({ tier, frame: 0, variant });
        return crop(rasterize(model, { shadow }));
      };
      waiting.set(key, (job = { make, done: new Set() }));
    }
    const { done } = job;
    done.add(notify);
    timer ??= setTimeout(work, 0);
    return () => { done.delete(notify); };
  }, [key, type, tier, variant, step, shadow, wonderId, wonderStage]);

  if (!picture) return <span aria-hidden style={{ display: 'block', width, height, flex: 'none' }} />;
  const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const zoom = Math.max(1, Math.floor(Math.min(width / picture.width, height / picture.height) * ratio)) / ratio;
  return (
    <span aria-hidden style={{ display: 'grid', placeItems: 'end center', width, height, flex: 'none', overflow: 'hidden' }}>
      <img src={picture.url} alt="" draggable={false} style={{ width: picture.width * zoom, height: picture.height * zoom, maxWidth: 'none', imageRendering: 'pixelated', filter: dim ? 'grayscale(1) brightness(0.8) opacity(0.65)' : undefined }} />
    </span>
  );
}

let meadow: string | null = null;
/** Wiese vor fernen Hügeln: Kulisse hinter großen Gebäudebildern. */
export function meadowUrl(): string {
  if (meadow) return meadow;
  const width = 200, height = 96;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const SKY = [0x8fc4de, 0xa3d0e2, 0xb9dce4, 0xd2e8e2], GRASS = [0x6f9e48, 0x78a94e, 0x83b556, 0x67943f];
  for (let x = 0; x < width; x++) {
    const far = 30 - wave(x / 26, 3) * 13, near = 40 - wave(x / 17, 9) * 9, edge = 47 + Math.round(wave(x / 9, 5) * 2);
    for (let y = 0; y < height; y++) {
      const n = noise(x, y, 4);
      let c = SKY[Math.min(3, Math.floor(y / 11 + n * 0.35))]!;
      if (y > far) c = 0x93b7a4;
      if (y > near) c = n > 0.86 ? 0x6b9a62 : 0x79a76b;
      if (y >= edge) {
        const patch = wave(x / 13 + y / 7, 21) * 0.6 + wave(y / 6, 31) * 0.4;
        c = GRASS[patch > 0.62 ? 2 : patch < 0.34 ? 0 : 1]!;
        if (n > 0.965) c = 0xa9cf6c;
        else if (n < 0.03) c = GRASS[3]!;
        else if (n > 0.957) c = 0xf3e3a0;
      }
      rgba.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * width + x) * 4);
    }
  }
  return (meadow = rasterUrl({ width, height, rgba }));
}
