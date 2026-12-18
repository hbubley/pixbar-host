import type { Canvas, RGB } from "../../core/canvas.js";
import type { PipEyes, PipStyle, SceneSpec, Sky } from "./types.js";
import {
  C, FRAMES, GROUND, PIP_TOP, PIP_W,
  DEFAULT_STYLE, blend, headRow, hop, lantern, pace, phase, pip, route, span, sprite, umbrella, wave, zeds,
} from "./art.js";
import { drawMushroomUmbrella, type Toy } from "./toys.js";

/**
 * What Pip is up to. Each time of day has five activities; the scene's sky,
 * weather and calendar props are drawn around them by scenes.ts.
 */

export interface Stage {
  c: Canvas;
  f: number;
  s: SceneSpec;
  /** First column the clock text uses: Pip and his props stay left of it. */
  room: number;
  wet: boolean;
  snowy: boolean;
  scarf: boolean;
  style?: PipStyle;
  /** The toy Pip has out, if any (drawn after the activity). */
  toy?: Toy;
  /** Where Pip was last drawn, so toys can go with him. */
  pip?: { x: number; top: number; headY: number; dir: -1 | 0 | 1 };
}

/** Places a toy can use: on his head, at his side, on the ground in front, in the puddle. */
export type ToySlot = "head" | "hand" | "ground" | "puddle" | "air";

export interface Activity {
  id: string;
  label: string;
  sky: Sky;
  /** Needs dry weather (skipped in rain and storms). */
  dry?: boolean;
  /** Toy slots this activity already uses for its own props. */
  busy?: ToySlot[];
  /** Pip stays in one spot (needed for toys that sit on the ground). */
  still?: boolean;
  /** Pip is asleep (only toys he can wear). */
  asleep?: boolean;
  draw(st: Stage): void;
}

interface PipOpts {
  dir?: -1 | 0 | 1;
  /** Rows above the ground. */
  lift?: number;
  moving?: boolean;
  asleep?: boolean;
  eyes?: PipEyes;
  lookUp?: boolean;
  stretch?: boolean;
  mouth?: "o" | "yawn";
  /** Gentle idle float (on by default when standing still and awake). */
  bob?: boolean;
}

/** Draw Pip at column x with the usual weather gear. Returns his top row. */
function drawPip(st: Stage, x: number, o: PipOpts = {}): number {
  const { c, f } = st;
  const bob = (o.bob ?? (!o.moving && !o.asleep && !o.lift)) && phase(f, 20) >= 0.5 ? 1 : 0;
  const lift = (o.lift ?? 0) + bob;
  const top = PIP_TOP - lift;
  const blink = !o.asleep && (f % 40 === 26 || f % 40 === 27);
  pip(c, x, top, {
    eyes: o.eyes ?? (o.asleep ? "closed" : blink ? "blink" : "open"),
    lookX: o.dir ?? 0,
    lookUp: o.lookUp ?? (st.snowy && !o.asleep),
    sproutSway: o.asleep && !o.moving ? 0 : phase(f, o.moving ? 4 : 20) < 0.5 ? 0 : 1,
    scarf: st.scarf,
    step: !!o.moving && f % 4 < 2,
    airborne: lift >= 2,
    stretch: o.stretch,
    mouth: o.mouth,
  }, st.style ?? DEFAULT_STYLE);
  st.pip = { x, top, headY: top + headRow((st.style ?? DEFAULT_STYLE).shape) - (o.stretch ? 1 : 0), dir: o.dir ?? 0 };
  if (st.wet) (st.toy?.replacesUmbrella ? drawMushroomUmbrella : umbrella)(c, x, top);
  if (o.asleep) zeds(c, x, top, f);
  return top;
}

/** Furthest left column Pip's body can start at and still fit. */
const maxX = (st: Stage, extra = 0) => Math.max(1, st.room - PIP_W - extra);

