/**
 * Render what every app would show on the clock, as a zoomed LED-style PNG.
 *   npm run preview              -> preview.png
 *   npm run preview -- out.png   -> custom path
 * Runs each enabled app's setup() and render() once with your config.
 */
import { writeFileSync } from "node:fs";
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
    if (!s.canvas) {
      sheet.text("ANIMATION", ox + 8, oy + 8, BIG, 0x888888);
      return;
    }
    for (let y = 0; y < DISPLAY.height; y++)
      for (let x = 0; x < DISPLAY.width; x++) {
        const c = s.canvas.get(x, y);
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
