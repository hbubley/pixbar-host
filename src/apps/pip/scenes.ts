import { Canvas, rgb, type RGB } from "../../core/canvas.js";
import { BIG, SMALL, measure } from "../../core/font.js";
import { DISPLAY } from "../../core/types.js";
import type { Sky, Weather } from "./weather.js";

/**
 * Pip, a small forest spirit, in scenes that follow the weather, the time of
 * day and the calendar. Every scene is a seamless loop of FRAMES frames: all
 * motion uses periods that divide FRAMES.
 */

export interface SceneSpec {
  sky: Sky;
  weather: Weather;
  /** Clock text, e.g. "2:45", shown big in the top-right. */
  time?: string;
  /** Shown under the time when set. */
  temp?: number;
  /** e.g. "SAT 5"; takes turns with the temperature under the time. */
  dateLabel?: string;
  /** Holiday props (tree, pumpkin). */
  decorations?: boolean;
  /** Tea on weekend afternoons. */
  weekendTea?: boolean;
  /** Cold enough for a scarf. */
  cold?: boolean;
  date: Date;
}

export const FRAMES = 40;
export const FRAME_MS = 150;

const W = DISPLAY.width;
const H = DISPLAY.height;
const GROUND = 14; // first ground row
const PIP_X = 3;
const PIP_H = 9;

const C = {
  body: rgb("#C8BFB0"), // creamy grey
  shade: rgb("#8A8276"),
  shine: rgb("#FFFFFF"),
  cheek: rgb("#FF7A9A"),
  eye: rgb("#1C0E06"),
  sprout: rgb("#6BE04A"),
  feet: rgb("#6A6058"),
  scarf: rgb("#E2333F"),
  scarfDark: rgb("#9E1C28"),
  leaf: rgb("#3FB83A"),
  leafDark: rgb("#23762A"),
  stem: rgb("#6A4A1A"),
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
  flake: rgb("#FFFFFF"),
  flakeDim: rgb("#8A92B0"),
  bolt: rgb("#FFF7B0"),
  flash: rgb("#1C1C34"),
  firefly: rgb("#CFFF6A"),
  fireflyDim: rgb("#3E5A1C"),
  lantern: rgb("#FFC870"),
  lanternCore: rgb("#FFF2C8"),
  glow: rgb("#3A2208"),
  mote: rgb("#7FF2DE"),
  moteDim: rgb("#2A6A60"),
  zed: rgb("#9AA2E8"),
  zedDim: rgb("#4A4E88"),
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
  flowerPink: rgb("#FF6FAE"),
  flowerYellow: rgb("#FFE45A"),
  flowerWhite: rgb("#EDEDED"),
};

const TAU = Math.PI * 2;
/** Phase 0..1 through a loop of `period` frames (period should divide FRAMES). */
const phase = (f: number, period = FRAMES) => (f % period) / period;
const wave = (f: number, period = FRAMES, offset = 0) => Math.sin(TAU * (phase(f, period) + offset));

export function renderScene(spec: SceneSpec): Canvas[] {
  return Array.from({ length: FRAMES }, (_, f) => frame(spec, f));
}

function frame(s: SceneSpec, f: number): Canvas {
  const c = new Canvas();
  const night = s.sky === "night";
  const wet = s.weather === "rain" || s.weather === "storm";
  const asleep = night;
  const month = s.date.getMonth() + 1;
  const day = s.date.getDate();
  const weekend = s.date.getDay() === 0 || s.date.getDay() === 6;

  // ---- back to front ----
  sky(c, s, f);
  if (s.weather === "cloudy" || wet || s.weather === "snow") clouds(c, s, f);
  if (s.weather === "fog") fogBands(c, f, false);
  ground(c, s, f);

  if (s.decorations !== false) {
    if (month === 12 && day >= 15 && day <= 26) christmasTree(c, f);
    else if (month === 10 && day >= 24) pumpkin(c, f, night || s.sky === "dusk");
  }

  if (wet) rain(c, f, s.weather === "storm");
  if (s.weather === "snow") snow(c, f);

  // Pip: floats gently while awake, still while asleep.
  const bob = asleep ? 0 : phase(f, 20) < 0.5 ? 0 : -1;
  const pipTop = GROUND - PIP_H + bob;
  const lookUp = s.weather === "snow" && !asleep;
  const blink = !asleep && (f === 26 || f === 27);
  pip(c, PIP_X, pipTop, {
    eyes: asleep ? "closed" : blink ? "blink" : "open",
    lookX: s.weather === "clear" && s.sky === "day" && phase(f) > 0.25 && phase(f) < 0.6 ? 1 : 0,
    lookUp,
    sproutSway: asleep ? 0 : phase(f, 20) < 0.5 ? 0 : 1,
    scarf: !!s.cold || month === 12,
  });

  if (wet) umbrella(c, PIP_X, pipTop);
  if (asleep) zeds(c, PIP_X, pipTop, f);
  if (s.sky === "dusk" || s.weather === "fog") lantern(c, PIP_X + 10, f);
  else if (s.weekendTea !== false && weekend && s.sky === "day" && !wet && s.weather !== "snow") tea(c, PIP_X + 11, f);

  if ((night || s.sky === "dusk") && !wet && s.weather !== "snow") fireflies(c, f);
  if (s.sky === "day" && s.weather === "clear") butterfly(c, f);
  if (s.sky === "dawn" || s.weather === "fog") motes(c, f);
  if (s.weather === "fog") fogBands(c, f, true);

  infoPanel(c, s, night, f);
  if (s.weather === "storm") lightning(c, f);
  return c;
}

