import type { Driver } from "../core/types.js";
import type { HostConfig } from "../core/config.js";
import { ConsoleDriver } from "./console.js";
import { AwtrixDriver } from "./awtrix.js";
import { StockDriver } from "./stock.js";

export function createDriver(config: HostConfig): Driver {
  switch (config.driver) {
    case "console":
      return new ConsoleDriver();
    case "awtrix":
      return new AwtrixDriver(config.awtrix);
    case "stock":
      return new StockDriver(config.stock);
    default:
      throw new Error(`Unknown driver "${config.driver}"`);
  }
}