/** Deterministic flicker noise, 0..1, for flames. */
const noise = (a: number, b: number) => {
  const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

function note(c: Canvas, x: number, y: number, col: RGB): void {
  sprite(c, x, y, [".#", ".#", "##"], { "#": col });
}

function flower(c: Canvas, x: number, col: RGB, sway: number): void {
  c.set(x, GROUND - 1, C.grassLight);
  c.set(x + sway, GROUND - 2, col);
}

// ---- dawn ----

const stretch: Activity = {
  id: "stretch",
  label: "Wake-up stretch",
  sky: "dawn",
  draw(st) {
    const { f } = st;
    const mid = Math.floor(maxX(st) / 2);
    const walk = route(f, [[0, 2], [40, 2], [54, mid], [62, mid], [76, 2]]);
    if (f < 40) {
      const yawning = f >= 16 && f < 30;
      drawPip(st, 2, {
        eyes: f < 32 ? "closed" : undefined,
        stretch: yawning,
        mouth: yawning ? "yawn" : undefined,
        bob: false,
      });
    } else {
      drawPip(st, walk.x, { dir: walk.dir, moving: walk.moving });
    }
  },
};

const watering: Activity = {
  id: "watering",
  label: "Watering the flowers",
  sky: "dawn",
  dry: true,
  busy: ["hand"],
  draw(st) {
    const { c, f } = st;
    const fx = Math.min(st.room - 6, 24);
    const stand = Math.max(1, fx - 13);
    const cols = [C.flowerPink, C.flowerYellow, C.flowerWhite];
    const watered = f >= 44 && f < 70;
    cols.forEach((col, i) => flower(c, fx + i * 2, col, watered && i === 0 && f % 6 < 3 ? 1 : 0));
    if (watered && f % 10 < 5) c.set(fx, GROUND - 4, C.shine); // sparkle
    const walk = route(f, [[0, 1], [10, 1], [28, stand], [58, stand], [74, 1]]);
    const top = drawPip(st, walk.x, { dir: walk.dir || (walk.x === stand ? 1 : 0), moving: walk.moving });
    // Watering can beside him, tipped forward while pouring.
    const pouring = f >= 30 && f < 56;
    const cx = walk.x + 9;
    const cy = top + 5;
    sprite(c, cx, cy, ["ccc", "ccc"], { c: C.can });
    c.set(cx + 3, pouring ? cy + 1 : cy - 1, C.can);
    if (pouring) {
      for (let k = 0; k < 3; k++) {
        const y = cy + 2 + ((f + k * 3) % 8);
        if (y < GROUND - 1) c.set(cx + 4, y, C.ripple);
      }
    }
  },
};

const hops: Activity = {
  id: "hops",
  label: "Morning hops",
  sky: "dawn",
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 1, maxX(st));
    const lift = hop(f, 10, st.wet ? 1 : 3);
    drawPip(st, p.x, { dir: p.dir, lift, bob: false });
    if (phase(f, 10) < 0.1) {
      const col = st.wet ? C.ripple : st.snowy ? C.flake : C.grassLight;
      c.set(p.x - 1, GROUND - 1, col);
      c.set(p.x + PIP_W, GROUND - 1, col);
    }
  },
};

const birdsong: Activity = {
  id: "birdsong",
  label: "Birdsong",
  sky: "dawn",
  dry: true,
  busy: ["air", "head"],
  still: true,
  draw(st) {
    const { c, f } = st;
    const x = Math.min(6, maxX(st));
    const perched = f >= 20 && f < 56;
    const top = drawPip(st, x, { lookUp: perched, bob: false, mouth: perched && f % 20 < 6 ? "o" : undefined });
    const headX = x + 3;
    const headY = top - 2;
    let bx: number, by: number;
    if (f < 20) {
      const t = span(f, 0, 20);
      bx = Math.round(st.room - 3 + (headX - (st.room - 3)) * t);
      by = Math.round(1 + (headY - 1) * t);
    } else if (perched) {
      bx = headX + (f >= 36 && f < 40 ? 1 : 0);
      by = headY - (f % 16 < 2 ? 1 : 0);
    } else {
      const t = span(f, 56, 76);
      bx = Math.round(headX - (headX + 4) * t);
      by = Math.round(headY - headY * t);
    }
    if (f < 76) {
      if (perched) sprite(c, bx, by, ["bb.", "bbY"], { b: C.bird, Y: C.note });
      else sprite(c, bx, by, f % 4 < 2 ? ["b.b", ".b."] : ["...", "bbb"], { b: C.bird });
    }
    if (perched) {
      for (const off of [0, 9]) {
        const t = (f + off) % 18;
        if (t < 12) note(c, bx + 3 + Math.floor(t / 4), by - 1 - Math.floor(t / 3), t < 8 ? C.note : C.ray);
      }
    }
  },
};

