/** Dorfplatz hinter den Bürgerfiguren: Himmel nach Stimmung, davor die Häuser, die im Reich wirklich stehen. */
import type { BuildingTypeId } from '../../game/types';
import { iconRaster } from '../../gfx/icons';
import { type PixelRaster, Pix, bayer, blend, noise, wave } from '../../gfx/pixel';

export const BACKDROP_WIDTH = 264;
export const BACKDROP_HEIGHT = 96;
/** Unterkante der Häuserzeile. */
const GROUND = 60;

export type Weather = 'bright' | 'mild' | 'gloomy';
const SKY: Record<Weather, readonly [number, number, number]> = {
  bright: [0x6fb7e6, 0xbfe3ee, 0xfbeec2],
  mild: [0x86b2cf, 0xc3d6d6, 0xf0e2c4],
  gloomy: [0x6f7790, 0x9a9cae, 0xbdb5ac],
};

export function backdropRaster(homes: readonly BuildingTypeId[], weather: Weather, festive: boolean): PixelRaster {
  const p = new Pix(BACKDROP_WIDTH, BACKDROP_HEIGHT);
  const [top, middle, low] = SKY[weather];
  // Himmel in gerasterten Bändern
  p.fill((x, y) => {
    const t = Math.min(1, (y + (bayer(x, y) - 0.5) * 7) / GROUND);
    const step = Math.round(Math.max(0, t) * 6) / 6;
    return step < 0.5 ? blend(top, middle, step * 2) : blend(middle, low, step * 2 - 1);
  }, (m) => m.rect(0, 0, BACKDROP_WIDTH, GROUND));
  for (const [cx, cy, r] of [[34, 12, 9], [112, 8, 7], [168, 17, 10], [238, 9, 8]] as const) {
    const tone = weather === 'gloomy' ? 0x8f92a6 : 0xfffaf0;
    p.fill(tone, (m) => m.ellipse(cx, cy, r * 1.7, r * 0.34).ellipse(cx - r * 0.4, cy - r * 0.3, r * 0.7, r * 0.42).ellipse(cx + r * 0.5, cy - r * 0.2, r * 0.6, r * 0.34), { alpha: 0.85 });
  }
  // Hügelketten
  const hills = (base: number, height: number, scale: number, seed: number, tone: number) =>
    p.fill((x, y) => (bayer(x, y) > 0.72 ? blend(tone, 0xffffff, 0.1) : tone), (m) => m.where((x, y) => y > base - wave(x / scale, seed) * height, 0, 0, BACKDROP_WIDTH, GROUND + 2));
  hills(48, 26, 34, 3, weather === 'gloomy' ? 0x7d8794 : 0x8fb79a);
  hills(56, 20, 21, 9, weather === 'gloomy' ? 0x66745f : 0x6fa25e);
  // Wiese und Platz
  p.fill((x, y) => { const n = noise(x, y, 5); return n > 0.93 ? 0xa9cf67 : n < 0.1 ? 0x5f9443 : 0x74aa4f; }, (m) => m.rect(0, GROUND - 4, BACKDROP_WIDTH, BACKDROP_HEIGHT));
  p.fill((x, y) => {
    // Versetzte Pflastersteine, zum Betrachter hin größer.
    const h = y < 74 ? 3 : 4, row = Math.floor(y / h), w = h * 2 + 1, col = Math.floor((x + (row % 2) * (w >> 1)) / w);
    if (y % h === 0 || (x + (row % 2) * (w >> 1)) % w === 0) return 0xb08f62;
    return blend(0xd8bc88, 0xc2a26e, noise(col, row, 2));
  }, (m) => m.where((x, y) => y > GROUND + 5 + wave(x / 9, 4) * 3 && y < BACKDROP_HEIGHT - 3 - wave(x / 11, 8) * 3, 0, GROUND, BACKDROP_WIDTH, BACKDROP_HEIGHT));
  // Häuserzeile: hinten blasser, damit die Figuren davor klar stehen.
  const haze = weather === 'gloomy' ? 0x8b8fa0 : 0xcfe0d6;
  // Rathaus oder Schloss stehen einmal in der Mitte, die Wohnhäuser wiederholen sich ringsum.
  const landmark = homes.includes('castle') ? 'castle' : homes.includes('townhall') ? 'townhall' : null;
  const dwellings = homes.filter((h) => h !== 'castle' && h !== 'townhall');
  const row: readonly BuildingTypeId[] = dwellings.length > 0 ? dwellings : ['tent'];
  const step = 48, count = 5;
  let next = 0;
  const line = Array.from({ length: count }, (_, i) => (landmark && i === 2 ? landmark : row[next++ % row.length]!));
  const x0 = (BACKDROP_WIDTH - step * (count - 1)) / 2;
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => (b % 2) - (a % 2));
  for (const i of order) {
    const house = iconRaster(`building:${line[i]!}`);
    const back = i % 2 === 1;
    p.stamp(house, x0 + i * step - house.width / 2, GROUND + (back ? -3 : 4) - house.height, { tint: haze, amount: back ? 0.3 : 0.14, flip: i % 3 === 1 });
  }
  if (festive) {
    const flags = [0xd8392f, 0xf5b82e, 0x3d74d6, 0x55a63a];
    for (let x = 0; x < BACKDROP_WIDTH; x++) {
      const sag = Math.sin(((x % 66) / 66) * Math.PI) * 8 + 4;
      p.set(x, sag, 0x5c3a24);
      if (x % 9 < 5) p.fill(flags[Math.floor(x / 9) % 4]!, (m) => m.rect(x, sag + 1, 1, 6 - Math.abs((x % 9) - 2) * 2));
    }
  }
  return p;
}
