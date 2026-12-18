import type { AppContext, Driver, Logger, PixbarApp, SettingField } from "./types.js";
import type { HostConfig } from "./config.js";
import { resolveShares } from "./shares.js";

function makeLogger(prefix: string): Logger {
  return {
    info: (...a) => console.log(`[${prefix}]`, ...a),
    warn: (...a) => console.warn(`[${prefix}]`, ...a),
    error: (...a) => console.error(`[${prefix}]`, ...a),
  };
}

interface Slot {
  app: PixbarApp<any>;
  ctx?: AppContext<any>;
  timer?: NodeJS.Timeout;
  running: boolean;
  busy: boolean;
  /** Whether this app currently has a screen in the clock's rotation. */
  onClock: boolean;
  /** Bumped on every (re)start so stale renders from before a restart are dropped. */
  gen: number;
  lastRender?: string;
  lastError?: string;
  /** Last image the app drew (data URL), for the control panel. */
  preview?: string;
}

export interface AppStatus {
  id: string;
  name: string;
  description?: string;
  intervalSeconds: number;
  enabled: boolean;
  running: boolean;
  lastRender?: string;
  lastError?: string;
  settings: SettingField[];
  /** Current value of each setting. */
  values: Record<string, unknown>;
  /** Screen time % set by the user, or undefined for "auto". */
  share?: number;
  /** Resulting % of the rotation (0 when disabled or nothing to show). */
  effectiveShare: number;
  /** Last image the app drew (data URL), if it draws images. */
  preview?: string;
}

export class Scheduler {
  private slots = new Map<string, Slot>();
  private once = false;

  constructor(
    private driver: Driver,
    private config: HostConfig,
  ) {}

  /** Register every discovered app and start the enabled ones. */
  async start(apps: PixbarApp<any>[], { once = false } = {}): Promise<void> {
    this.once = once;
    for (const app of apps) this.slots.set(app.id, { app, running: false, busy: false, onClock: false, gen: 0 });
    for (const slot of this.slots.values()) {
      if (this.isEnabled(slot.app.id)) await this.startSlot(slot);
      else console.log(`[host] ${slot.app.id} disabled in config`);
    }
    this.pushShares();
    const n = [...this.slots.values()].filter((s) => s.running).length;
    console.log(`[host] running ${n}/${this.slots.size} app(s) via "${this.driver.name}" driver`);
  }

  isEnabled(id: string): boolean {
    return this.config.apps[id]?.enabled !== false;
  }

  list(): AppStatus[] {
    const shares = this.effectiveShares();
    return [...this.slots.values()].map((s) => ({
      id: s.app.id,
      name: s.app.name,
      description: s.app.description,
      intervalSeconds: s.app.intervalSeconds,
      enabled: this.isEnabled(s.app.id),
      running: s.running,
      lastRender: s.lastRender,
      lastError: s.lastError,
      settings: s.app.settings ?? [],
      values: Object.fromEntries(
        (s.app.settings ?? []).map((f) => [f.key, this.effectiveConfig(s.app)[f.key]]),
      ),
      share: this.explicitShare(s.app.id),
      effectiveShare: shares[s.app.id] ?? 0,
      preview: s.running ? s.preview : undefined,
    }));
  }

  private explicitShare(id: string): number | undefined {
    const v = this.config.apps[id]?.share;
    return typeof v === "number" ? v : undefined;
  }

  /**
   * Split across apps that currently have a screen in the rotation. Apps with
   * nothing to show (or that only send alerts) hand their time to the others.
   */
  private effectiveShares(): Record<string, number> {
    const ids = [...this.slots.values()].filter((s) => s.running && s.onClock).map((s) => s.app.id);
    return resolveShares(ids, Object.fromEntries(ids.map((id) => [id, this.explicitShare(id)])));
  }

  private pushShares(): void {
    const ids = [...this.slots.keys()];
    this.driver.setShares?.(
      Object.fromEntries(ids.map((id) => [id, this.explicitShare(id)])),
      this.config.rotation.cycleSeconds,
    );
  }

  /** Set an app's screen time % (undefined = auto). Caller persists config. */
  setShare(id: string, share: number | undefined): void {
    if (!this.slots.has(id)) throw new Error(`unknown app "${id}"`);
    if (share !== undefined && (!Number.isFinite(share) || share < 0 || share > 100))
      throw new Error("screen time must be 0-100");
    this.config.apps[id] = { ...this.config.apps[id], share };
    this.pushShares();
  }