const berries: Activity = {
  id: "berries",
  label: "Berry picking",
  sky: "dawn",
  dry: true,
  busy: ["head", "ground"],
  draw(st) {
    const { c, f } = st;
    const bx = Math.min(st.room - 7, 22);
    sprite(c, bx, GROUND - 4, [".GGGG.", "GGgGGG", "GGGGgG", ".GGGG."], { G: C.bush, g: C.leafDark });
    const picked = f >= 34;
    for (const [i, [dx, dy]] of ([[1, 1], [4, 0], [3, 2]] as const).entries()) {
      if (i === 0 && picked) continue;
      c.set(bx + dx, GROUND - 4 + dy, C.berry);
    }
    const stand = Math.max(1, bx - 9);
    const walk = route(f, [[0, 1], [12, 1], [30, stand], [46, stand], [64, 1]]);
    const happy = f >= 36 && f < 46;
    const top = drawPip(st, walk.x, {
      dir: walk.dir || (f >= 30 && f < 46 ? 1 : 0),
      moving: walk.moving,
      lift: happy ? hop(f - 36, 10, 2) : 0,
      bob: !happy,
      mouth: f >= 70 && f < 76 ? "o" : undefined,
    });
    // The berry rides on his head until he eats it.
    if (picked && f < 72) c.set(walk.x + 4, top - 1, C.berry);
  },
};

// ---- day ----

const butterflyChase: Activity = {
  id: "butterfly",
  label: "Chasing a butterfly",
  sky: "day",
  dry: true,
  busy: ["air"],
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 1, maxX(st), FRAMES, -0.06);
    drawPip(st, p.x, { dir: p.dir, lift: hop(f, 10, 2), bob: false, lookUp: true });
    const bp = pace(f, 6, st.room - 2);
    const x = bp.x;
    const y = 4 + Math.round(2 * wave(f, 20, 0.25));
    c.set(x, y, C.flowerWhite);
    const wings = f % 4 < 2 ? [[-1, -1], [1, -1]] : [[-1, 0], [1, 0]];
    for (const [dx, dy] of wings) c.set(x + dx, y + dy, C.butterfly);
  },
};

const kite: Activity = {
  id: "kite",
  label: "Flying a kite",
  sky: "day",
  dry: true,
  busy: ["air", "hand"],
  draw(st) {
    const { c, f } = st;
    // The kite stays left of the sun so it doesn't get lost in it.
    const p = pace(f, 1, Math.min(3, maxX(st)));
    const kx = Math.min(st.room - 4, p.x + 11 + Math.round(2 * wave(f, 40)));
    const ky = 1 + Math.round(wave(f, 20));
    const hand = [p.x + 9, PIP_TOP + 5] as const;
    c.line(hand[0], hand[1], kx + 1, ky + 2, C.string);
    drawPip(st, p.x, { dir: p.dir, moving: p.dir !== 0, lookUp: true });
    sprite(c, kx, ky, [".k.", "kKk", ".k."], { k: C.kite, K: C.kiteDark });
    for (let i = 0; i < 3; i++) c.set(kx + 1 + Math.round(wave(f, 10, i * 0.25)), ky + 3 + i, i % 2 ? C.kiteDark : C.kite);
  },
};

const ball: Activity = {
  id: "ball",
  label: "Playing ball",
  sky: "day",
  busy: ["ground"],
  draw(st) {
    const { c, f } = st;
    const px = 2 + Math.round(2 * (1 - Math.abs(wave(f, 40, 0.25))));
    const kick = phase(f, 40) < 0.08 || phase(f, 40) > 0.95;
    drawPip(st, Math.min(px, maxX(st)), { dir: 1, lift: kick ? 1 : 0, bob: false, mouth: kick ? "o" : undefined });
    const b = pace(f, 13, st.room - 3, 40);
    const by = GROUND - 2 - hop(f, 20, 4);
    sprite(c, b.x, by, ["wb", "bb"], { b: C.ball, w: C.ballLight });
  },
};

const bubbles: Activity = {
  id: "bubbles",
  label: "Blowing bubbles",
  sky: "day",
  dry: true,
  busy: ["air", "hand"],
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 2, Math.min(6, maxX(st)));
    const blowing = f % 16 < 4;
    const top = drawPip(st, p.x, { dir: 1, moving: p.dir !== 0, mouth: blowing ? "o" : undefined });
    const wx = p.x + 9;
    const wy = top + 4;
    c.set(wx, wy + 2, C.stem);
    sprite(c, wx, wy - 1, [".o.", "o.o", ".o."], { o: C.bubble });
    for (let i = 0; i < 5; i++) {
      const t = (f + i * 16) % FRAMES;
      const x = Math.round(wx + 3 + t * 0.22 + wave(f, 20, i * 0.2));
      const y = Math.round(wy - t * 0.12);
      if (x >= st.room - 1 || y < 0) continue;
      if (t > 60) c.set(x, y, C.bubbleDim); // pop
      else if (i % 2) sprite(c, x, y, [".o.", "o.o", ".o."], { o: C.bubble });
      else c.set(x, y, C.bubble);
    }
  },
};

