import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const table = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

export function encodePng(width: number, height: number, rgba: Uint8ClampedArray): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Einfache Pixelfläche zum Zusammensetzen von Kontaktbögen und Icons. */
export class Surface {
  readonly data: Uint8ClampedArray;
  constructor(readonly width: number, readonly height: number, fill = 0x7fae4d, alpha = 255) {
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) this.data.set([(fill >> 16) & 255, (fill >> 8) & 255, fill & 255, alpha], i * 4);
  }
  blit(src: { width: number; height: number; rgba: Uint8ClampedArray }, dx: number, dy: number, scale = 1): void {
    for (let y = 0; y < src.height * scale; y++) {
      for (let x = 0; x < src.width * scale; x++) {
        const s = (Math.floor(y / scale) * src.width + Math.floor(x / scale)) * 4;
        const X = Math.round(dx) + x, Y = Math.round(dy) + y;
        if (X < 0 || Y < 0 || X >= this.width || Y >= this.height) continue;
        const a = src.rgba[s + 3]! / 255;
        if (a === 0) continue;
        const d = (Y * this.width + X) * 4;
        for (let c = 0; c < 3; c++) this.data[d + c] = src.rgba[s + c]! * a + this.data[d + c]! * (1 - a);
        this.data[d + 3] = Math.max(this.data[d + 3]!, a * 255);
      }
    }
  }
  save(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, encodePng(this.width, this.height, this.data));
  }
}
