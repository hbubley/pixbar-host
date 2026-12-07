import { inspect } from "node:util";
import { loadConfig } from "./core/config.js";
import { discoverApps } from "./core/registry.js";
import { Scheduler } from "./core/scheduler.js";
import { createDriver } from "./drivers/index.js";
import { startUi } from "./ui/server.js";

const once = process.argv.includes("--once");

const config = await loadConfig();
const driver = createDriver(config);
await driver.connect?.();

const apps = await discoverApps();
console.log(`[host] found apps: ${apps.map((a) => a.id).join(", ") || "(none)"}`);

const scheduler = new Scheduler(driver, config);
await scheduler.start(apps, { once });

if (once) {
  await scheduler.stop({ removeFromClock: false });
} else {
  const ui = config.ui.enabled ? startUi(scheduler, config) : undefined;
  const shutdown = async () => {
    console.log("\n[host] shutting down…");
    ui?.close();
    await scheduler.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  // A long-running host shouldn't die (and freeze the clock on its last frame)
  // over one stray network error, e.g. a socket torn down while the Mac slept.
  // Log it in full so the cause is visible, and keep going.
  process.on("uncaughtException", (err) => console.error("[host] uncaught exception (continuing):", inspect(err)));
  process.on("unhandledRejection", (err) => console.error("[host] unhandled rejection (continuing):", inspect(err)));
}