const tea: Activity = {
  id: "tea",
  label: "Tea time",
  sky: "day",
  busy: ["hand", "ground"],
  still: true,
  draw(st) {
    const { c, f } = st;
    const x = Math.min(4, maxX(st, 4));
    const sipping = f >= 40 && f < 58;
    const top = drawPip(st, x, { dir: sipping ? 1 : 0, eyes: sipping ? "closed" : undefined, bob: !sipping });
    const cx = sipping ? x + 9 : x + 11;
    const cy = sipping ? top + 5 : GROUND - 2;
    sprite(c, cx, cy, ["ctcc", "ccc."], { c: C.cup, t: C.tea });
    for (const off of [0, 5]) {
      const t = (f + off) % 10;
      c.set(cx + 1 + (Math.floor(t / 3) % 2), cy - 1 - Math.floor(t / 2), C.steam);
    }
  },
};

// ---- dusk ----

const lanternWalk: Activity = {
  id: "lantern",
  label: "Lantern stroll",
  sky: "dusk",
  busy: ["hand"],
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 4, maxX(st, 4));
    const facing = p.dir || 1;
    const lx = facing > 0 ? p.x + 10 : p.x - 4;
    lantern(c, lx, PIP_TOP + 4, f);
    drawPip(st, p.x, { dir: p.dir, moving: p.dir !== 0 });
  },
};

const fireflyJar: Activity = {
  id: "fireflies",
  label: "Catching fireflies",
  sky: "dusk",
  dry: true,
  busy: ["hand"],
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 1, maxX(st, 4));
    const top = drawPip(st, p.x, { dir: p.dir, lift: hop(f, 20, 2), bob: false, lookUp: true });
    const jx = (p.dir || 1) > 0 ? p.x + 9 : p.x - 4;
    const jy = top + 4;
    sprite(c, jx, jy, ["JJJ", "J.J", "J.J", "JJJ"], { J: C.jar });
    c.set(jx + 1, jy + 1, wave(f, 20) > 0 ? C.firefly : C.fireflyDim);
    c.set(jx + 1, jy + 2, wave(f, 20, 0.5) > 0 ? C.firefly : C.fireflyDim);
  },
};

const campfire: Activity = {
  id: "campfire",
  label: "Campfire",
  sky: "dusk",
  dry: true,
  busy: ["hand", "ground"],
  still: true,
  draw(st) {
    const { c, f } = st;
    const fx = Math.min(st.room - 6, 16); // left edge of the fire, 4 wide (left of the setting sun)
    const x = Math.max(0, fx - 12);
    // Warm glow on the ground and air around the fire.
    for (let dy = -6; dy <= 1; dy++)
      for (let dx = -5; dx <= 8; dx++) {
        const d = Math.hypot(dx - 1.5, dy * 1.4);
        const r = 6 + (noise(f, 7) > 0.5 ? 1 : 0);
        if (d < r && !c.get(fx + dx, GROUND - 1 + dy)) c.set(fx + dx, GROUND - 1 + dy, d < r - 2 ? 0x4a2808 : C.glow);
      }
    // Logs.
    sprite(c, fx - 1, GROUND - 1, ["w.ww.w", ".WWWW."], { w: C.wood, W: C.woodDark });
    // Flames: four columns that flicker each frame.
    const base = [2, 4, 4, 2];
    base.forEach((h, i) => {
      const height = h + Math.floor(noise(f, i) * 3) - 1;
      for (let j = 0; j < height; j++) {
        const y = GROUND - 2 - j;
        const col = j >= height - 1 ? C.fireRed : j >= height - 2 ? C.fire : i === 1 || i === 2 ? C.fireCore : C.fire;
        c.set(fx + i, y, col);
      }
    });
    // Sparks drifting up.
    for (let i = 0; i < 3; i++) {
      const t = (f + i * 7) % 20;
      const y = GROUND - 6 - Math.floor(t / 3);
      if (y >= 0) c.set(fx + 1 + i + Math.round(wave(f, 20, i * 0.3)), y, t < 10 ? C.fire : C.ember);
    }
    // Pip toasting a marshmallow on a stick.
    const reach = f >= 20 && f < 64;
    const top = drawPip(st, x, { dir: 1, eyes: f >= 64 && f < 74 ? "closed" : undefined, mouth: f >= 66 && f < 72 ? "o" : undefined });
    const tipX = reach ? fx - 1 : x + 11;
    const tipY = reach ? GROUND - 7 : top + 2;
    c.line(x + 9, top + 6, tipX, tipY, C.stem);
    if (f < 66) c.set(tipX + 1, tipY, blend(C.marsh, C.tea, span(f, 20, 64)));
  },
};