// ---- Pip ----

interface PipLook {
  eyes: "open" | "blink" | "closed";
  lookX: number;
  lookUp: boolean;
  sproutSway: number;
  scarf: boolean;
}

const PIP_BODY = [
  ".........", // sprout drawn separately
  ".........",
  "..OOOOO..",
  ".OOOOOOO.",
  "OOOOOOOOO",
  "OOOOOOOOO",
  "OPOOOOOPO",
  ".OOOOOOO.",
  "..F...F..",
];

function pip(c: Canvas, x: number, y: number, look: PipLook): void {
  const map: Record<string, RGB> = { O: C.body, S: C.shine, P: C.cheek, o: C.shade, F: C.feet };
  PIP_BODY.forEach((row, j) => [...row].forEach((ch, i) => map[ch] !== undefined && c.set(x + i, y + j, map[ch])));
  // Sprout: a tiny stem with two leaves, swaying.
  const sw = look.sproutSway;
  c.set(x + 4, y + 1, C.sprout);
  c.set(x + 3 + sw, y, C.sprout);
  c.set(x + 5 + sw, y, C.sprout);
  // Big 2x2 eyes with a white glint (top-left), so the face reads on LEDs.
  const ey = y + (look.lookUp ? 3 : 4);
  for (const ex of [2, 5]) {
    const px = x + ex + look.lookX;
    if (look.eyes === "open") {
      c.set(px, ey, C.shine);
      c.set(px + 1, ey, C.eye);
      c.set(px, ey + 1, C.eye);
      c.set(px + 1, ey + 1, C.eye);
    } else {
      // Blink or sleep: a closed-eye line.
      c.set(x + ex, y + 5, C.eye);
      c.set(x + ex + 1, y + 5, C.eye);
    }
  }
  if (look.scarf) {
    for (let i = 1; i <= 7; i++) c.set(x + i, y + 7, i % 2 ? C.scarf : C.scarfDark);
    c.set(x, y + 7, C.scarf);
    c.set(x - 1, y + 8, C.scarf);
  }
}

function umbrella(c: Canvas, x: number, pipTop: number): void {
  // A big leaf held overhead, stem coming down beside Pip.
  const top = pipTop - 4;
  const rows = ["....LLLLL....", "..LLLLdLLLL..", ".LLLLLdLLLLL.", "LdL..LdL..LdL"];
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === "L") c.set(x - 2 + i, top + j, C.leaf);
      if (ch === "d") c.set(x - 2 + i, top + j, C.leafDark);
    }),
  );
  for (let yy = top + 3; yy <= pipTop + 5; yy++) c.set(x + 9, yy, C.stem);
}

function zeds(c: Canvas, x: number, pipTop: number, f: number): void {
  const Z = ["###", ".#.", "###"];
  for (const off of [0, 10]) {
    const t = (f + off) % 20;
    const zx = x + 9 + Math.floor(t / 5);
    const zy = pipTop - 2 - Math.floor(t / 4);
    if (zy < 0) continue;
    const col = t < 12 ? C.zed : C.zedDim;
    Z.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && c.set(zx + i, zy + j, col)));
  }
}

