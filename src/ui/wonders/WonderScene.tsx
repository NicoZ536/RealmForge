import { useEffect, useState, type ReactNode } from 'react';
import { WONDER_MAP } from '../../game/data/wonders';
import type { WonderId } from '../../game/types';
import { rasterUrl } from '../../gfx/icons/url';
import { backdrop, BASE_DEPTH, SCENE_H, SCENE_W, TALLEST, wonderRaster } from './scenery';
import s from './wonders.module.css';

interface Picture { url: string; width: number; height: number; originX: number; originY: number }
const pictures = new Map<string, Picture>();
const skies = new Map<WonderId, string>();

/** Bilder entstehen einmal je Motiv außerhalb des Zeichnens und bleiben dann im Speicher. */
function usePictures(id: WonderId, stage: number): { sky: string | undefined; picture: Picture | undefined } {
  const [, ready] = useState('');
  const key = `${id}:${stage}`;
  useEffect(() => {
    if (pictures.has(key) && skies.has(id)) return undefined;
    const timer = setTimeout(() => {
      if (!skies.has(id)) skies.set(id, rasterUrl(backdrop(id)));
      if (!pictures.has(key)) {
        const r = wonderRaster(id, stage);
        pictures.set(key, { url: rasterUrl(r), width: r.width, height: r.height, originX: r.originX, originY: r.originY });
      }
      ready(key);
    }, 0);
    return () => clearTimeout(timer);
  }, [id, stage, key]);
  return { sky: skies.get(id), picture: pictures.get(key) };
}

/** Größter Maßstab, bei dem ein Modellpixel ganze Gerätepixel füllt. */
export function crispScale(available: number, needed: number, ratio: number): number {
  return Math.max(1, Math.floor((available / needed) * ratio)) / ratio;
}

/** Schaubild: das Wunder vor seiner Landschaft. */
export function WonderScene({ id, stage, height, children, dark }: { id: WonderId; stage: number; height: number; children?: ReactNode; /** Als Schattenriss (noch nicht freigeschaltet). */ dark?: boolean }) {
  const { sky, picture } = usePictures(id, stage);
  const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const scale = crispScale(height - 14, TALLEST, ratio);
  const label = stage === 0 ? `Bauplatz: ${WONDER_MAP[id].name}` : `${WONDER_MAP[id].name} nach Etappe ${stage}`;
  return (
    <div className={s.scene} style={{ height }} role="img" aria-label={label}>
      {sky && <img className={s.sky} src={sky} alt="" draggable={false} style={{ width: SCENE_W * 2, height: SCENE_H * 2 }} />}
      {picture && (
        <img key={picture.url} className={s.wonder} src={picture.url} alt="" draggable={false} data-dark={dark}
          style={{
            width: picture.width * scale, height: picture.height * scale, marginLeft: -picture.originX * scale,
            bottom: 14 - (picture.height - picture.originY - BASE_DEPTH) * scale,
          }} />
      )}
      {children}
    </div>
  );
}
