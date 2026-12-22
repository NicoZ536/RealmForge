import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { KingdomId, RegionId, TroopId } from '../../game/types';
import { TROOP_MAP } from '../../game/data/troops';
import { rasterUrl } from '../../gfx/icons/url';
import { Pix, type PixelRaster } from '../../gfx/pixel';
import { FIGURE_H, trooper, type Pose, type Team } from './figures';
import { courtScene, paradeScene, regionScene } from './scenes';
import css from './map.module.css';

const urls = new Map<string, string>();
function urlOf(key: string, make: () => PixelRaster): string {
  let hit = urls.get(key);
  if (!hit) urls.set(key, (hit = rasterUrl(make())));
  return hit;
}

export type SceneKey = `region:${RegionId}` | `sketch:${RegionId}` | `court:${KingdomId}` | 'parade';
const draw = (key: SceneKey): PixelRaster => {
  if (key === 'parade') return paradeScene();
  const [kind, id] = key.split(':') as ['region' | 'sketch' | 'court', string];
  return kind === 'court' ? courtScene(id as KingdomId) : regionScene(id as RegionId, kind === 'region');
};

/** Landschaftsbild. Entsteht nach dem ersten Bildaufbau und bleibt im Speicher. */
export function SceneArt({ scene, label, className, children, style }: { scene: SceneKey; label?: string; className?: string; children?: ReactNode; style?: CSSProperties }) {
  const [, ready] = useState('');
  const url = urls.get(scene);
  useEffect(() => {
    if (urls.has(scene)) return undefined;
    const timer = setTimeout(() => { urlOf(scene, () => draw(scene)); ready(scene); }, 0);
    return () => clearTimeout(timer);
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
