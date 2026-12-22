import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { TroopId } from '../../game/types';
import { TROOP_MAP } from '../../game/data/troops';
import { rasterUrl } from '../../gfx/icons/url';
import { Pix, type PixelRaster } from '../../gfx/pixel';
import { FIGURE_H, trooper, type Pose, type Team } from './figures';
import type { SceneKey } from './paint-jobs';
import { paint } from './painter';
import css from './map.module.css';

const urls = new Map<string, string>();
function urlOf(key: string, make: () => PixelRaster): string {
  let hit = urls.get(key);
  if (!hit) urls.set(key, (hit = rasterUrl(make())));
  return hit;
}

const scenes = new Map<SceneKey, Promise<void>>();
/** Lässt ein Bild höchstens einmal malen, auch wenn mehrere Stellen zugleich danach fragen. */
function load(scene: SceneKey): Promise<void> {
  let hit = scenes.get(scene);
  if (!hit) scenes.set(scene, (hit = paint({ kind: 'scene', scene }).then((raster) => { urlOf(scene, () => raster); })));
  return hit;
}

/** Landschaftsbild. Entsteht nach dem ersten Bildaufbau und bleibt im Speicher. */
export function SceneArt({ scene, label, className, children, style }: { scene: SceneKey; label?: string; className?: string; children?: ReactNode; style?: CSSProperties }) {
  const [, ready] = useState('');
  const url = urls.get(scene);
  useEffect(() => {
    if (urls.has(scene)) return undefined;
    let live = true;
    void load(scene).then(() => { if (live) ready(scene); });
    return () => { live = false; };
  }, [scene]);
  return (
    <div className={className ?? css.hero} role={label ? 'img' : undefined} aria-label={label} style={{ ...style, ...(url ? { backgroundImage: `url(${url})` } : {}) }}>
      {children}
    </div>
  );
}

const CROP_X = 9;
const CROP_W = 40;
/** Einzelne Figur, ganzzahlig vergrößert und auf den Körper beschnitten. */
export function Trooper({ id, team = 'us', pose = 'stand', scale = 2, className, shade }: { id: TroopId; team?: Team; pose?: Pose; scale?: number; className?: string; /** Nur als Schattenriss zeigen. */ shade?: boolean }) {
  const url = urlOf(`fig:${id}/${team}/${pose}`, () => {
    const src = trooper(id, team, pose), p = new Pix(CROP_W, FIGURE_H);
    return p.stamp(src, -CROP_X, 0);
  });
  return (
    <img src={url} alt={TROOP_MAP[id].name} draggable={false} className={className} width={CROP_W * scale} height={FIGURE_H * scale}
      style={{ width: CROP_W * scale, height: FIGURE_H * scale, flex: 'none', imageRendering: 'pixelated', transform: team === 'foe' ? 'scaleX(-1)' : undefined, filter: shade ? 'brightness(0)' : undefined, opacity: shade ? 0.42 : undefined }} />
  );
}
