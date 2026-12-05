import { DISPLAY, type AppContent, type DrawCommand, type Driver } from "../core/types.js";

/**
 * Dry-run driver: prints what would be sent and renders draw commands as an
 * ASCII preview of the 52x16 matrix. Use it to build apps without the clock.
 */
export class ConsoleDriver implements Driver {
  readonly name = "console";

  async pushApp(appId: string, content: AppContent): Promise<void> {
    const { draw, text, image, ...rest } = content;
    const plain = Array.isArray(text) ? text.map((f) => f.t).join("") : text;
    console.log(`\n▶ app "${appId}"`, plain !== undefined ? `"${plain}"` : "", JSON.stringify(rest));
    if (image) console.log(`  (image, ${Math.round((image.data.length * 3) / 4 / 1024)} KB, not previewed)`);
    if (draw?.length) console.log(preview(draw));
  }

  async removeApp(appId: string): Promise<void> {
    console.log(`✖ remove app "${appId}"`);
  }

  async notify(content: AppContent): Promise<void> {
    console.log(`🔔 notify`, JSON.stringify(content));
  }
}

function preview(commands: DrawCommand[]): string {
  const grid = Array.from({ length: DISPLAY.height }, () => Array(DISPLAY.width).fill("·"));
  const set = (x: number, y: number) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < DISPLAY.width && y >= 0 && y < DISPLAY.height) grid[y][x] = "█";
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) set(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
  };
  const circle = (cx: number, cy: number, r: number, fill: boolean) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (fill ? d <= r + 0.3 : Math.abs(d - r) < 0.6) set(cx + x, cy + y);
      }
  };

  for (const c of commands) {
    if ("dp" in c) set(c.dp[0], c.dp[1]);
    else if ("dl" in c) line(c.dl[0], c.dl[1], c.dl[2], c.dl[3]);
    else if ("df" in c) {
      const [x, y, w, h] = c.df;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j);
    } else if ("dr" in c) {
      const [x, y, w, h] = c.dr;
      line(x, y, x + w - 1, y);
      line(x, y + h - 1, x + w - 1, y + h - 1);
      line(x, y, x, y + h - 1);
      line(x + w - 1, y, x + w - 1, y + h - 1);
    } else if ("dc" in c) circle(c.dc[0], c.dc[1], c.dc[2], false);
    else if ("dfc" in c) circle(c.dfc[0], c.dfc[1], c.dfc[2], true);
    else if ("dt" in c) console.log(`  (text "${c.dt[2]}" at ${c.dt[0]},${c.dt[1]} not previewed)`);
  }
  return grid.map((row) => "  " + row.join("")).join("\n");
}
