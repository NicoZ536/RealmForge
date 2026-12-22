import { useEffect, useState } from 'react';
import type { IllustrationId } from '../../game/types';
import { rasterUrl } from '../../gfx/icons/url';
import { ILLUSTRATION_HEIGHT, ILLUSTRATION_LABELS, ILLUSTRATION_WIDTH, illustrationRaster } from '../../gfx/illustrations';

const urls = new Map<IllustrationId, string>();

/** Szenenbild über die volle Breite. Es entsteht erst bei Bedarf, nach dem ersten Bildaufbau, und bleibt dann im Speicher. */
export function Illustration({ id, className }: { id: IllustrationId; className?: string }) {
  const [, setReady] = useState<IllustrationId | null>(null);
  const url = urls.get(id);

  useEffect(() => {
    if (urls.has(id)) return undefined;
    const timer = setTimeout(() => {
      urls.set(id, rasterUrl(illustrationRaster(id)));
      setReady(id);
    }, 0);
    return () => clearTimeout(timer);
  }, [id]);

  return (
    <div
      className={className ? `illustration ${className}` : 'illustration'}
      role="img"
      aria-label={ILLUSTRATION_LABELS[id]}
      style={{ width: '100%', aspectRatio: `${ILLUSTRATION_WIDTH} / ${ILLUSTRATION_HEIGHT}`, overflow: 'hidden', background: 'linear-gradient(#2a2146, #6a4a5e)' }}
    >
      {url && (
        <img src={url} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', imageRendering: 'pixelated' }} />
      )}
    </div>
  );
}
