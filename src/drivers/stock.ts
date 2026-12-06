import type { AppContent, Driver } from "../core/types.js";
import { renderContent } from "../core/render.js";
import { resolveShares } from "../core/shares.js";
import type { HostConfig } from "../core/config.js";

/**
 * Talks to the TC002's stock Ulanzi firmware over its local HTTP API
 * (https://github.com/UlanziTechnology/Ulanzi-U-Clock-TC002, protocol doc):
 *
 *   POST /api/custom?name=<app>        body = { image?, text?, draw? }  ({} deletes)
 *   POST /api/switchDiyApp?name=<app>  show that custom app now
 *
 * The firmware's own text is crude and can't scroll, so every screen is laid
 * out by src/core/render.ts and sent as a finished 52x16 PNG. On top of that:
 * - The clock doesn't rotate custom apps by itself, so the driver does it.
 *   Each app gets a slot sized by its screen-time share of the cycle; apps
 *   with several pages flip through them and resume where they left off.
 * - There's no notify endpoint. A notification becomes a temporary app that
 *   is switched to, paged through, deleted, and then the rotation resumes.
 */

interface StockPayload {
  image?: { data: string; position: [number, number] }[];
}

/** One screen to post, and how long it stays up. */
interface Screen {
  payload: StockPayload;
  seconds: number;
}

const NOTIFY_APP = "notify";

export class StockDriver implements Driver {
  readonly name = "stock";

  /** Our apps on the clock, in rotation order. */
  private rotation = new Map<string, Screen[]>();
  private current?: string;
  private page = 0;
  private timer?: NodeJS.Timeout;
  /** Notifications run one at a time; rotation pauses while one is showing. */
  private notifyChain: Promise<void> = Promise.resolve();
  private notifying = false;
  private closed = false;
  /** Explicit screen-time % per app id (undefined = share the remainder). */
  private shares: Record<string, number | undefined> = {};
  private cycleSeconds = 120;
  /** When the current app's slot ends (ms). */
  private slotEnd = 0;
  /** Page to resume from, per app, for apps with more pages than fit a slot. */
  private cursor = new Map<string, number>();
  /** Last payload sent per app, so unchanged screens aren't re-sent (re-sending restarts GIFs). */
  private lastPosted = new Map<string, string>();

  constructor(private opts: HostConfig["stock"]) {}

  async connect(): Promise<void> {
    try {
      const res = await fetch(this.url("/getBase"), { signal: AbortSignal.timeout(this.opts.timeoutMs) });
      const info = (await res.json()) as { appVer?: string; mcuVer?: string };
      console.log(`[stock] connected to ${this.opts.baseUrl} (app ${info.appVer}, mcu ${info.mcuVer})`);
      // Remove our apps left behind by a crash or hot reload (they'd never rotate or update).
      const list = (await (await fetch(this.url("/api/customList"), { signal: AbortSignal.timeout(this.opts.timeoutMs) })).json()) as { apps?: string[] };
      for (const name of list.apps ?? []) if (name.startsWith(this.opts.appPrefix)) await this.postApp(name, {}).catch(() => {});
    } catch (err) {
      console.warn(`[stock] could not reach ${this.opts.baseUrl} yet:`, (err as Error).message);
    }
  }

  async pushApp(appId: string, content: AppContent): Promise<void> {
    const name = this.opts.appPrefix + appId;
    const screens = toScreens(content);
    const isNew = !this.rotation.has(name);
    this.rotation.set(name, screens);
    if (this.current === name) {
      // On screen right now: refresh the page being shown.
      this.page = Math.min(this.page, screens.length - 1);
      await this.postApp(name, screens[this.page].payload);
    } else {
      await this.postApp(name, screens[0].payload);
    }
    // First app to arrive: put it on screen and start rotating.
    if (isNew && !this.current && !this.notifying) await this.show(name);
  }

  async removeApp(appId: string): Promise<void> {
    const name = this.opts.appPrefix + appId;
    this.rotation.delete(name);
    await this.postApp(name, {});
    if (this.current === name) {
      this.current = undefined;
      if (!this.notifying) await this.advance();
    }
  }

  setShares(shares: Record<string, number | undefined>, cycleSeconds: number): void {
    this.shares = shares;
    this.cycleSeconds = cycleSeconds;
  }

  /** This app's slot length in seconds, from its share among the apps currently rotating. */
  private slotSeconds(name: string): number {
    const ids = [...this.rotation.keys()].map((n) => n.slice(this.opts.appPrefix.length));
    const pct = resolveShares(ids, this.shares)[name.slice(this.opts.appPrefix.length)] ?? 0;
    return (this.cycleSeconds * pct) / 100;
  }

  async notify(content: AppContent): Promise<void> {
    // Queue so overlapping alerts don't trample each other, and return right
    // away like AWTRIX does: callers shouldn't wait while the alert is on screen.
    this.notifyChain = this.notifyChain
      .then(() => this.showNotification(content))
      .catch((err) => console.warn("[stock] notification failed:", (err as Error).message));
  }

