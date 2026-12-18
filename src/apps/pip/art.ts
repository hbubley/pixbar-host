import { Canvas, rgb, type RGB } from "../../core/canvas.js";
import { DISPLAY } from "../../core/types.js";
import type { PipEyeStyle, PipLook, PipShape, PipStyle, PipTop } from "./types.js";

/**
 * Shared pieces for Pip's scenes: palette, loop timing helpers and the Pip
 * sprite itself. Every scene is a seamless loop of FRAMES ticks, so all
 * motion uses periods that divide FRAMES.
 */

/**
 * Animation is written on a timeline of FRAMES ticks per loop. The clock
 * takes GIFs of at most 50 frames, so every TICK_STEP-th tick becomes a frame.
 */
export const FRAMES = 80;
export const TICK_STEP = 2;
export const GIF_FRAMES = FRAMES / TICK_STEP;
export const FRAME_MS = 200;

export const W = DISPLAY.width;
export const H = DISPLAY.height;
/** First ground row. */
export const GROUND = 14;
export const PIP_W = 9;
export const PIP_H = 9;
/** Pip's top row when standing on the ground. */
export const PIP_TOP = GROUND - PIP_H;

export const C = {
  body: rgb("#C8BFB0"), // creamy grey
  shade: rgb("#8A8276"),
  shine: rgb("#FFFFFF"),
  cheek: rgb("#FF7A9A"),
  eye: rgb("#1C0E06"),
  mouth: rgb("#5A2A1A"),
  sprout: rgb("#6BE04A"),
  feet: rgb("#6A6058"),
  scarf: rgb("#E2333F"),
  scarfDark: rgb("#9E1C28"),
  leaf: rgb("#3FB83A"),
  leafDark: rgb("#23762A"),
  stem: rgb("#6A4A1A"),
  wood: rgb("#7A4A1E"),
  woodDark: rgb("#4A2A0E"),
  grass: rgb("#1D5E22"),
  grassLight: rgb("#2F8F35"),
  dirt: rgb("#3A220E"),
  snow: rgb("#C8D2E8"),
  snowShade: rgb("#6A7290"),
  sun: rgb("#FFC23A"),
  ray: rgb("#C8781E"),
  moon: rgb("#F4E6A8"),
  star: rgb("#FFFFFF"),
  starDim: rgb("#34344E"),
  rain: rgb("#4F7DFF"),
  rainDim: rgb("#24408A"),
  puddle: rgb("#16306E"),
  ripple: rgb("#5C8CFF"),
  water: rgb("#1A3A7A"),
  waterLight: rgb("#3A6AC8"),
  flake: rgb("#FFFFFF"),
  flakeDim: rgb("#8A92B0"),
  bolt: rgb("#FFF7B0"),
  flash: rgb("#1C1C34"),
  firefly: rgb("#CFFF6A"),
  fireflyDim: rgb("#3E5A1C"),
  lantern: rgb("#FFC870"),
  lanternCore: rgb("#FFF2C8"),
  glow: rgb("#3A2208"),
  fireCore: rgb("#FFF2A0"),
  fire: rgb("#FFB020"),
  fireRed: rgb("#FF4A10"),
  ember: rgb("#C83008"),
  mote: rgb("#7FF2DE"),
  moteDim: rgb("#2A6A60"),
  zed: rgb("#9AA2E8"),
  zedDim: rgb("#4A4E88"),
  note: rgb("#FFE45A"),
  temp: rgb("#C8D0E0"),
  tempNight: rgb("#6A7294"),
  cup: rgb("#E6E6E6"),
  tea: rgb("#B06A2A"),
  steam: rgb("#5A5A6A"),
  tree: rgb("#1F7A35"),
  treeDark: rgb("#125024"),
  trunk: rgb("#5A3410"),
  pumpkin: rgb("#FF7A12"),
  pumpkinFace: rgb("#FFE45A"),
  butterfly: rgb("#9ADCFF"),
  bird: rgb("#E2733A"),
  birdDark: rgb("#2A1A2A"),
  berry: rgb("#E8243A"),
  bush: rgb("#2A8A3A"),
  ball: rgb("#FF4A4A"),
  ballLight: rgb("#FFFFFF"),
  kite: rgb("#FF4A8A"),
  kiteDark: rgb("#2AA8E8"),
  string: rgb("#8A8A8A"),
  bubble: rgb("#8AE8FF"),
  bubbleDim: rgb("#3A7A9A"),
  can: rgb("#5AA8C8"),
  jar: rgb("#8AA8B8"),
  fish: rgb("#FF9A3A"),
  owl: rgb("#8A6A4A"),
  owlLight: rgb("#C8A87A"),
  owlEye: rgb("#FFD23A"),
  marsh: rgb("#F4EAD8"),
  acorn: rgb("#C8862A"),
  stone: rgb("#8E8EA0"),
  stoneLight: rgb("#C4C4D2"),
  seed: rgb("#F4F4F4"),
  seedDim: rgb("#7A7A80"),
  flowerPink: rgb("#FF6FAE"),
  flowerYellow: rgb("#FFE45A"),
  flowerWhite: rgb("#EDEDED"),
};

