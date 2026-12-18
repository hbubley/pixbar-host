import { Canvas, rgb, type RGB } from "../../core/canvas.js";
import { BIG, SMALL, measure } from "../../core/font.js";
import type { SceneSpec } from "./types.js";
import { C, FRAMES, GIF_FRAMES, GROUND, H, TICK_STEP, W, blend, phase, wave } from "./art.js";
import { activityById, pickActivity, type Stage } from "./activities.js";
import { toyById, toyFits } from "./toys.js";

export { FRAMES, FRAME_MS } from "./art.js";

/**
 * Pip, a small forest spirit, in scenes that follow the weather, the time of
 * day and the calendar. The sky, ground and weather are drawn here; what Pip
 * is doing comes from activities.ts. Every scene is a seamless loop of FRAMES
 * ticks, sampled into GIF_FRAMES frames for the clock.
 */

export function renderScene(spec: SceneSpec): Canvas[] {
  return Array.from({ length: GIF_FRAMES }, (_, i) => frame(spec, i * TICK_STEP));
}

function frame(s: SceneSpec, f: number): Canvas {
  const c = new Canvas();
  const night = s.sky === "night";
  const wet = s.weather === "rain" || s.weather === "storm";
  const snowy = s.weather === "snow";
  const month = s.date.getMonth() + 1;
  const day = s.date.getDate();

  // Pip roams left of the clock digits (or the holiday prop when there is one).
  let room = s.time ? W - measure(BIG, s.time) - 2 : W - 14;

  // ---- back to front ----
  sky(c, s, f);
  if (s.weather === "cloudy" || wet || snowy) clouds(c, s, f);
  if (s.weather === "fog") fogBands(c, f, false);
  ground(c, s, f);

  if (s.decorations !== false) {
    if (month === 12 && day >= 15 && day <= 26) {
      christmasTree(c, f);
      room = Math.min(room, 28);
    } else if (month === 10 && day >= 24) {
      pumpkin(c, f, night || s.sky === "dusk");
      room = Math.min(room, 30);
    }
  }

  if (wet) rain(c, f, s.weather === "storm");
  if (snowy) snow(c, f);

  const act = activityById(s.activity) ?? pickActivity(s.sky, wet, 0);
  const toy = toyById(s.toy);
  const fits = toy && toyFits(toy, act, { sky: s.sky, wet, snowy, month });
  const stage: Stage = { c, f, s, room, wet, snowy, scarf: !!s.cold || month === 12, style: s.style, toy: fits ? toy : undefined };
  act.draw(stage);
  if (stage.toy && stage.pip) stage.toy.draw(stage, stage.pip);

  if ((night || s.sky === "dusk") && !wet && !snowy) fireflies(c, f);
  if (s.sky === "dawn" || s.weather === "fog") motes(c, f);
  if (s.weather === "fog") fogBands(c, f, true);

  infoPanel(c, s, night, f);
  if (s.weather === "storm") lightning(c, f);
  return c;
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
  const g = f % 40; // a strike twice a loop
  if (g !== 18 && g !== 20) return;
  if (g === 18) for (let i = 0; i < c.px.length; i++) if (!c.px[i]) c.px[i] = C.flash;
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

/** Little drifting spirit lights rising from the grass. */
function motes(c: Canvas, f: number): void {
  for (let i = 0; i < 5; i++) {
    const t = (f + i * 8) % 40;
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
