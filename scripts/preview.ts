/**
 * Render what every app would show on the clock, as a zoomed LED-style PNG.
 *   npm run preview              -> preview.png
 *   npm run preview -- out.png   -> custom path
 * Runs each enabled app's setup() and render() once with your config.
 * Animated apps (like Pip) show their first frame.
 */
import { writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { loadConfig } from "../src/core/config.js";
import { discoverApps } from "../src/core/registry.js";
import { renderContent, type Screen } from "../src/core/render.js";
import { Canvas } from "../src/core/canvas.js";
import { BIG, SMALL } from "../src/core/font.js";
import { DISPLAY, type AppContent } from "../src/core/types.js";

const out = process.argv[2] ?? "preview.png";
const config = await loadConfig();
const quiet = { info() {}, warn() {}, error: console.error };

const rows: { label: string; screens: Screen[] }[] = [];
for (const app of await discoverApps()) {
  if (config.apps[app.id]?.enabled === false) continue;
  const { enabled: _e, ...appConfig } = config.apps[app.id] ?? {};
  const notes: AppContent[] = [];
  const ctx = { config: { ...(app.defaultConfig ?? {}), ...appConfig }, log: quiet, notify: async (c: AppContent) => void notes.push(c) };
  try {
    await app.setup?.(ctx as any);
    const content = await app.render(ctx as any);
    rows.push({ label: app.id, screens: content ? renderContent(content) : [] });
    for (const n of notes) rows.push({ label: `${app.id} alert`, screens: renderContent(n, { accent: true }) });
    await app.teardown?.(ctx as any);
  } catch (err) {
    console.error(`${app.id}: ${(err as Error).message}`);
  }
}

// Layout: one row per app, up to PER_ROW screens each, LED dots at ZOOM px.
const ZOOM = 6;
const PER_ROW = 4;
const GAP = 10;
const LABEL_H = 12;
const sw = DISPLAY.width * ZOOM;
const sh = DISPLAY.height * ZOOM;
const lines = rows.flatMap((r) => {
  const chunks = [];
  for (let i = 0; i < Math.max(1, r.screens.length); i += PER_ROW) chunks.push({ label: i ? "" : r.label, screens: r.screens.slice(i, i + PER_ROW) });
  return chunks;
});
const sheet = new Canvas(GAP + PER_ROW * (sw + GAP), lines.length * (LABEL_H + sh + GAP) + GAP);
sheet.fill(0, 0, sheet.width, sheet.height, 0x2a2a2e);

lines.forEach((line, li) => {
  const top = GAP + li * (LABEL_H + sh + GAP);
  if (line.label) sheet.text(line.label.toUpperCase(), GAP, top + 2, SMALL, 0xcccccc);
  if (!line.screens.length) sheet.text("(hidden: nothing to show)", GAP, top + LABEL_H + 4, SMALL, 0x888888);
  line.screens.forEach((s, i) => {
    const ox = GAP + i * (sw + GAP);
    const oy = top + LABEL_H;
    sheet.fill(ox, oy, sw, sh, 0x050505);
    const canvas = s.canvas ?? (s.image && imageToCanvas(s.image.data, s.image.position));
    if (!canvas) {
      sheet.text("IMAGE", ox + 8, oy + 8, BIG, 0x888888);
      return;
    }
    for (let y = 0; y < DISPLAY.height; y++)
      for (let x = 0; x < DISPLAY.width; x++) {
        const c = canvas.get(x, y);
        // Round-ish LED: a (ZOOM-1) square with clipped corners; unlit LEDs faintly visible.
        const col = c || 0x141414;
        for (let j = 0; j < ZOOM - 1; j++)
          for (let k = 0; k < ZOOM - 1; k++) {
            const corner = (j === 0 || j === ZOOM - 2) && (k === 0 || k === ZOOM - 2);
            if (!corner) sheet.set(ox + x * ZOOM + k, oy + y * ZOOM + j, col);
          }
      }
  });
});

writeFileSync(out, sheet.toPng());
console.log(`wrote ${out} (${rows.length} app rows)`);

/** Draws a PNG or GIF data URL (first frame of a GIF) onto a blank 52x16 canvas. */
function imageToCanvas(dataUrl: string, [ox, oy]: [number, number]): Canvas | undefined {
  const m = dataUrl.match(/^data:image\/(png|gif);base64,(.*)$/);
  if (!m) return undefined;
  const buf = Buffer.from(m[2], "base64");
  const img = m[1] === "gif" ? decodeGifFirstFrame(buf) : decodePng(buf);
  if (!img) return undefined;
  const c = new Canvas();
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) c.set(ox + x, oy + y, img.px[y * img.w + x]);
  return c;
}