function lantern(c: Canvas, x: number, f: number): void {
  const bright = wave(f, 20) > -0.3;
  // Soft glow first, then the lantern on top.
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d >= 2 && d <= (bright ? 4 : 3) && !c.get(x + 1 + dx, 11 + dy)) c.set(x + 1 + dx, 11 + dy, C.glow);
    }
  c.set(x + 1, 8, C.stem);
  c.set(x, 9, C.lantern);
  c.set(x + 1, 9, C.lantern);
  c.set(x + 2, 9, C.lantern);
  c.set(x, 10, C.lantern);
  c.set(x + 1, 10, bright ? C.lanternCore : C.lantern);
  c.set(x + 2, 10, C.lantern);
  c.set(x, 11, C.lantern);
  c.set(x + 1, 11, C.lantern);
  c.set(x + 2, 11, C.lantern);
  c.set(x + 1, 12, C.stem);
  c.set(x + 1, 13, C.stem);
}

function tea(c: Canvas, x: number, f: number): void {
  c.set(x, 12, C.cup);
  c.set(x + 1, 12, C.tea);
  c.set(x + 2, 12, C.cup);
  c.set(x + 3, 12, C.cup);
  c.set(x, 13, C.cup);
  c.set(x + 1, 13, C.cup);
  c.set(x + 2, 13, C.cup);
  for (const off of [0, 5]) {
    const t = (f + off) % 10;
    const sy = 11 - Math.floor(t / 2);
    c.set(x + 1 + (Math.floor(t / 3) % 2), sy, C.steam);
  }
}

// ---- sky ----

const STARS: [number, number][] = [
  [15, 1], [19, 5], [27, 1], [29, 6], [14, 7], [25, 8], [17, 9], [30, 10], [34, 9], [23, 0],
];

function sky(c: Canvas, s: SceneSpec, f: number): void {
  const clearish = s.weather === "clear" || s.weather === "cloudy";
  if (s.sky === "night" && clearish) {
    STARS.forEach(([x, y], i) => c.set(x, y, (f + i * 7) % 20 < 3 ? C.star : C.starDim));
    if (s.weather === "clear") {
      c.circle(21, 3, 3, C.moon, true);
      c.circle(22, 2, 3, 0, true); // carve the crescent
    }
  }
  if (s.sky === "dawn" || s.sky === "dusk") {
    const bands = s.sky === "dusk" ? ["#2A0E22", "#4A1A1E", "#6A2A12"] : ["#2A1430", "#5A2A3A", "#8A4A3A"];
    bands.forEach((hex, i) => {
      for (let x = 0; x < W; x++) if ((x + i) % 2 === 0 || i === 2) c.set(x, 11 + i, rgb(hex));
    });
    if (clearish) {
      // Striped half-sun sitting on the horizon.
      const top = rgb(s.sky === "dusk" ? "#FFB23A" : "#FFD27A");
      const low = rgb(s.sky === "dusk" ? "#FF5A2A" : "#FF8A5A");
      for (let dy = -4; dy <= 0; dy++) {
        if (dy === -1 || dy === -3) continue; // stripes
        const half = Math.floor(Math.sqrt(16 - dy * dy));
        for (let dx = -half; dx <= half; dx++) c.set(24 + dx, 13 + dy, dy < -2 ? top : low);
      }
    }
  }
  if (s.sky === "day" && s.weather === "clear") {
    c.circle(21, 4, 2, C.sun, true);
    const rays = phase(f, 20) < 0.5 ? [[0, -4], [0, 4], [-4, 0], [4, 0]] : [[-3, -3], [3, -3], [-3, 3], [3, 3]];
    for (const [dx, dy] of rays) c.set(21 + dx, 4 + dy, C.ray);
  }
}

const CLOUD_SMALL = [".##.", "####"];
const CLOUD_BIG = ["..###..", ".#####.", "#######"];

function clouds(c: Canvas, s: SceneSpec, f: number): void {
  const dark = s.weather === "rain" || s.weather === "storm";
  const night = s.sky === "night";
  const col = rgb(night ? "#262A3C" : dark ? "#3A4052" : "#6A7084");
  const hi = rgb(night ? "#353A52" : dark ? "#4E5568" : "#9AA0B4");
  const list: [string[], number, number][] = dark
    ? [[CLOUD_BIG, 13, 0], [CLOUD_BIG, 20, 1], [CLOUD_SMALL, 27, 0]]
    : [[CLOUD_BIG, 15, 1], [CLOUD_SMALL, 25, 4]];
  list.forEach(([shape, x0, y0], i) => {
    const x = x0 + Math.round(2 * wave(f, FRAMES, i * 0.3));
    shape.forEach((row, j) => [...row].forEach((ch, k) => ch === "#" && c.set(x + k, y0 + j, j === 0 ? hi : col)));
  });
}

