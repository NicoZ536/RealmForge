import { blend, Pix, type PixelRaster } from '../../gfx/pixel';
import { rasterUrl } from '../../gfx/icons/url';
import { Icon } from '../kit';
import s from './trophies.module.css';

const W = 36, H = 40;
/** Eisen (noch nichts errungen), Bronze, Silber, Gold, Smaragd, Amethyst. */
const METALS = [0x8b8173, 0xb8733c, 0xb9c4d2, 0xf0b93a, 0x4fae72, 0x9a6bd0] as const;
const RIBBONS = [0x6b6255, 0x8f3f34, 0x3f74b5, 0xc4483b, 0x2f7a54, 0x5b3a92] as const;

/** Medaille mit Band; `rank` 0 = leer, danach je errungener Stufe edler. */
export function medalRaster(rank: number): PixelRaster {
  const r = Math.max(0, Math.min(METALS.length - 1, rank));
  const metal = METALS[r]!, ribbon = RIBBONS[r]!;
  const p = new Pix(W, H);
  if (r > 0) {
    p.part(ribbon, (m) => m.poly([8, 24], [15, 28], [11, 39], [8.5, 35], [4, 37]), { round: 2 });
    p.part(ribbon, (m) => m.poly([28, 24], [21, 28], [25, 39], [27.5, 35], [32, 37]), { round: 2 });
  }
  // Achteckiger Rand, bei höheren Rängen mit Zacken.
  const c = 17, ring = (radius: number) => (m: Parameters<Parameters<Pix['mask']>[0]>[0]) =>
    m.where((x, y) => Math.max(Math.abs(x - 18), Math.abs(y - c), (Math.abs(x - 18) + Math.abs(y - c)) * 0.72) <= radius);
  if (r >= 3) {
    p.part(metal, (m) => {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        m.line(18, c, 18 + Math.cos(a) * 16.4, c + Math.sin(a) * 16.4, 6, 2.4);
      }
    }, { round: 2 });
  }
  p.part(metal, ring(15.4), { round: 3.2 });
  p.part(r === 0 ? 0xa79a84 : blend(metal, 0x2a1a3e, 0.62), ring(12.4), { round: 0 });
  p.fill(r === 0 ? 0x978a75 : blend(metal, 0x1c1030, 0.74), (m) => ring(12.4)(m).cut((q) => q.where((_x, y) => y > 7)), { clip: true });
  if (r >= 4) p.dots(0xffffff, 6, 9, 29, 9, 6, 25, 29, 25);
  return p.outline();
}

const urls = new Map<number, string>();
const medalUrl = (rank: number): string => {
  let url = urls.get(rank);
  if (!url) urls.set(rank, (url = rasterUrl(medalRaster(rank))));
  return url;
};

/** Medaille mit eingelegtem Symbol; alle Pixel messen `zoom` CSS-Pixel. */
export function Medal({ rank, icon, zoom = 2, dim }: { rank: number; icon: string; zoom?: number; dim?: boolean }) {
  return (
    <span className={s.medal} style={{ width: W * zoom, height: H * zoom }} data-dim={dim} aria-hidden>
      <img src={medalUrl(rank)} alt="" width={W * zoom} height={H * zoom} draggable={false} />
      <Icon name={icon} size={24 * zoom * (icon.startsWith('building:') ? 0.75 : 0.8)} />
    </span>
  );
}