  private effectiveConfig(app: PixbarApp<any>): Record<string, unknown> {
    const { enabled: _e, ...appConfig } = this.config.apps[app.id] ?? {};
    return { ...(app.defaultConfig ?? {}), ...appConfig };
  }

  /**
   * Change settings declared by the app, then restart it so they take effect.
   * Only keys in the app's `settings` are accepted. Caller persists config.
   */
  async updateSettings(id: string, patch: Record<string, unknown>): Promise<void> {
    const slot = this.slots.get(id);
    if (!slot) throw new Error(`unknown app "${id}"`);
    const fields = new Map((slot.app.settings ?? []).map((f) => [f.key, f]));
    for (const [key, value] of Object.entries(patch)) {
      const f = fields.get(key);
      if (!f) throw new Error(`"${key}" is not a setting of ${id}`);
      if (f.type === "select" && !f.options.some((o) => o.value === value))
        throw new Error(`invalid value for ${key}`);
      if (f.type === "boolean" && typeof value !== "boolean") throw new Error(`${key} must be true/false`);
      if (f.type === "text" && (typeof value !== "string" || value.length > 200))
        throw new Error(`${key} must be text under 200 characters`);
      if (f.type === "color" && (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)))
        throw new Error(`${key} must be a colour like #A1B2C3`);
      if (f.type === "checklist") {
        const allowed = new Set(f.groups.flatMap((g) => g.options.map((o) => o.value)));
        if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && allowed.has(v)))
          throw new Error(`invalid value for ${key}`);
      }
    }
    this.config.apps[id] = { ...this.config.apps[id], ...patch };
    if (slot.running) {
      await this.stopSlot(slot, false);
      await this.startSlot(slot);
    }
  }

  has(id: string): boolean {
    return this.slots.has(id);
  }

  /** Turn an app on or off at runtime. Caller is responsible for persisting config. */
  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const slot = this.slots.get(id);
    if (!slot) throw new Error(`unknown app "${id}"`);
    this.config.apps[id] = { ...this.config.apps[id], enabled };
    if (enabled && !slot.running) await this.startSlot(slot);
    if (!enabled && slot.running) await this.stopSlot(slot, true);
  }

  private async startSlot(slot: Slot): Promise<void> {
    const { app } = slot;
    const ctx: AppContext<any> = {
      config: this.effectiveConfig(app),
      log: makeLogger(app.id),
      notify: (content) => this.driver.notify(content),
    };
    slot.ctx = ctx;
    slot.gen++;
    slot.busy = false;
    slot.lastError = undefined;
    try {
      await app.setup?.(ctx);
    } catch (err) {
      slot.lastError = `setup: ${(err as Error).message}`;
      ctx.log.error("setup failed, app not started:", err);
      return;
    }
    slot.running = true;
    await this.tick(slot);
    if (!this.once) {
      slot.timer = setInterval(() => void this.tick(slot), Math.max(1, app.intervalSeconds) * 1000);
    }
    ctx.log.info("started");
  }

  private async stopSlot(slot: Slot, removeFromClock: boolean): Promise<void> {
    if (slot.timer) clearInterval(slot.timer);
    slot.timer = undefined;
    slot.running = false;
    try {
      if (slot.ctx) await slot.app.teardown?.(slot.ctx);
      if (removeFromClock && slot.onClock) {
        await this.driver.removeApp(slot.app.id);
        slot.onClock = false;
      }
    } catch (err) {
      slot.ctx?.log.error("teardown failed:", err);
    }
    slot.ctx?.log.info("stopped");
  }

  private async tick(slot: Slot): Promise<void> {
    if (slot.busy || !slot.running || !slot.ctx) return; // in flight or stopped
    const gen = slot.gen;
    slot.busy = true;
    try {
      const content = await slot.app.render(slot.ctx);
      if (!slot.running || gen !== slot.gen) return; // toggled or restarted while rendering
      slot.preview = content?.image?.data;
      if (content) {
        await this.driver.pushApp(slot.app.id, content);
        slot.onClock = true;
      } else if (slot.onClock) {
        await this.driver.removeApp(slot.app.id);
        slot.onClock = false;
      }
      slot.lastRender = new Date().toISOString();
      slot.lastError = undefined;
    } catch (err) {
      slot.lastError = (err as Error).message;
      slot.ctx.log.error("render failed:", err);
    } finally {
      if (gen === slot.gen) slot.busy = false;
    }
  }

  async stop({ removeFromClock = true } = {}): Promise<void> {
    for (const slot of this.slots.values()) if (slot.running) await this.stopSlot(slot, removeFromClock);
    await this.driver.close?.({ removeFromClock });
  }
}
