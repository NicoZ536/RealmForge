import type { PixelRaster } from '../pixel';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]!) & 255]! ^ (c >>> 8);
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** Unkomprimiertes PNG ohne DOM – Rückfallebene, falls keine Zeichenfläche verfügbar ist. */
export function plainPng({ width, height, rgba }: PixelRaster): Uint8Array {
  const line = width * 4 + 1, raw = new Uint8Array(line * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * line + 1);
  const blocks = Math.max(1, Math.ceil(raw.length / 65535)), zlib = new Uint8Array(raw.length + blocks * 5 + 6);
  zlib.set([0x78, 0x01]);
  let o = 2, a = 1, b = 0;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, (i + 1) * 65535), n = part.length;
    zlib.set([i === blocks - 1 ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255], o);
    zlib.set(part, o + 5);
    o += n + 5;
  }
  for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
  zlib.set([b >> 8, b & 255, a >> 8, a & 255], o);

  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  head.set([8, 6], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

let context: CanvasRenderingContext2D | null | undefined;
/** Data-URL eines Rasters; nutzt die Zeichenfläche des Browsers, wenn vorhanden. */
export function rasterUrl(raster: PixelRaster): string {
  if (context === undefined) {
    try {
      context = typeof ImageData === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    } catch {
      context = null;
    }
  }
  if (context) {
    const { canvas } = context;
    canvas.width = raster.width;
    canvas.height = raster.height;
    context.putImageData(new ImageData(new Uint8ClampedArray(raster.rgba), raster.width, raster.height), 0, 0);
    return canvas.toDataURL('image/png');
  }
  let text = '';
  for (const byte of plainPng(raster)) text += String.fromCharCode(byte);
  return `data:image/png;base64,${btoa(text)}`;
}