  async close({ removeFromClock = true } = {}): Promise<void> {
    this.closed = true;
    this.clearTimer();
    // Normally leave nothing of ours behind on the clock; `--once` keeps the
    // apps it pushed. A half-shown alert is always cleared.
    const names = removeFromClock ? [...this.rotation.keys()] : [];
    for (const name of [...names, this.opts.appPrefix + NOTIFY_APP]) {
      await this.postApp(name, {}).catch(() => {});
    }
    this.rotation.clear();
  }

  // ---- rotation ----

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Switch to an app and start flipping through its pages. */
  private async show(name: string): Promise<void> {
    this.clearTimer();
    if (this.closed) return;
    const screens = this.rotation.get(name);
    if (!screens) return this.advance();
    const slot = this.slotSeconds(name);
    if (slot < 1 && this.rotation.size > 1) {
      // 0% screen time: skip it this cycle.
      this.current = name;
      return this.advance();
    }
    const wasCurrent = this.current === name;
    this.current = name;
    this.page = (this.cursor.get(name) ?? 0) % screens.length;
    this.slotEnd = Date.now() + Math.max(1, slot) * 1000;
    try {
      await this.postApp(name, screens[this.page].payload);
      if (!wasCurrent) await this.post(`/api/switchDiyApp?name=${encodeURIComponent(name)}`);
    } catch (err) {
      console.warn(`[stock] show ${name} failed:`, (err as Error).message);
    }
    this.armPageTimer(screens[this.page].seconds);
  }

  private armPageTimer(pageSeconds: number): void {
    const left = this.slotEnd - Date.now();
    this.timer = setTimeout(() => void this.nextPage(), Math.max(200, Math.min(pageSeconds * 1000, left)));
  }

  private async nextPage(): Promise<void> {
    if (this.closed || this.notifying || !this.current) return;
    const name = this.current;
    const screens = this.rotation.get(name);
    if (!screens) return this.advance();
    const next = (this.page + 1) % screens.length;
    if (Date.now() >= this.slotEnd - 250) {
      // Slot used up: remember where we were so the next turn continues from there.
      this.cursor.set(name, next);
      return this.advance();
    }
    this.page = next;
    await this.postApp(name, screens[this.page].payload).catch((err) =>
      console.warn(`[stock] page ${this.page + 1} of ${name} failed:`, (err as Error).message),
    );
    this.armPageTimer(screens[this.page].seconds);
  }

  private async advance(): Promise<void> {
    if (this.closed || this.notifying) return;
    const names = [...this.rotation.keys()];
    if (names.length === 0) {
      this.current = undefined;
      return;
    }
    const i = this.current ? names.indexOf(this.current) : -1;
    await this.show(names[(i + 1) % names.length]);
  }

  private async showNotification(content: AppContent): Promise<void> {
    if (this.closed) return;
    const name = this.opts.appPrefix + NOTIFY_APP;
    this.notifying = true;
    this.clearTimer();
    const screens = toScreens(content, true);
    const repeats = Math.max(1, content.repeat ?? 1);
    try {
      await this.postApp(name, screens[0].payload);
      await this.post(`/api/switchDiyApp?name=${encodeURIComponent(name)}`);
      for (let r = 0; r < repeats; r++) {
        for (let i = 0; i < screens.length; i++) {
          if (r || i) await this.postApp(name, screens[i].payload);
          await new Promise((res) => setTimeout(res, screens[i].seconds * 1000));
        }
      }
    } finally {
      await this.postApp(name, {}).catch(() => {});
      this.notifying = false;
      // Resume the rotation: replay the app that was interrupted, or move on.
      const resume = this.current && this.rotation.has(this.current) ? this.current : undefined;
      this.current = undefined;
      if (resume) await this.show(resume);
      else await this.advance();
    }
  }

  // ---- http ----

  private url(path: string): string {
    return this.opts.baseUrl.replace(/\/$/, "") + path;
  }

  private async postApp(name: string, payload: StockPayload): Promise<void> {
    const json = JSON.stringify(payload);
    const isDelete = json === "{}";
    if (!isDelete && this.lastPosted.get(name) === json) return; // already on the clock
    await this.post(`/api/custom?name=${encodeURIComponent(name)}`, payload);
    if (isDelete) this.lastPosted.delete(name);
    else this.lastPosted.set(name, json);
  }

  private async post(path: string, body?: unknown): Promise<void> {
    const res = await fetch(this.url(path), {
      method: "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.opts.timeoutMs),
    });
    if (!res.ok) throw new Error(`POST ${path} -> HTTP ${res.status}`);
    const json = (await res.json().catch(() => undefined)) as { code?: number; message?: string } | undefined;
    if (json?.code !== undefined && json.code !== 200) throw new Error(`POST ${path} -> ${json.code} ${json.message ?? ""}`);
  }
}

// ---- content conversion ----

/** Render app content into finished frames for the clock. */
export function toScreens(content: AppContent, accent = false): Screen[] {
  return renderContent(content, { accent }).map((s) => ({
    payload: { image: [s.image ?? { data: s.canvas!.toDataUrl(), position: [0, 0] }] },
    seconds: s.seconds,
  }));
}
