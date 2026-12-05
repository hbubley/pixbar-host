import { DISPLAY, type AppContent, type DrawCommand, type Page, type TextFragment, type TextRow } from "./types.js";
import { Canvas, rgb, type RGB } from "./canvas.js";
import { BIG, SMALL, measure, supports, type Font } from "./font.js";

/**
 * Lays app content out on the 52x16 screen ourselves, pixel by pixel, so it
 * looks the same on any firmware: proportional fonts, mixed colours, measured
 * alignment (nothing overlaps), word-wrapped pages for long text.
 */

export interface Screen {
  /** Rendered frame, or undefined when `image` is passed through as-is. */
  canvas?: Canvas;
  image?: { data: string; position: [number, number] };
  seconds: number;
}

export interface RenderOptions {
  /** Notification style: coloured bar down the left edge, text in white. */
  accent?: boolean;
}

const W = DISPLAY.width;
const H = DISPLAY.height;
const PAGE_SECONDS = 3;
const WHITE = 0xffffff;
const MARGIN = 1;

/** A run of characters sharing one colour. */
interface Run {
  t: string;
  c: RGB;
}

export function renderContent(content: AppContent, opts: RenderOptions = {}): Screen[] {
  const hasText = !!plain(content.text) || !!content.pages?.length;
  // Pre-made pictures/animations (e.g. a GIF) go to the clock untouched.
  if (content.image && !hasText) {
    return [{ image: { data: content.image.data, position: content.image.position ?? [0, 0] }, seconds: content.duration ?? 8 }];
  }

  const base = () => background(content, opts);
  const left = opts.accent ? 4 : MARGIN;

  // 1. App-designed pages (e.g. sports scoreboards).
  if (content.pages?.length) {
    return content.pages.map((p) => ({ canvas: drawPage(base(), p, left), seconds: p.seconds ?? PAGE_SECONDS }));
  }

  const runs = toRuns(content, opts);
  const text = runs.map((r) => r.t).join("");
  if (!text) return [{ canvas: base(), seconds: content.duration ?? 8 }];

  const room = W - left - MARGIN;
  const bottom = content.progress !== undefined ? H - 2 : H; // keep the progress bar clear

  // 2. Short text: one line in the big font.
  if (supports(BIG, text) && measure(BIG, text) <= room) {
    const c = base();
    const y = Math.floor((bottom - BIG.height) / 2);
    drawRuns(c, runs, opts.accent ? left : left + Math.floor((room - measure(BIG, text)) / 2), y, BIG);
    return [{ canvas: c, seconds: content.duration ?? 8 }];
  }

  // 3. Longer text: word-wrap in the small font, two lines per page.
  const lines = wrapRuns(runs, room);
  const screens: Screen[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const c = base();
    const pair = lines.slice(i, i + 2);
    const ys = pair.length === 1 ? [Math.floor((bottom - SMALL.height) / 2)] : [2, 9];
    pair.forEach((line, j) => {
      const w = measureRuns(line, SMALL);
      drawRuns(c, line, opts.accent ? left : left + Math.floor((room - w) / 2), ys[j], SMALL);
    });
    screens.push({ canvas: c, seconds: content.duration && lines.length <= 2 ? content.duration : PAGE_SECONDS });
  }
  return screens;
}

// ---- pieces ----

function background(content: AppContent, opts: RenderOptions): Canvas {
  const c = new Canvas();
  for (const cmd of content.draw ?? []) drawCommand(c, cmd);
  if (content.progress !== undefined) {
    const p = Math.max(0, Math.min(100, content.progress));
    c.fill(0, H - 1, W, 1, 0x222222);
    c.fill(0, H - 1, Math.round((W * p) / 100), 1, rgb(content.color ?? "#00AAFF"));
  }
  if (opts.accent) c.fill(0, 0, 2, H, rgb(content.color ?? "#FF3B30"));
  return c;
}

function drawPage(c: Canvas, page: Page, left: number): Canvas {
  const rows = page.rows.slice(0, 2);
  const ys = rows.length === 1 ? [Math.floor((H - SMALL.height) / 2)] : [2, 9];
  rows.forEach((row, i) => drawRow(c, row, ys[i], left));
  return c;
}

/** Left / centre / right parts of a row. Right wins space; left is trimmed if they'd touch. */
function drawRow(c: Canvas, row: TextRow, y: number, left: number): void {
  const rightEdge = W - MARGIN;
  let limit = rightEdge;
  if (row.right?.t) {
    const t = clean(row.right.t);
    const x = rightEdge - measure(SMALL, t);
    c.text(t, x, y, SMALL, color(row.right.c));
    limit = x - 3; // at least a 3px gap before the right-hand text
  }
  if (row.center?.t) {
    const t = fit(clean(row.center.t), limit - left);
    c.text(t, left + Math.floor((limit - left - measure(SMALL, t)) / 2), y, SMALL, color(row.center.c));
  }
  if (row.left?.t) {
    c.text(fit(clean(row.left.t), limit - left), left, y, SMALL, color(row.left.c));
  }
}

