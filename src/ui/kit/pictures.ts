/**
 * Gebäudebilder entstehen aus Voxelmodellen und kosten je Stück bis zu 50 ms. Sie werden deshalb nie beim Rendern
 * gerechnet, sondern in kurzen Takten danach: Blätter gehen sofort auf, die Bilder füllen ihre Plätze nach.
 */
import { useEffect, useState } from 'react';
import { rasterUrl } from '../../gfx/icons/url';
import type { PixelRaster } from '../../gfx/pixel';

export interface Picture { url: string; width: number; height: number }

/** Rechenzeit je Takt; ein begonnenes Bild wird immer fertig. */
const BUDGET_MS = 8;
const pictures = new Map<string, Picture>();
const waiting = new Map<string, { make: () => PixelRaster; done: Set<() => void> }>();
let timer: ReturnType<typeof setTimeout> | null = null;

function work(): void {
  timer = null;
  const start = performance.now();
  for (const [key, { make, done }] of waiting) {
    waiting.delete(key);
    // Niemand wartet mehr: Das Blatt ist längst wieder zu.
    if (done.size === 0) continue;
    try {
      const raster = make();
      pictures.set(key, { url: rasterUrl(raster), width: raster.width, height: raster.height });
      for (const notify of done) notify();
    } catch (error) {
      // Ein misslungenes Bild bleibt leer; die übrigen dürfen nicht darauf warten.
      console.error('Bild nicht gezeichnet:', key, error);
    }
    if (performance.now() - start >= BUDGET_MS) break;
  }
  if (waiting.size > 0) timer = setTimeout(work, 0);
}

/** Bild zu `key`; undefined, solange es noch aussteht. `make` muss für denselben Schlüssel stets dasselbe liefern. */
export function usePicture(key: string, make: () => PixelRaster): Picture | undefined {
  const [, refresh] = useState(0);
  const picture = pictures.get(key);
  useEffect(() => {
    if (picture) return undefined;
    const notify = () => refresh((n) => n + 1);
    // Zwischen Rendern und Effekt für ein anderes Bauteil fertig geworden.
    if (pictures.has(key)) {
      notify();
      return undefined;
    }
    let job = waiting.get(key);
    if (!job) waiting.set(key, (job = { make, done: new Set() }));
    const { done } = job;
    done.add(notify);
    timer ??= setTimeout(work, 0);
    return () => { done.delete(notify); };
    // Der Schlüssel beschreibt `make` vollständig.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return picture;
}
