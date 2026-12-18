import type { Canvas } from "../../core/canvas.js";
import type { Sky } from "./types.js";
import { C, GROUND, blend, pace, phase, sprite, swing, wave } from "./art.js";
import type { Activity, Stage, ToySlot } from "./activities.js";

/**
 * Nature toys Pip sometimes has out, drawn on top of whatever he's doing.
 * A toy only shows when it fits: hand toys need his side free, ground toys
 * need him to stay put, and some need the right weather or season.
 */

type PipAt = NonNullable<Stage["pip"]>;

export interface ToyEnv {
  sky: Sky;
  wet: boolean;
  snowy: boolean;
  /** 1-12 */
  month: number;
}

export interface Toy {
  id: string;
  label: string;
  group: "Play" | "Make and collect" | "Seasonal";
  slot: ToySlot;
  /** Can be shown while Pip sleeps. */
  sleepy?: boolean;
  /** Pip has to stay in one spot. */
  still?: boolean;
  when?(env: ToyEnv): boolean;
  /** Mushroom umbrella: drawn by drawPip in place of the leaf. */
  replacesUmbrella?: boolean;
  draw(st: Stage, p: PipAt): void;
}

/** Column just beside Pip on the side he's facing, and which way that is. */
function side(p: PipAt): { ax: number; s: 1 | -1 } {
  return p.dir >= 0 ? { ax: p.x + 10, s: 1 } : { ax: p.x - 2, s: -1 };
}

/** Spot on the ground in front of Pip for something `w` wide, or undefined if there's no room. */
function groundSpot(st: Stage, p: PipAt, w: number): number | undefined {
  if (p.x + 11 + w <= st.room) return p.x + 11;
  if (p.x - 2 - w >= 0) return p.x - 2 - w;
  return undefined;
}

const mouth = (c: Canvas, p: PipAt) => c.set(p.x + 4 + p.dir, p.top + 6, C.mouth);

function note(c: Canvas, x: number, y: number, col: number): void {
  sprite(c, x, y, [".#", ".#", "##"], { "#": col });
}

const dry = (e: ToyEnv) => !e.wet;

// ---- play ----

const yoyo: Toy = {
  id: "yoyo",
  label: "Acorn yo-yo",
  group: "Play",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax } = side(p);
    const ay = p.top + 3;
    const d = Math.round(4 * swing(f, 20));
    for (let y = ay; y < ay + d; y++) c.set(ax, y, C.string);
    c.set(ax, ay + d, C.stem);
    c.set(ax, ay + d + 1, C.acorn);
  },
};

const pinecone: Toy = {
  id: "pinecone",
  label: "Pinecone toss",
  group: "Play",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax } = side(p);
    const y = p.top + 4 - Math.round(6 * Math.sin(Math.PI * phase(f, 20)));
    const spin = f % 4 < 2;
    c.set(ax, y, spin ? C.wood : C.woodDark);
    c.set(ax, y + 1, spin ? C.woodDark : C.wood);
  },
};

const dandelion: Toy = {
  id: "dandelion",
  label: "Dandelion puff",
  group: "Play",
  slot: "hand",
  when: dry,
  draw({ c, f, room }, p) {
    const { ax, s } = side(p);
    for (let y = p.top + 5; y <= p.top + 7; y++) c.set(ax, y, C.sprout);
    const full = f < 24 || f >= 66;
    const regrow = f >= 66;
    const puff = regrow ? C.seedDim : C.seed;
    c.set(ax, p.top + 3, C.seed);
    if (full) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1]]) c.set(ax + dx, p.top + 3 + dy, puff);
    if (f >= 24 && f < 32) mouth(c, p);
    for (let i = 0; i < 6; i++) {
      const t = f - 24 - i * 2;
      if (t < 0 || t >= 44) continue;
      const x = Math.round(ax + s * (t * 0.45) + wave(f, 20, i * 0.15));
      const y = Math.round(p.top + 3 - t * 0.18 + (i % 3) - 1);
      if (x >= 0 && x < room) c.set(x, y, t < 30 ? C.seed : C.seedDim);
    }
  },
};

const leafBoat: Toy = {
  id: "leafboat",
  label: "Leaf boat",
  group: "Play",
  slot: "puddle",
  when: (e) => e.wet,
  draw({ c, f }) {
    const bx = pace(f, 19, 25).x;
    sprite(c, bx, GROUND - 2, [".w.", "LLL"], { w: C.flowerWhite, L: C.leaf });
    if (f % 10 < 5) c.set(bx - 1, GROUND, C.ripple);
  },
};