const sunset: Activity = {
  id: "sunset",
  label: "Watching the sunset",
  sky: "dusk",
  still: true,
  draw(st) {
    const { c, f } = st;
    const x = Math.min(3, maxX(st));
    // Sitting on a log, feet swinging below it.
    drawPip(st, x, { dir: 1, lift: 1, bob: false, eyes: f >= 50 && f < 60 ? "closed" : undefined });
    sprite(c, x - 1, GROUND - 2, ["wwwwwwwwwww"], { w: C.wood });
    const swingX = f % 20 < 10 ? 0 : 1;
    c.set(x + 2 + swingX, GROUND - 1, C.feet);
    c.set(x + 6 + swingX, GROUND - 1, C.feet);
    c.set(x, GROUND - 1, C.woodDark);
    c.set(x + 8, GROUND - 1, C.woodDark);
    // Birds heading home across the sky.
    for (const [ox, oy] of [[0, 2], [4, 4]]) {
      const bx = Math.round(st.room + 4 - (st.room + 10) * phase(f) ) + ox;
      sprite(c, bx, oy, f % 6 < 3 ? ["b.b", ".b."] : ["...", "bbb"], { b: C.birdDark });
    }
  },
};

const fishing: Activity = {
  id: "fishing",
  label: "Gone fishing",
  sky: "dusk",
  busy: ["hand", "ground", "puddle"],
  still: true,
  draw(st) {
    const { c, f } = st;
    const x = 1;
    const pond = x + 12;
    for (let px = pond; px < st.room; px++) {
      c.set(px, GROUND, (px + Math.floor(f / 5)) % 6 === 0 ? C.waterLight : C.water);
      c.set(px, GROUND + 1, C.puddle);
    }
    const excited = f >= 50 && f < 60;
    const top = drawPip(st, x, { dir: 1, lift: excited ? hop(f - 50, 10, 2) : 0, bob: !excited, mouth: excited ? "o" : undefined });
    const tip = [x + 13, top - 1] as const;
    c.line(x + 9, top + 5, tip[0], tip[1], C.wood);
    const bx = Math.min(st.room - 3, x + 17);
    const by = GROUND - 1 + (f % 20 < 10 ? 0 : 1);
    c.line(tip[0], tip[1], bx, by - 1, C.string);
    c.set(bx, by, C.ball);
    if (f % 20 < 4) {
      c.set(bx - 2, GROUND, C.ripple);
      c.set(bx + 2, GROUND, C.ripple);
    }
    // A fish jumps.
    if (f >= 44 && f < 56) {
      const t = span(f, 44, 56);
      const fxp = Math.round(bx + 2 + 5 * t);
      const fy = GROUND - 1 - Math.round(4 * Math.sin(Math.PI * t));
      sprite(c, fxp - 1, fy, ["ff"], { f: C.fish });
    }
  },
};

// ---- night ----

const sleep: Activity = {
  id: "sleep",
  label: "Fast asleep",
  sky: "night",
  asleep: true,
  draw(st) {
    const breathe = phase(st.f, 40) > 0.3 && phase(st.f, 40) < 0.6;
    drawPip(st, Math.min(3, maxX(st)), { asleep: true, stretch: breathe });
  },
};

