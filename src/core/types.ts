/** Physical size of the TC002 LED matrix. (51, 15) is the bottom-right LED. */
export const DISPLAY = { width: 52, height: 16 } as const;

/** Hex colour, e.g. "#FF8800". */
export type Color = string;

/**
 * Drawing primitives, using AWTRIX's draw-command shape so the AWTRIX driver
 * can pass them straight through. Coordinates are physical pixels.
 */
export type DrawCommand =
  | { dp: [x: number, y: number, color: Color] } // pixel
  | { dl: [x0: number, y0: number, x1: number, y1: number, color: Color] } // line
  | { dr: [x: number, y: number, w: number, h: number, color: Color] } // rectangle outline
  | { df: [x: number, y: number, w: number, h: number, color: Color] } // filled rectangle
  | { dc: [x: number, y: number, r: number, color: Color] } // circle outline
  | { dfc: [x: number, y: number, r: number, color: Color] } // filled circle
  | { dt: [x: number, y: number, text: string, color: Color] }; // text

/** What an app wants on screen right now. */
/** A run of text in its own colour, for multi-coloured text. */
export interface TextFragment {
  t: string;
  /** Hex colour without "#", e.g. "00FF00" (AWTRIX format). */
  c: string;
}

/** One row of small (5px) text: optional left / centre / right parts, each in its own colour. */
export interface TextRow {
  left?: TextFragment;
  center?: TextFragment;
  right?: TextFragment;
}

/** One screen of up to two small-text rows. */
export interface Page {
  rows: TextRow[];
  /** Seconds on screen (default 3). */
  seconds?: number;
}

export interface AppContent {
  /**
   * Screens shown one after another during this app's turn. The stock driver
   * uses these instead of `text` (its firmware can't scroll). Other drivers
   * ignore them, so keep `text` filled in too.
   */
  pages?: Page[];
  /** Plain string, or coloured fragments. Long text scrolls automatically. */
  text?: string | TextFragment[];
  /** Icon id or name known to the clock's firmware. */
  icon?: string;
  color?: Color;
  /** Seconds this app stays on screen per rotation. */
  duration?: number;
  /** 0-100 progress bar along the bottom. */
  progress?: number;
  draw?: DrawCommand[];
  /**
   * A PNG or animated GIF as a data URL ("data:image/gif;base64,..."), drawn
   * at `position` (default top-left). Stock firmware only; GIFs loop on the clock.
   */
  image?: { data: string; position?: [x: number, y: number] };
  /** Times long text scrolls before moving on (overrides duration). */
  repeat?: number;
  /** Scroll speed as a % of normal (100 = default). */
  scrollSpeed?: number;

  // ---- notification-only options (ignored for apps) ----
  /** Queue behind other notifications instead of replacing the current one. */
  stack?: boolean;
  /** Stay on screen until dismissed with the middle button. */
  hold?: boolean;
  /** Turn the display on if it's off. */
  wakeup?: boolean;
  /** 0 = icon fixed, 1 = icon scrolls away once, 2 = icon scrolls and returns. */
  pushIcon?: 0 | 1 | 2;
}

export interface Logger {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface AppContext<TConfig = Record<string, unknown>> {
  /** This app's section of pixbar.config.json (minus "enabled"). */
  config: TConfig;
  log: Logger;
  /** Show a one-off notification on top of the app rotation. */
  notify(content: AppContent): Promise<void>;
}

/**
 * A setting shown in the control panel. Changing it updates the app's config
 * key of the same name, saves it, and restarts the app.
 */
export type SettingField = (
  | { type: "select"; options: SettingOption[] }
  | { type: "boolean" }
  | { type: "text"; placeholder?: string }
  /** "#RRGGBB" from a colour picker. */
  | { type: "color" }
  /**
   * Tick boxes, saved as a list of values. With `invert`, the list holds the
   * values that are *unticked*, so items added later start out ticked.
   */
  | { type: "checklist"; groups: { label: string; options: SettingOption[] }[]; invert?: boolean }
) & {
  key: string;
  label: string;
  /** Fields with the same section are shown together under that heading. */
  section?: string;
};

export interface SettingOption {
  value: string;
  label: string;
}

export interface PixbarApp<TConfig = Record<string, unknown>> {
  /** Unique, lowercase, dash-separated. Used as the app name on the clock. */
  id: string;
  name: string;
  description?: string;
  /** How often render() is called. */
  intervalSeconds: number;
  /** Config used when pixbar.config.json has no entry for this app. */
  defaultConfig?: TConfig;
  /** Settings to expose in the control panel. */
  settings?: SettingField[];
  setup?(ctx: AppContext<TConfig>): void | Promise<void>;
  /** Return content to show, or null to hide the app from the rotation. */
  render(ctx: AppContext<TConfig>): AppContent | null | Promise<AppContent | null>;
  teardown?(ctx: AppContext<TConfig>): void | Promise<void>;
}

/** Helper that gives apps full type-checking without extra boilerplate. */
export function defineApp<TConfig = Record<string, unknown>>(
  app: PixbarApp<TConfig>,
): PixbarApp<TConfig> {
  return app;
}

/** A driver is the only thing that knows how to talk to the clock. */
export interface Driver {
  readonly name: string;
  connect?(): Promise<void>;
  pushApp(appId: string, content: AppContent): Promise<void>;
  removeApp(appId: string): Promise<void>;
  notify(content: AppContent): Promise<void>;
  /**
   * Screen-time split for the rotation: app id -> explicit percent (undefined =
   * share the remainder). Drivers that don't rotate apps themselves ignore it.
   */
  setShares?(shares: Record<string, number | undefined>, cycleSeconds: number): void;
  /** Shut down. With removeFromClock: false, leave the apps' last content on the clock. */
  close?(opts?: { removeFromClock?: boolean }): Promise<void>;
}