type Decoded = { w: number; h: number; px: Uint32Array };

function decodeGifFirstFrame(g: Buffer): Decoded | undefined {
  let p = 10;
  const flags = g[p];
  p += 3;
  let palette: number[] = [];
  const readPalette = (size: number) => {
    const pal = [];
    for (let i = 0; i < size; i++, p += 3) pal.push((g[p] << 16) | (g[p + 1] << 8) | g[p + 2]);
    return pal;
  };
  if (flags & 0x80) palette = readPalette(1 << ((flags & 7) + 1));
  let transparent = -1;
  while (p < g.length && g[p] !== 0x3b) {
    if (g[p] === 0x21) {
      if (g[p + 1] === 0xf9 && g[p + 3] & 1) transparent = g[p + 6];
      p += 2;
      while (g[p]) p += g[p] + 1;
      p++;
      continue;
    }
    if (g[p] !== 0x2c) return undefined;
    const left = g.readUInt16LE(p + 1), top = g.readUInt16LE(p + 3);
    const w = g.readUInt16LE(p + 5), h = g.readUInt16LE(p + 7), local = g[p + 9];
    p += 10;
    if (local & 0x80) palette = readPalette(1 << ((local & 7) + 1));
    const min = g[p++];
    const data: number[] = [];
    while (g[p]) {
      for (let i = 1; i <= g[p]; i++) data.push(g[p + i]);
      p += g[p] + 1;
    }
    const indices = lzwDecode(data, min, w * h);
    const W = left + w, H = top + h;
    const px = new Uint32Array(W * H);
    for (let i = 0; i < indices.length; i++) {
      if (indices[i] === transparent) continue;
      px[(top + Math.floor(i / w)) * W + left + (i % w)] = palette[indices[i]] ?? 0;
    }
    return { w: W, h: H, px };
  }
  return undefined;
}

function lzwDecode(data: number[], min: number, count: number): number[] {
  const clear = 1 << min, eoi = clear + 1;
  let size = min + 1, dict: number[][] = [], prev: number[] | undefined, bit = 0;
  const reset = () => {
    dict = Array.from({ length: clear + 2 }, (_, i) => (i < clear ? [i] : []));
    size = min + 1;
    prev = undefined;
  };
  reset();
  const out: number[] = [];
  while (out.length < count && bit + size <= data.length * 8) {
    let code = 0;
    for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    const entry = dict[code] ?? (prev ? [...prev, prev[0]] : undefined);
    if (!entry) break;
    out.push(...entry);
    if (prev && dict.length < 4096) dict.push([...prev, entry[0]]);
    if (dict.length === 1 << size && size < 12) size++;
    prev = entry;
  }
  return out;
}

function decodePng(b: Buffer): Decoded | undefined {
  let p = 8, w = 0, h = 0, type = 0;
  const idat: Buffer[] = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), kind = b.toString("ascii", p + 4, p + 8), body = b.subarray(p + 8, p + 8 + len);
    if (kind === "IHDR") {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      type = body[9];
      if (body[8] !== 8 || (type !== 2 && type !== 6) || body[12]) return undefined; // 8-bit RGB/RGBA, no interlace
    } else if (kind === "IDAT") idat.push(body);
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const cur = Buffer.alloc(stride), prev = Buffer.alloc(stride);
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i], a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f] ?? 0;
      cur[i] = (x + pred) & 0xff;
    }
    for (let x = 0; x < w; x++) {
      const i = x * bpp;
      if (bpp === 4 && cur[i + 3] < 128) continue;
      px[y * w + x] = (cur[i] << 16) | (cur[i + 1] << 8) | cur[i + 2];
    }
    cur.copy(prev);
  }
  return { w, h, px };
}