// ---- ground ----

const FLOWERS: [number, RGB][] = [
  [18, C.flowerPink],
  [22, C.flowerYellow],
  [27, C.flowerWhite],
  [33, C.flowerPink],
  [39, C.flowerYellow],
  [46, C.flowerWhite],
];

function ground(c: Canvas, s: SceneSpec, f: number): void {
  const snowy = s.weather === "snow";
  for (let x = 0; x < W; x++) {
    if (snowy) {
      c.set(x, GROUND, C.snow);
      c.set(x, GROUND + 1, x % 5 === 0 ? C.snow : C.snowShade);
    } else {
      c.set(x, GROUND, (x * 7) % 5 === 0 ? C.grassLight : C.grass);
      c.set(x, GROUND + 1, C.dirt);
    }
  }
  const wet = s.weather === "rain" || s.weather === "storm";
  if (wet) {
    for (let x = 19; x <= 28; x++) c.set(x, GROUND, C.puddle);
    const r = Math.floor(phase(f, 10) * 4);
    c.set(23 - r, GROUND, C.ripple);
    c.set(24 + r, GROUND, C.ripple);
  }
  if (!snowy && !wet && (s.sky === "day" || s.sky === "dawn")) {
    FLOWERS.forEach(([x, col], i) => {
      c.set(x, GROUND - 1, C.grassLight);
      c.set(x + (wave(f, FRAMES, i * 0.2) > 0.6 ? 1 : 0), GROUND - 2, col);
    });
  }
}

// ---- weather particles ----

function rain(c: Canvas, f: number, heavy: boolean): void {
  const n = heavy ? 20 : 13;
  for (let i = 0; i < n; i++) {
    const x = 13 + ((i * 17) % 39);
    const y = (((i * 11) % 16) + f * 2) % 16;
    if (y < GROUND) {
      c.set(x, y, C.rain);
      if (y > 0) c.set(x, y - 1, C.rainDim);
    } else c.set(x, GROUND - 1, C.rainDim); // splash
  }
}

function snow(c: Canvas, f: number): void {
  for (let i = 0; i < 16; i++) {
    const x0 = (i * 13) % W;
    const y = Math.floor(((i * 7) % 16) + f * 0.4) % 16;
    const x = x0 + Math.round(wave(f, FRAMES, i * 0.17));
    if (y < GROUND) c.set(x, y, i % 3 ? C.flake : C.flakeDim);
  }
}

function fogBands(c: Canvas, f: number, front: boolean): void {
  const rows = front ? [10, 12] : [2, 5, 8];
  rows.forEach((y, i) => {
    const off = Math.round(3 * wave(f, FRAMES, i * 0.25));
    for (let x = 0; x < W; x++) {
      if ((x + off + i * 4) % 11 >= 7) continue;
      const cur = c.get(x, y);
      if (front) c.set(x, y, cur ? blend(cur, 0x4a4a58, 0.55) : 0x34343f);
      else if (!cur) c.set(x, y, 0x2a2a36);
    }
  });
}

function lightning(c: Canvas, f: number): void {
  if (f !== 18 && f !== 21) return;
  if (f === 18) for (let i = 0; i < c.px.length; i++) if (!c.px[i]) c.px[i] = C.flash;
  const path = [[27, 0], [25, 3], [27, 5], [24, 8], [26, 10], [23, 13]];
  for (let i = 0; i < path.length - 1; i++) c.line(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], C.bolt);
}

// ---- little lives ----

function fireflies(c: Canvas, f: number): void {
  const flies: [number, number, number, number, number][] = [
    [18, 7, 3, 2, 0.0],
    [24, 10, 3, 2, 0.35],
    [28, 5, 2, 2, 0.6],
    [36, 12, 4, 1, 0.15],
    [15, 11, 2, 2, 0.8],
  ];
  flies.forEach(([cx, cy, rx, ry, ph], i) => {
    const x = cx + Math.round(rx * wave(f, FRAMES, ph));
    const y = cy + Math.round(ry * wave(f, 20, ph + 0.25));
    c.set(x, y, wave(f, 20, ph + i * 0.1) > 0 ? C.firefly : C.fireflyDim);
  });
}