const TAU = Math.PI * 2;
/** Phase 0..1 through a loop of `period` frames (period should divide FRAMES). */
export const phase = (f: number, period = FRAMES) => (((f % period) + period) % period) / period;
export const wave = (f: number, period = FRAMES, offset = 0) => Math.sin(TAU * (phase(f, period) + offset));
/** 0 -> 1 -> 0 over a period, eased at both ends. */
export const swing = (f: number, period = FRAMES, offset = 0) => (1 - Math.cos(TAU * (phase(f, period) + offset))) / 2;
/** Linear 0..1 progress of f through the frame window [from, to). */
export const span = (f: number, from: number, to: number) => Math.min(1, Math.max(0, (f - from) / (to - from)));
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/** A position along a back-and-forth path, plus which way it is heading. */
export function pace(f: number, a: number, b: number, period = FRAMES, offset = 0): { x: number; dir: -1 | 0 | 1 } {
  const x = Math.round(a + (b - a) * swing(f, period, offset));
  const next = a + (b - a) * swing(f + 1, period, offset);
  const prev = a + (b - a) * swing(f - 1, period, offset);
  const d = next - prev;
  return { x, dir: Math.abs(d) < 0.15 ? 0 : d > 0 ? 1 : -1 };
}

/**
 * A walk through keyframes [frame, x], looping back to the first. Pip
 * eases between them and faces the way he's going.
 */
export function route(f: number, keys: [frame: number, x: number][]): { x: number; dir: -1 | 0 | 1; moving: boolean } {
  const t = ((f % FRAMES) + FRAMES) % FRAMES;
  for (let i = 0; i < keys.length; i++) {
    const [f0, x0] = keys[i];
    const [f1raw, x1] = keys[(i + 1) % keys.length];
    const f1 = i + 1 < keys.length ? f1raw : f1raw + FRAMES;
    const tt = t < f0 ? t + FRAMES : t;
    if (tt >= f0 && tt < f1) {
      const p = easeInOut((tt - f0) / (f1 - f0));
      const moving = x0 !== x1;
      return { x: Math.round(x0 + (x1 - x0) * p), dir: !moving ? 0 : x1 > x0 ? 1 : -1, moving };
    }
  }
  return { x: keys[0][1], dir: 0, moving: false };
}

/** A hop: 0 on the ground, up to `height` mid-air, over `period` frames. */
export const hop = (f: number, period: number, height: number) => Math.round(height * Math.sin(Math.PI * phase(f, period)));

export function blend(a: RGB, b: RGB, t: number): RGB {
  const ch = (v: RGB, s: number) => (v >> s) & 0xff;
  const mix = (s: number) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t) << s;
  return mix(16) | mix(8) | mix(0);
}

export function sprite(c: Canvas, x: number, y: number, rows: string[], colors: Record<string, RGB>): void {
  rows.forEach((row, j) => [...row].forEach((ch, i) => colors[ch] !== undefined && c.set(x + i, y + j, colors[ch])));
}

// ---- Pip ----