/** Trim text until it fits in `width` px. */
function fit(t: string, width: number): string {
  while (t && measure(SMALL, t) > width) t = t.slice(0, -1);
  return t.trimEnd();
}

function drawRuns(c: Canvas, runs: Run[], x: number, y: number, font: Font): void {
  let first = true;
  for (const r of runs) {
    if (!r.t) continue;
    if (!first) x += font.spacing;
    first = false;
    x = c.text(r.t, x, y, font, r.c);
  }
}

function measureRuns(runs: Run[], font: Font): number {
  return measure(font, runs.map((r) => r.t).join(""));
}

/** Greedy word wrap that keeps each character's colour. */
function wrapRuns(runs: Run[], width: number): Run[][] {
  // Split into coloured words.
  type Word = Run[];
  const words: Word[] = [];
  let word: Word = [];
  for (const r of runs) {
    for (const ch of r.t) {
      if (ch === " ") {
        if (word.length) words.push(word), (word = []);
        continue;
      }
      const last = word[word.length - 1];
      if (last && last.c === r.c) last.t += ch;
      else word.push({ t: ch, c: r.c });
    }
  }
  if (word.length) words.push(word);

  const lines: Run[][] = [];
  let line: Run[] = [];
  const text = (rs: Run[]) => rs.map((r) => r.t).join("");
  for (let w of words) {
    // Hard-break words that are wider than a whole line.
    while (measure(SMALL, text(w)) > width) {
      let n = text(w).length;
      while (n > 1 && measure(SMALL, text(w).slice(0, n)) > width) n--;
      if (line.length) lines.push(line), (line = []);
      lines.push(sliceRuns(w, 0, n));
      w = sliceRuns(w, n, Infinity);
    }
    const candidate = line.length ? [...line, { t: " ", c: w[0].c }, ...w] : w;
    if (measure(SMALL, text(candidate)) <= width) line = candidate;
    else lines.push(line), (line = w);
  }
  if (line.length) lines.push(line);
  return lines;
}

function sliceRuns(runs: Run[], start: number, end: number): Run[] {
  const out: Run[] = [];
  let i = 0;
  for (const r of runs) {
    const a = Math.max(start - i, 0);
    const b = Math.min(end - i, r.t.length);
    if (b > a) out.push({ t: r.t.slice(a, b), c: r.c });
    i += r.t.length;
  }
  return out;
}

function toRuns(content: AppContent, opts: RenderOptions): Run[] {
  const fallback = opts.accent ? WHITE : color(content.color, WHITE);
  const frags: TextFragment[] = Array.isArray(content.text)
    ? content.text
    : content.text
      ? [{ t: content.text, c: "" }]
      : [];
  return frags
    .map((f) => ({ t: clean(f.t), c: f.c && !opts.accent ? color(f.c) : fallback }))
    .filter((r) => r.t);
}

function plain(text: AppContent["text"]): string {
  return Array.isArray(text) ? text.map((f) => f.t).join("") : (text ?? "");
}

function color(c: string | undefined, fallback: RGB = WHITE): RGB {
  return c ? rgb(c) : fallback;
}

/** Map typography to what the fonts have; drop anything else. */
export function clean(s: string): string {
  return s
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−·•|]/g, "-")
    .replace(/…/g, "...")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function drawCommand(c: Canvas, cmd: DrawCommand): void {
  if ("dp" in cmd) c.set(cmd.dp[0], cmd.dp[1], rgb(cmd.dp[2]));
  else if ("dl" in cmd) c.line(cmd.dl[0], cmd.dl[1], cmd.dl[2], cmd.dl[3], rgb(cmd.dl[4]));
  else if ("dr" in cmd) c.rect(cmd.dr[0], cmd.dr[1], cmd.dr[2], cmd.dr[3], rgb(cmd.dr[4]));
  else if ("df" in cmd) c.fill(cmd.df[0], cmd.df[1], cmd.df[2], cmd.df[3], rgb(cmd.df[4]));
  else if ("dc" in cmd) c.circle(cmd.dc[0], cmd.dc[1], cmd.dc[2], rgb(cmd.dc[3]));
  else if ("dfc" in cmd) c.circle(cmd.dfc[0], cmd.dfc[1], cmd.dfc[2], rgb(cmd.dfc[3]), true);
  else if ("dt" in cmd) c.text(clean(cmd.dt[2]), cmd.dt[0], cmd.dt[1], SMALL, rgb(cmd.dt[3]));
}
