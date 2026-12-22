/**
 * Kontaktbogen der Icons auf dunklem Holz und hellem Pergament.
 *   npx tsx scripts/icons-sheet.ts <ausgabe.png> [präfix[,präfix…]|all] [skalierung=3] [spalten=12]
 * Skalierung 3 entspricht 24 CSS-Pixeln auf einem iPhone.
 */
import { ICON_NAMES, iconRaster } from '../src/gfx/icons';
import { Surface } from './lib/png';

const [out = '.art/icons.png', what = 'all', scaleArg = '3', colArg = '12'] = process.argv.slice(2);
const scale = Number(scaleArg), columns = Number(colArg);
const wanted = what.split(',');
const names = ICON_NAMES.filter((n) => what === 'all' || wanted.some((w) => n === w || n.startsWith(`${w}:`)));
const rasters = names.map((n) => iconRaster(n));
const cellW = (Math.max(...rasters.map((r) => r.width)) + 3) * scale, cellH = (Math.max(...rasters.map((r) => r.height)) + 3) * scale;
const rows = Math.ceil(names.length / columns);
const sheet = new Surface(cellW * columns, cellH * rows * 2, 0x3b2a22);
const light = new Surface(sheet.width, cellH * rows, 0xf0dfba);
sheet.blit({ width: light.width, height: light.height, rgba: light.data }, 0, cellH * rows);
rasters.forEach((r, i) => {
  const x = (i % columns) * cellW + (cellW - r.width * scale) / 2, y = Math.floor(i / columns) * cellH + cellH - r.height * scale - scale;
  sheet.blit(r, x, y, scale);
  sheet.blit(r, x, y + cellH * rows, scale);
});
sheet.save(out);
for (let i = 0; i < names.length; i += columns) console.log(names.slice(i, i + columns).join(' '));