const stargazing: Activity = {
  id: "stargazing",
  label: "Stargazing",
  sky: "night",
  dry: true,
  still: true,
  draw(st) {
    const { c, f } = st;
    const x = Math.min(4, maxX(st));
    const excited = f >= 42 && f < 52;
    const watching = f >= 30 && f < 42;
    drawPip(st, x, {
      lookUp: true,
      dir: watching ? (f < 36 ? 1 : 0) : 0,
      lift: excited ? hop(f - 42, 10, 2) : 0,
      bob: !excited,
      mouth: excited ? "o" : undefined,
    });
    if (f >= 30 && f < 40) {
      const t = span(f, 30, 40);
      const sx = Math.round(st.room - 2 - 12 * t);
      const sy = Math.round(1 + 4 * t);
      c.set(sx, sy, C.star);
      c.set(sx + 1, sy - 1, C.flakeDim);
      c.set(sx + 2, sy - 1, C.starDim);
    }
  },
};

const moonDance: Activity = {
  id: "moondance",
  label: "Moonlight dance",
  sky: "night",
  dry: true,
  draw(st) {
    const { c, f } = st;
    const p = pace(f, 1, maxX(st));
    const lift = 2 + Math.round(2 * wave(f, 40));
    // Sparkly trail behind him.
    for (let i = 1; i <= 3; i++) {
      const q = pace(f - i * 3, 1, maxX(st));
      const ql = 2 + Math.round(2 * wave(f - i * 3, 40));
      c.set(q.x + 4, PIP_TOP - ql + 9, i === 1 ? C.mote : C.moteDim);
    }
    drawPip(st, p.x, { dir: p.dir, lift, bob: false, mouth: f % 40 < 10 ? "o" : undefined });
  },
};

const sleepwalk: Activity = {
  id: "sleepwalk",
  label: "Sleepwalking",
  sky: "night",
  asleep: true,
  draw(st) {
    const p = pace(st.f, 1, maxX(st, 4));
    drawPip(st, p.x, { dir: p.dir, moving: p.dir !== 0, asleep: true });
  },
};

const owl: Activity = {
  id: "owl",
  label: "Owl friend",
  sky: "night",
  busy: ["ground"],
  draw(st) {
    const { c, f } = st;
    const tx = Math.max(PIP_W + 8, Math.min(st.room - 3, 30));
    for (let y = 0; y < GROUND; y++) {
      c.set(tx, y, C.trunk);
      c.set(tx + 1, y, y % 4 === 0 ? C.woodDark : C.trunk);
    }
    for (let i = 1; i <= 6; i++) c.set(tx - i, 6, C.trunk);
    const ox = tx - 6;
    const blink = f % 40 === 10 || f % 40 === 11;
    const look = f >= 40 && f < 56 ? -1 : 0;
    const eyes = blink ? "o" : "E";
    const eyeRow = look ? `${eyes}o${eyes}oo` : `o${eyes}o${eyes}o`;
    sprite(c, ox, 1, ["o...o", "ooooo", eyeRow, "ooLoo", ".LLL."], { o: C.owl, L: C.owlLight, E: C.owlEye });
    // Hoots.
    if (f >= 60 && f < 72) {
      const t = f - 60;
      sprite(c, ox - 3 - Math.floor(t / 4), 1, ["o"], { o: t < 8 ? C.zed : C.zedDim });
    }
    const stand = Math.max(1, ox - 10); // just left of the branch, looking up at the owl
    const walk = route(f, [[0, 1], [16, 1], [32, stand], [58, stand], [74, 1]]);
    const under = !walk.moving && walk.x === stand;
    drawPip(st, walk.x, {
      dir: walk.dir,
      moving: walk.moving,
      lookUp: under,
      lift: f >= 62 && f < 72 ? hop(f - 62, 10, 2) : 0,
    });
  },
};

export const ACTIVITIES: Activity[] = [
  stretch, watering, hops, birdsong, berries,
  butterflyChase, kite, ball, bubbles, tea,
  lanternWalk, fireflyJar, campfire, sunset, fishing,
  sleep, stargazing, moonDance, sleepwalk, owl,
];

export const activityById = (id: string | undefined) => ACTIVITIES.find((a) => a.id === id);

/**
 * The activity for this sky and weather. `slot` counts up over time (e.g.
 * every 15 minutes), stepping through the eligible activities in turn.
 * Activities in `off` are skipped unless every one for this time of day is off.
 */
export function pickActivity(sky: Sky, wet: boolean, slot: number, off: string[] = []): Activity {
  const all = ACTIVITIES.filter((a) => a.sky === sky);
  const on = all.filter((a) => !off.includes(a.id));
  const pool = on.length ? on : all;
  const ok = pool.filter((a) => !(wet && a.dry));
  const list = ok.length ? ok : pool;
  return list[((slot % list.length) + list.length) % list.length];
}