/** Body outlines, 9 wide; rows 0-7 (feet go on row 8). "P" marks the cheeks. */
export const PIP_SHAPES: Record<PipShape, { label: string; rows: string[] }> = {
  round: {
    label: "Round",
    rows: [".........", ".........", "..OOOOO..", ".OOOOOOO.", "OOOOOOOOO", "OOOOOOOOO", "OPOOOOOPO", ".OOOOOOO."],
  },
  egg: {
    label: "Egg",
    rows: [".........", "...OOO...", "..OOOOO..", ".OOOOOOO.", ".OOOOOOO.", "OOOOOOOOO", "OPOOOOOPO", ".OOOOOOO."],
  },
  chubby: {
    label: "Chubby",
    rows: [".........", ".........", ".........", ".OOOOOOO.", "OOOOOOOOO", "OOOOOOOOO", "OPOOOOOPO", "OOOOOOOOO"],
  },
  square: {
    label: "Square",
    rows: [".........", ".........", ".OOOOOOO.", ".OOOOOOO.", ".OOOOOOO.", ".OOOOOOO.", ".POOOOOP.", ".OOOOOOO."],
  },
  cat: {
    label: "Cat ears",
    rows: [".........", ".O.....O.", ".OOOOOOO.", ".OOOOOOO.", "OOOOOOOOO", "OOOOOOOOO", "OPOOOOOPO", ".OOOOOOO."],
  },
  ghost: {
    label: "Wispy",
    rows: [".........", ".........", "..OOOOO..", ".OOOOOOO.", "OOOOOOOOO", "OOOOOOOOO", "OPOOOOOPO", "OO.OOO.OO"],
  },
};

export const PIP_TOPS: Record<PipTop, string> = {
  sprout: "Sprout",
  flower: "Flower",
  leaf: "Big leaf",
  mushroom: "Mushroom cap",
  antenna: "Glowing antenna",
  none: "Nothing",
};

export const PIP_EYES: Record<PipEyeStyle, string> = {
  big: "Big and shiny",
  dots: "Little dots",
  tall: "Tall ovals",
  sleepy: "Sleepy",
};

export const DEFAULT_STYLE: PipStyle = {
  shape: "round",
  top: "sprout",
  eyes: "big",
  body: C.body,
  cheek: C.cheek,
  topColor: C.sprout,
  eye: C.eye,
  cheeks: true,
};

const FEET_STAND = "..F...F..";
const FEET_STEP = "...F.F...";

/** First body row of a shape (where the head decoration sits on top). */
export const headRow = (shape: PipShape) => PIP_SHAPES[shape].rows.findIndex((r) => r.includes("O"));

/** Draw Pip with his top-left at (x, y). */
export function pip(c: Canvas, x: number, y: number, look: PipLook, style: PipStyle = DEFAULT_STYLE): void {
  const rows = (PIP_SHAPES[style.shape] ?? PIP_SHAPES.round).rows;
  const feet = blend(style.body, 0, 0.5);
  const map: Record<string, RGB> = { O: style.body, P: style.cheeks ? style.cheek : style.body };
  // Stretching: everything above the cheeks rises a row, so he looks taller.
  const lift = look.stretch ? 1 : 0;
  rows.forEach((row, j) => {
    const yy = y + j - (j <= 5 ? lift : 0);
    [...row].forEach((ch, i) => map[ch] !== undefined && c.set(x + i, yy, map[ch]));
    if (lift && j === 5) [...row].forEach((ch, i) => map[ch] !== undefined && c.set(x + i, y + j, map[ch]));
  });
  if (!look.airborne) sprite(c, x, y + 8, [look.step ? FEET_STEP : FEET_STAND], { F: feet });
  headTop(c, x, y + headRow(style.shape) - lift, look.sproutSway, style);

  const ey = y - lift + (look.lookUp ? 3 : 4);
  for (const ex of [2, 5]) {
    const px = x + ex + look.lookX;
    if (look.eyes !== "open") {
      // Blink or sleep: a closed-eye line.
      c.set(px, y + 5 - lift, style.eye);
      c.set(px + 1, y + 5 - lift, style.eye);
    } else if (style.eyes === "dots") {
      c.set(px + (ex === 2 ? 1 : 0), ey + 1, style.eye);
    } else if (style.eyes === "tall") {
      c.set(px + (ex === 2 ? 1 : 0), ey, style.eye);
      c.set(px + (ex === 2 ? 1 : 0), ey + 1, style.eye);
    } else if (style.eyes === "sleepy") {
      c.set(px, ey + 1, style.eye);
      c.set(px + 1, ey + 1, style.eye);
      c.set(px + 1, ey, blend(style.body, 0, 0.35)); // heavy lid
      c.set(px, ey, blend(style.body, 0, 0.35));
    } else {
      // Big 2x2 eyes with a white glint (top-left), so the face reads on LEDs.
      c.set(px, ey, C.shine);
      c.set(px + 1, ey, style.eye);
      c.set(px, ey + 1, style.eye);
      c.set(px + 1, ey + 1, style.eye);
    }
  }
  if (look.mouth) {
    c.set(x + 4 + look.lookX, y + 6, C.mouth);
    if (look.mouth === "yawn") c.set(x + 4 + look.lookX, y + 7, C.mouth);
  }
  if (look.scarf) {
    for (let i = 1; i <= 7; i++) c.set(x + i, y + 7, i % 2 ? C.scarf : C.scarfDark);
    const tail = look.lookX < 0 ? 8 : 0;
    c.set(x + tail, y + 7, C.scarf);
    c.set(x + (tail ? 9 : -1), y + 8, C.scarf);
  }
}