const rattle: Toy = {
  id: "rattle",
  label: "Seed-pod rattle",
  group: "Play",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax, s } = side(p);
    const up = f % 4 < 2 ? 0 : -1;
    sprite(c, ax, p.top + 4 + up, ["tt", "tT"], { t: C.tea, T: C.woodDark });
    c.set(ax - s, p.top + 6, C.stem);
    if (f % 4 < 2) {
      c.set(ax + (s > 0 ? 3 : -2), p.top + 3, C.steam);
      c.set(ax + (s > 0 ? 3 : -2), p.top + 6, C.steam);
    }
  },
};

const wand: Toy = {
  id: "wand",
  label: "Twig wand",
  group: "Play",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax, s } = side(p);
    const tilt = Math.round(wave(f, 20));
    const tipX = ax + s * (1 + tilt);
    const tipY = p.top + 2;
    c.line(ax, p.top + 6, tipX, tipY, C.stem);
    for (let i = 0; i < 3; i++) {
      const t = (f + i * 7) % 20;
      if (t >= 12) continue;
      c.set(tipX + s * Math.floor(t / 3) + (i - 1), tipY - 1 - Math.floor(t / 4) + i, i === 1 ? C.mote : C.note);
    }
  },
};

const maple: Toy = {
  id: "maple",
  label: "Maple spinner",
  group: "Play",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax, s } = side(p);
    const t = f % 40;
    const fall = Math.min(1, t / 34);
    const y = Math.round(fall * (GROUND - 2));
    const x = ax + s + Math.round(1.5 * wave(f, 10));
    sprite(c, x, y, [t % 4 < 2 ? "sw" : "ws"], { s: C.tea, w: C.acorn });
  },
};

const snail: Toy = {
  id: "snail",
  label: "Snail race",
  group: "Play",
  slot: "ground",
  still: true,
  draw(st, p) {
    const { c, f } = st;
    const gx = groundSpot(st, p, 9);
    if (gx === undefined) return;
    const m = pace(f, gx, gx + 5);
    const right = m.dir >= 0;
    sprite(c, m.x, GROUND - 3, right ? [".SS.e", ".SSbb", "bbbbb"] : ["e.SS.", "bbSS.", "bbbbb"], {
      S: C.acorn, b: C.owlLight, e: C.owlLight,
    });
    if (f % 20 < 4) mouth(c, p);
  },
};

// ---- make and collect ----

const pebbles: Toy = {
  id: "pebbles",
  label: "Pebble stacking",
  group: "Make and collect",
  slot: "ground",
  still: true,
  draw(st, p) {
    const { c, f } = st;
    const gx = groundSpot(st, p, 4);
    if (gx === undefined) return;
    const stones = [
      { w: 4, dx: 0, at: 0 },
      { w: 3, dx: 0, at: 14 },
      { w: 2, dx: 1, at: 28 },
      { w: 1, dx: 1, at: 42 },
    ];
    const toppled = f >= 60;
    stones.forEach((st2, i) => {
      if (f < st2.at) return;
      const col = i % 2 ? C.stoneLight : C.stone;
      if (toppled && i > 0) {
        // The top stones tumble off to the side.
        const t = Math.min(1, (f - 60) / 6);
        const x = gx + 4 + i + Math.round(t * i);
        c.set(x, GROUND - 1, col);
        return;
      }
      const placing = f < st2.at + 6 && i > 0;
      if (placing) {
        // Carried over from Pip's side.
        const t = (f - st2.at) / 6;
        const from = p.x + 9;
        const x = Math.round(from + (gx + st2.dx - from) * t);
        c.set(x, p.top + 5 - Math.round(3 * Math.sin(Math.PI * t)), col);
        return;
      }
      for (let k = 0; k < st2.w; k++) c.set(gx + st2.dx + k, GROUND - 1 - i, col);
    });
  },
};

const crown: Toy = {
  id: "crown",
  label: "Flower crown",
  group: "Make and collect",
  slot: "head",
  sleepy: true,
  draw({ c, f }, p) {
    const cols = [C.flowerPink, C.flowerYellow, C.flowerWhite];
    for (let i = 0; i < 5; i++) c.set(p.x + 2 + i, p.headY, i % 2 ? C.leaf : cols[(i / 2 + Math.floor(f / 20)) % 3]);
  },
};

const whistle: Toy = {
  id: "whistle",
  label: "Acorn-cap whistle",
  group: "Make and collect",
  slot: "hand",
  draw({ c, f, room }, p) {
    c.set(p.x + 4 + p.dir, p.top + 6, C.stem);
    c.set(p.x + 5 + p.dir, p.top + 6, C.acorn);
    for (const off of [0, 10]) {
      const t = (f + off) % 20;
      if (t >= 14) continue;
      const x = p.x + 9 + Math.floor(t / 3);
      if (x + 1 < room) note(c, x, p.top + 2 - Math.floor(t / 4), t < 9 ? C.note : C.ray);
    }
  },
};

