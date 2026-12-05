import { readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";

export interface AppConfigEntry {
  enabled?: boolean;
  [key: string]: unknown;
}

export interface HostConfig {
  /** "console" prints to the terminal; "stock" talks to Ulanzi's own firmware; "awtrix" to AWTRIX firmware. */
  driver: "console" | "awtrix" | "stock";
  awtrix: {
    /** e.g. "http://192.168.1.50" (add the port if it isn't 80) */
    baseUrl: string;
    /** Prefixed to app ids on the clock so yours don't clash with built-ins. */
    appPrefix: string;
    timeoutMs: number;
  };
  stock: {
    /** The clock's IP, e.g. "http://192.168.1.203". */
    baseUrl: string;
    /** Prefixed to app ids on the clock so yours don't clash with built-ins. */
    appPrefix: string;
    timeoutMs: number;
  };
  rotation: {
    /** Length of one full rotation; app screen-time percentages are of this. */
    cycleSeconds: number;
  };
  ui: {
    enabled: boolean;
    port: number;
    /** "127.0.0.1" = this computer only. "0.0.0.0" = reachable from your phone/LAN. */
    host: string;
  };
  apps: Record<string, AppConfigEntry>;
}

const DEFAULTS: HostConfig = {
  driver: "console",
  awtrix: { baseUrl: "http://192.168.1.50", appPrefix: "ph-", timeoutMs: 5000 },
  stock: { baseUrl: "http://192.168.1.50", appPrefix: "ph-", timeoutMs: 5000 },
  rotation: { cycleSeconds: 120 },
  ui: { enabled: true, port: 3000, host: "127.0.0.1" },
  apps: {},
};

export const CONFIG_PATH = resolve(process.env.PIXBAR_CONFIG ?? "pixbar.config.json");

export async function loadConfig(path = CONFIG_PATH): Promise<HostConfig> {
  let raw: Partial<HostConfig> = {};
  try {
    raw = JSON.parse(await readFile(path, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    console.warn(`[config] ${path} not found, using defaults (console driver).`);
  }
  const config: HostConfig = {
    ...DEFAULTS,
    ...raw,
    awtrix: { ...DEFAULTS.awtrix, ...raw.awtrix },
    stock: { ...DEFAULTS.stock, ...raw.stock },
    rotation: { ...DEFAULTS.rotation, ...raw.rotation },
    ui: { ...DEFAULTS.ui, ...raw.ui },
    apps: { ...raw.apps },
  };
  if (process.env.PIXBAR_DRIVER) config.driver = process.env.PIXBAR_DRIVER as HostConfig["driver"];
  if (process.env.PIXBAR_UI_PORT) config.ui.port = Number(process.env.PIXBAR_UI_PORT);
  return config;
}

/**
 * Persist one app's settings (enabled flag + any changed keys), merged into
 * whatever is on disk, so hand edits elsewhere and env-var overrides aren't
 * clobbered.
 */
export async function saveAppConfig(
  config: HostConfig,
  appId: string,
  keys: string[],
  path = CONFIG_PATH,
): Promise<void> {
  let disk: Record<string, any> = {};
  try {
    disk = JSON.parse(await readFile(path, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  disk.apps ??= {};
  const entry = config.apps[appId] ?? {};
  disk.apps[appId] = { ...disk.apps[appId], ...Object.fromEntries(keys.map((k) => [k, entry[k]])) };
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(disk, null, 2) + "\n");
  await rename(tmp, path); // atomic replace
}
