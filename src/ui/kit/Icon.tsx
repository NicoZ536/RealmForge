import type { CSSProperties } from 'react';
import { type IconName, hasIcon, iconRaster, iconReady } from '../../gfx/icons';
import { rasterUrl } from '../../gfx/icons/url';
import { enlarge, type PixelRaster } from '../../gfx/pixel';
import { usePicture } from './pictures';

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
function fit(raster: PixelRaster, size: number): { factor: number; exact: boolean } {
  const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const zoom = (size * ratio) / Math.max(raster.width, raster.height);
  const exact = Math.abs(zoom - Math.round(zoom)) < 0.01 && zoom >= 0.99;
  return { exact, factor: exact ? 1 : Math.max(1, Math.min(8, Math.ceil(zoom))) };
}

function source(name: IconName, size: number): { url: string; exact: boolean } {
  const raster = iconRaster(name);
  const { factor, exact } = fit(raster, size);
  const key = `${name}@${factor}`;
  let url = urls.get(key);
  if (!url) {
    url = rasterUrl(enlarge(raster, factor));
    urls.set(key, url);
  }
  return { url, exact };
}

export function Icon(props: IconProps) {
  const { name } = props;
  if (import.meta.env?.DEV && !hasIcon(name) && !warned.has(name)) {
    warned.add(name);
    console.warn(`Unbekanntes Icon „${name}“`);
  }
  // Gebäude sind verkleinerte Modelle und werden nachgereicht; gezeichnete Icons stehen sofort.
  return name.startsWith('building:') && !iconReady(name) ? <Late {...props} /> : <Drawn {...props} />;
}

const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/** Hält den Platz mit einem leeren Bild frei, bis das Gebäude gerechnet ist. */
function Late(props: IconProps) {
  const ready = usePicture(props.name, () => iconRaster(props.name));
  return ready ? <Drawn {...props} /> : <Drawn {...props} pending />;
}

function Drawn({ name, size = 24, className, title, style, pending = false }: IconProps & { pending?: boolean }) {
  const { url, exact } = pending ? { url: EMPTY, exact: true } : source(name, size);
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