/** What grows on Pip's head; `h` is his top body row. */
function headTop(c: Canvas, x: number, h: number, sw: number, style: PipStyle): void {
  const col = style.topColor;
  switch (style.top) {
    case "none":
      return;
    case "flower":
      c.set(x + 4, h - 1, C.sprout);
      c.set(x + 4 + sw, h - 2, C.flowerYellow);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) c.set(x + 4 + sw + dx, h - 2 + dy, col);
      return;
    case "leaf":
      c.set(x + 4, h - 1, C.stem);
      sprite(c, x + 4 + sw, h - 3, [".LL", "LLd"], { L: col, d: blend(col, 0, 0.4) });
      return;
    case "mushroom":
      sprite(c, x + 2, h - 2, [".MwM.", "MMMMw"], { M: col, w: C.shine });
      return;
    case "antenna":
      c.set(x + 4, h - 1, C.string);
      c.set(x + 4 + sw, h - 2, C.string);
      c.set(x + 4 + sw, h - 3, sw ? col : blend(col, 0xffffff, 0.4));
      return;
    default:
      // Sprout: a tiny stem with two leaves, swaying.
      c.set(x + 4, h - 1, col);
      c.set(x + 3 + sw, h - 2, col);
      c.set(x + 5 + sw, h - 2, col);
  }
}

export function umbrella(c: Canvas, x: number, pipTop: number): void {
  // A big leaf held overhead, stem coming down beside Pip.
  const top = pipTop - 4;
  sprite(c, x - 2, top, ["....LLLLL....", "..LLLLdLLLL..", ".LLLLLdLLLLL.", "LdL..LdL..LdL"], { L: C.leaf, d: C.leafDark });
  for (let yy = top + 3; yy <= pipTop + 5; yy++) c.set(x + 9, yy, C.stem);
}

const Z = ["###", ".#.", "###"];

/** Little Zs drifting up and away from a sleeping Pip. */
export function zeds(c: Canvas, x: number, pipTop: number, f: number): void {
  for (const off of [0, 10]) {
    const t = (f + off) % 20;
    const zx = x + 9 + Math.floor(t / 5);
    const zy = pipTop - 2 - Math.floor(t / 4);
    if (zy < 0) continue;
    sprite(c, zx, zy, Z, { "#": t < 12 ? C.zed : C.zedDim });
  }
}

/** A small hand lantern whose top-left is (x, y), glowing softly. */
export function lantern(c: Canvas, x: number, y: number, f: number): void {
  const bright = wave(f, 20) > -0.3;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d >= 2 && d <= (bright ? 4 : 3) && !c.get(x + 1 + dx, y + 2 + dy)) c.set(x + 1 + dx, y + 2 + dy, C.glow);
    }
  c.set(x + 1, y - 1, C.stem);
  sprite(c, x, y, ["LLL", "LcL", "LLL"], { L: C.lantern, c: bright ? C.lanternCore : C.lantern });
}
