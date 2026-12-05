/**
 * Tiny animated-GIF encoder (no dependencies) for pixel art on the clock.
 *
 * Frames are arrays of palette indices, row by row (width * height). Index 0
 * is treated as the background. The palette holds up to 256 "#RRGGBB" colours.
 */
export interface GifOptions {
  width: number;
  height: number;
  palette: string[];
  /** Delay per frame in milliseconds (GIF resolution is 10 ms). */
  delayMs: number;
  /** 0 = loop forever. */
  loops?: number;
}

export function encodeGif(frames: Uint8Array[], opts: GifOptions): Buffer {
  const { width, height, palette, delayMs, loops = 0 } = opts;
  if (palette.length > 256) throw new Error("GIF palette can hold at most 256 colours");
  const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, palette.length))));
  const tableSize = 1 << bits;
  const out: number[] = [];
  const u16 = (n: number) => out.push(n & 0xff, (n >> 8) & 0xff);
  const ascii = (s: string) => out.push(...[...s].map((c) => c.charCodeAt(0)));

  ascii("GIF89a");
  u16(width);
  u16(height);
  out.push(0x80 | 0x70 | (bits - 1), 0, 0); // global colour table, 8-bit colour res
  for (let i = 0; i < tableSize; i++) {
    const hex = (palette[i] ?? "#000000").replace("#", "");
    out.push(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
  }
  // Loop forever (NETSCAPE2.0 application extension).
  out.push(0x21, 0xff, 0x0b);
  ascii("NETSCAPE2.0");
  out.push(0x03, 0x01);
  u16(loops);
  out.push(0x00);

  const delay = Math.max(1, Math.round(delayMs / 10));
  for (const frame of frames) {
    if (frame.length !== width * height) throw new Error("frame size doesn't match width * height");
    out.push(0x21, 0xf9, 0x04, 0x04); // graphic control: dispose = leave in place
    u16(delay);
    out.push(0x00, 0x00);
    out.push(0x2c);
    u16(0);
    u16(0);
    u16(width);
    u16(height);
    out.push(0x00); // no local colour table, not interlaced
    out.push(bits);
    const data = lzw(bits, frame);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.subarray(i, i + 255);
      out.push(chunk.length, ...chunk);
    }
    out.push(0x00);
  }
  out.push(0x3b);
  return Buffer.from(out);
}

/** Standard GIF LZW with variable code size (2..12 bits). */
function lzw(minCodeSize: number, pixels: Uint8Array): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let next = eoi + 1;
  let dict = new Map<number, number>();

  const bytes: number[] = [];
  let acc = 0;
  let accBits = 0;
  const emit = (code: number) => {
    acc |= code << accBits;
    accBits += codeSize;
    while (accBits >= 8) {
      bytes.push(acc & 0xff);
      acc >>>= 8;
      accBits -= 8;
    }
  };

  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(clear);
      dict = new Map();
      codeSize = minCodeSize + 1;
      next = eoi + 1;
    } else {
      if (next >= 1 << codeSize) codeSize++;
      dict.set(key, next++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (accBits > 0) bytes.push(acc & 0xff);
  return Uint8Array.from(bytes);
}

/** Encode drawn canvases as a looping GIF, building the palette from the colours used. */
export function encodeCanvases(frames: import("./canvas.js").Canvas[], delayMs: number): Buffer {
  const { width, height } = frames[0];
  const index = new Map<number, number>([[0, 0]]); // black first = background
  const indexed = frames.map((c) =>
    Uint8Array.from(c.px, (rgb) => {
      let i = index.get(rgb);
      if (i === undefined) {
        if (index.size >= 256) throw new Error("more than 256 colours in animation");
        i = index.size;
        index.set(rgb, i);
      }
      return i;
    }),
  );
  const palette = [...index.keys()].map((rgb) => "#" + rgb.toString(16).padStart(6, "0"));
  return encodeGif(indexed, { width, height, palette, delayMs });
}