const mushroomUmbrella: Toy = {
  id: "mushroom",
  label: "Mushroom umbrella",
  group: "Make and collect",
  slot: "head",
  sleepy: true,
  replacesUmbrella: true,
  when: (e) => e.wet,
  draw() {},
};

/** A red mushroom held overhead instead of the leaf. */
export function drawMushroomUmbrella(c: Canvas, x: number, pipTop: number): void {
  const top = pipTop - 4;
  sprite(c, x - 1, top, ["...RRRRR...", ".RRwRRRwRR.", "RRRRRwRRRRR"], { R: C.berry, w: C.shine });
  for (let y = top + 3; y <= pipTop + 5; y++) c.set(x + 9, y, C.marsh);
}

const feather: Toy = {
  id: "feather",
  label: "Feather",
  group: "Make and collect",
  slot: "hand",
  draw({ c, f }, p) {
    const { ax, s } = side(p);
    const sway = Math.round(wave(f, 10));
    c.line(ax, p.top + 7, ax + s * sway, p.top + 3, C.flowerWhite);
    c.set(ax + s * sway, p.top + 2, C.butterfly);
    if (f % 8 < 4) mouth(c, p);
  },
};

// ---- seasonal ----

const snowball: Toy = {
  id: "snowball",
  label: "Snowball",
  group: "Seasonal",
  slot: "ground",
  still: true,
  when: (e) => e.snowy,
  draw(st, p) {
    const { c, f } = st;
    const gx = groundSpot(st, p, 7);
    if (gx === undefined) return;
    const r = f < 20 ? 1 : f < 45 ? 2 : 3;
    const cx = gx + 3;
    const cy = GROUND - 1 - r;
    c.circle(cx, cy, r, C.snow, true);
    c.set(cx - 1 + (Math.floor(f / 4) % 3), cy + r, C.snowShade);
  },
};

const leafPile: Toy = {
  id: "leafpile",
  label: "Autumn leaf pile",
  group: "Seasonal",
  slot: "ground",
  still: true,
  when: (e) => e.month >= 9 && e.month <= 11 && !e.wet && !e.snowy,
  draw(st, p) {
    const { c, f } = st;
    const gx = groundSpot(st, p, 7);
    if (gx === undefined) return;
    sprite(c, gx, GROUND - 3, ["..oro..", ".rooaro", "oaroroa"], { o: C.pumpkin, r: C.berry, a: C.acorn });
    // Every so often a few leaves burst out and flutter down.
    const t = f % 40;
    if (t < 24) {
      [-2, 1, 3].forEach((dx, i) => {
        const x = gx + 3 + dx + Math.round((dx / 2) * (t / 8));
        const y = GROUND - 3 - Math.round(4 * Math.sin(Math.PI * (t / 24))) + (i % 2);
        c.set(x, y, [C.pumpkin, C.berry, C.acorn][i]);
      });
    }
  },
};

const petal: Toy = {
  id: "petal",
  label: "Cherry-blossom petal",
  group: "Seasonal",
  slot: "air",
  when: (e) => e.month >= 3 && e.month <= 5 && !e.wet,
  draw({ c, f, room }, p) {
    const x = p.x + 4 + Math.round(7 * wave(f));
    const y = Math.max(0, p.top - 1 + Math.round(2 * wave(f, 20)));
    if (x < room) c.set(x, y, C.flowerPink);
    if (x + 1 < room && f % 4 < 2) c.set(x + 1, y, blend(C.flowerPink, C.shine, 0.5));
  },
};

export const TOYS: Toy[] = [
  yoyo, pinecone, dandelion, leafBoat, rattle, wand, maple, snail,
  pebbles, crown, whistle, mushroomUmbrella, feather,
  snowball, leafPile, petal,
];

export const toyById = (id: string | undefined) => TOYS.find((t) => t.id === id);

/** Whether this toy can be shown during this activity in these conditions. */
export function toyFits(toy: Toy, act: Activity, env: ToyEnv): boolean {
  if (act.busy?.includes(toy.slot)) return false;
  if (toy.still && !act.still) return false;
  if (act.asleep && !toy.sleepy) return false;
  return toy.when?.(env) ?? true;
}

/** Repeatable 0..1 "random" number from an integer. */
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * Maybe pick a toy for this stretch of time. `slot` counts up every few
 * minutes; `chance` (0..1) is how often there's a toy at all.
 */
export function pickToy(act: Activity, env: ToyEnv, slot: number, chance: number, off: string[] = []): Toy | undefined {
  if (hash(slot) >= chance) return undefined;
  const ok = TOYS.filter((t) => !off.includes(t.id) && toyFits(t, act, env));
  if (!ok.length) return undefined;
  return ok[Math.floor(hash(slot * 7 + 3) * ok.length)];
}