function butterfly(c: Canvas, f: number): void {
  const x = 22 + Math.round(6 * wave(f));
  const y = 7 + Math.round(2 * wave(f, 20, 0.25));
  c.set(x, y, C.flowerWhite);
  if (f % 4 < 2) {
    c.set(x - 1, y - 1, C.butterfly);
    c.set(x + 1, y - 1, C.butterfly);
  } else {
    c.set(x - 1, y, C.butterfly);
    c.set(x + 1, y, C.butterfly);
  }
}

/** Little drifting spirit lights rising from the grass. */
function motes(c: Canvas, f: number): void {
  for (let i = 0; i < 5; i++) {
    const t = (f + i * 8) % FRAMES;
    const x = 15 + i * 3 + Math.round(wave(f, 20, i * 0.2));
    const y = GROUND - 1 - Math.floor(t / 3);
    if (y >= 1) c.set(x, y, t < 24 ? C.mote : C.moteDim);
  }
}

// ---- calendar ----

function christmasTree(c: Canvas, f: number): void {
  const x = 29;
  const rows = ["...*...", "...G...", "..GGG..", "..GgG..", ".GGGGG.", ".GgGgG.", "GGGGGGG", "...T..."];
  const lights = [rgb("#FF3A3A"), rgb("#3A8AFF"), rgb("#FFD23A")];
  let li = 0;
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const px = x + i;
      const py = 6 + j;
      if (ch === "*") c.set(px, py, f % 10 < 5 ? C.sun : C.ray);
      else if (ch === "G") c.set(px, py, (i + j) % 3 === 0 ? C.treeDark : C.tree);
      else if (ch === "g") c.set(px, py, lights[(li++ + Math.floor(f / 5)) % 3]);
      else if (ch === "T") c.set(px, py, C.trunk);
    }),
  );
}

function pumpkin(c: Canvas, f: number, lit: boolean): void {
  const x = 31;
  const rows = ["..s..", ".OOO.", "OeOeO", "OOOOO", ".OmO."];
  const face = lit ? (f % 10 < 6 ? C.pumpkinFace : C.lantern) : rgb("#8A3A08");
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === "s") c.set(x + i, 9 + j, C.sprout);
      if (ch === "O") c.set(x + i, 9 + j, C.pumpkin);
      if (ch === "e" || ch === "m") c.set(x + i, 9 + j, face);
    }),
  );
}

// ---- text ----

/**
 * Time (big) and temperature (small) on the right. Each glyph gets a 1px dark
 * outline so rain, snow and fireflies flow around the digits without hiding them.
 */
function infoPanel(c: Canvas, s: SceneSpec, night: boolean, f: number): void {
  const { time, temp, dateLabel } = s;
  const col = night ? C.tempNight : C.temp;
  const right = W - 1;
  const layer = new Canvas();
  if (time) layer.text(time, right - measure(BIG, time) + 1, 1, BIG, col);
  // The small spot (under the time, or top-right without it): temperature
  // and date take turns, half a loop each, when both are on.
  const y = time ? 9 : 1;
  const small = time ? C.tempNight : col;
  const showDate = dateLabel && (temp === undefined || f >= FRAMES / 2);
  if (showDate) {
    layer.text(dateLabel, right - measure(SMALL, dateLabel) + 1, y, SMALL, small);
  } else if (temp !== undefined) {
    const t = String(temp);
    const end = layer.text(t, right - (measure(SMALL, t) + 3) + 1, y, SMALL, small);
    for (const [dx, dy] of [[1, 0], [2, 0], [1, 1], [2, 1]]) layer.set(end + dx, y + dy, small);
  }
  // Outline, then the text itself.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (layer.get(x, y)) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++)
        for (let dx = -1; dx <= 1 && !near; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && layer.get(nx, ny)) near = true;
        }
      if (near && y < GROUND) c.set(x, y, 0);
    }
  for (let i = 0; i < layer.px.length; i++) if (layer.px[i]) c.px[i] = layer.px[i];
}

function blend(a: RGB, b: RGB, t: number): RGB {
  const ch = (v: RGB, s: number) => (v >> s) & 0xff;
  const mix = (s: number) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t) << s;
  return mix(16) | mix(8) | mix(0);
}
