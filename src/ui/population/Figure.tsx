import type { CSSProperties } from 'react';
import { rasterUrl } from '../../gfx/icons/url';
import { FIGURE_HEIGHT, FIGURE_WIDTH, figureRaster, figureStrip, type FigureKind } from './figures';
import s from './population.module.css';

const urls = new Map<string, string>();
function url(kind: FigureKind, mode: 'still' | 'ghost' | 'walk'): string {
  const key = `${kind}|${mode}`;
  let made = urls.get(key);
  if (!made) {
    made = rasterUrl(mode === 'walk' ? figureStrip(kind) : figureRaster(kind, 0, mode === 'ghost'));
    urls.set(key, made);
  }
  return made;
}

/** Bürgerfigur; `scale` ist ganzzahlig, damit die Pixel scharf bleiben. Schmuck, daher ohne zugänglichen Namen. */
export function Figure({ kind, scale = 2, ghost, walk, className, style }: {
  kind: FigureKind; scale?: 1 | 2 | 3 | 4; ghost?: boolean; walk?: boolean; className?: string; style?: CSSProperties;
}) {
  const width = FIGURE_WIDTH * scale, height = FIGURE_HEIGHT * scale;
  return (
    <span className={`${s.figure} ${className ?? ''}`} style={{ width, height, ...style }} aria-hidden>
      <img src={url(kind, walk ? 'walk' : ghost ? 'ghost' : 'still')} width={walk ? width * 4 : width} height={height} alt="" draggable={false} decoding="sync" className={walk ? s.steps : undefined} />
    </span>
  );
}

/** Reihe kleiner Figuren: besetzte Stellen farbig, offene als Schattenriss. Bei vielen Stellen steht jede Figur für mehrere. */
export function FigureRow({ kind, filled, total, max = 10 }: { kind: FigureKind; filled: number; total: number; max?: number }) {
  const seats = Math.min(max, total);
  const shown = total <= max ? filled : filled >= total ? seats : filled === 0 ? 0 : Math.min(seats - 1, Math.max(1, Math.round((filled / total) * seats)));
  return (
    <span className={s.seats} aria-hidden>
      {Array.from({ length: seats }, (_, i) => <Figure key={i} kind={kind} scale={1} ghost={i >= shown} />)}
    </span>
  );
}
