import type { CSSProperties } from 'react';
import { type IconName, hasIcon, iconRaster } from '../../gfx/icons';
import { rasterUrl } from '../../gfx/icons/url';
import { enlarge } from '../../gfx/pixel';

interface IconProps {
  name: IconName;
  /** Kantenlänge in CSS-Pixeln. */
  size?: number;
  className?: string;
  /** Zugänglicher Name; ohne ihn gilt das Icon als Schmuck. */
  title?: string;
  style?: CSSProperties;
}

const urls = new Map<string, string>();
const warned = new Set<string>();

/**
 * Passende Bildquelle: Bei ganzzahligem Verhältnis genügt das Original. Sonst wird zunächst scharf auf das
 * nächste Vielfache vergrößert und dann vom Browser verkleinert – so bleiben alle Pixel gleich breit.
 */
function source(name: IconName, size: number): { url: string; exact: boolean } {
  const raster = iconRaster(name);
  const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const zoom = (size * ratio) / Math.max(raster.width, raster.height);
  const exact = Math.abs(zoom - Math.round(zoom)) < 0.01 && zoom >= 0.99;
  const factor = exact ? 1 : Math.max(1, Math.min(8, Math.ceil(zoom)));
  const key = `${name}@${factor}`;
  let url = urls.get(key);
  if (!url) {
    url = rasterUrl(enlarge(raster, factor));
    urls.set(key, url);
  }
  return { url, exact };
}

export function Icon({ name, size = 24, className, title, style }: IconProps) {
  if (import.meta.env?.DEV && !hasIcon(name) && !warned.has(name)) {
    warned.add(name);
    console.warn(`Unbekanntes Icon „${name}“`);
  }
  const { url, exact } = source(name, size);
  return (
    <img
      src={url}
      width={size}
      height={size}
      alt={title ?? ''}
      title={title}
      aria-hidden={title ? undefined : true}
      draggable={false}
      decoding="sync"
      className={className ? `icon ${className}` : 'icon'}
      style={{ width: size, height: size, flex: 'none', objectFit: 'contain', imageRendering: exact ? 'pixelated' : 'auto', ...style }}
    />
  );
}
