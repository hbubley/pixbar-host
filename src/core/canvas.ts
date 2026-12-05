import { deflateSync } from "node:zlib";
import { DISPLAY } from "./types.js";
import { glyph, type Font } from "./font.js";

/** 0xRRGGBB */
export type RGB = number;

export const rgb = (hex: string): RGB => parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;

/** A frame buffer the size of the clock, rendered to PNG for the stock firmware. */
export class Canvas {
  readonly px: Uint32Array;

  constructor(
    readonly width: number = DISPLAY.width,
    readonly height: number = DISPLAY.height,
  ) {
    this.px = new Uint32Array(width * height);
  }

  set(x: number, y: number, c: RGB): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) this.px[y * this.width + x] = c;
  }

  get(x: number, y: number): RGB {
    return this.px[y * this.width + x];
  }

  fill(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    this.line(x, y, x + w - 1, y, c);
    this.line(x, y + h - 1, x + w - 1, y + h - 1, c);
    this.line(x, y, x, y + h - 1, c);
    this.line(x + w - 1, y, x + w - 1, y + h - 1, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) this.set(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, c);
  }

  circle(cx: number, cy: number, r: number, c: RGB, filled = false): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (filled ? d <= r + 0.3 : Math.abs(d - r) < 0.6) this.set(cx + x, cy + y, c);
      }
  }

  /** Draw text with its top-left at (x, y). Returns the x just past the last glyph. */
  text(s: string, x: number, y: number, font: Font, c: RGB): number {
    let first = true;
    for (const ch of s) {
      const g = glyph(font, ch);
      if (!g) continue;
      if (!first) x += font.spacing;
      first = false;
      g.forEach((row, j) => [...row].forEach((p, i) => p === "#" && this.set(x + i, y + j, c)));
      x += g[0].length;
    }
    return x;
  }

  /** Encode as an 8-bit RGB PNG (the simplest form the firmware has to decode). */
  toPng(): Buffer {
    const { width: w, height: h } = this;
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
      const row = y * (w * 3 + 1);
      raw[row] = 0; // filter: none
      for (let x = 0; x < w; x++) {
        const c = this.px[y * w + x];
        raw[row + 1 + x * 3] = (c >> 16) & 0xff;
        raw[row + 2 + x * 3] = (c >> 8) & 0xff;
        raw[row + 3 + x * 3] = c & 0xff;
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit, truecolour, deflate, no filter, no interlace
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  }

  toDataUrl(): string {
    return "data:image/png;base64," + this.toPng().toString("base64");
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
