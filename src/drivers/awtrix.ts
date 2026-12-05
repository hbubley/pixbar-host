import type { AppContent, Driver } from "../core/types.js";
import type { HostConfig } from "../core/config.js";

/**
 * Talks to AWTRIX-style firmware over HTTP:
 *   POST /api/custom?name=<app>  body = app JSON (empty body removes the app)
 *   POST /api/notify             body = notification JSON
 *
 * These are the upstream AWTRIX endpoints. The TC002 port (awtrix-ng-tc002)
 * is unofficial, so check them against your clock's web UI/API docs first.
 */
export class AwtrixDriver implements Driver {
  readonly name = "awtrix";

  constructor(private opts: HostConfig["awtrix"]) {}

  async connect(): Promise<void> {
    try {
      await this.request("GET", "/api/stats");
      console.log(`[awtrix] connected to ${this.opts.baseUrl}`);
    } catch (err) {
      console.warn(`[awtrix] could not reach ${this.opts.baseUrl} yet:`, (err as Error).message);
    }
  }

  pushApp(appId: string, content: AppContent): Promise<void> {
    return this.request("POST", `/api/custom?name=${encodeURIComponent(this.opts.appPrefix + appId)}`, content);
  }

  removeApp(appId: string): Promise<void> {
    return this.request("POST", `/api/custom?name=${encodeURIComponent(this.opts.appPrefix + appId)}`);
  }

  notify(content: AppContent): Promise<void> {
    return this.request("POST", "/api/notify", content);
  }

  private async request(method: string, path: string, body?: unknown): Promise<void> {
    const res = await fetch(this.opts.baseUrl.replace(/\/$/, "") + path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.opts.timeoutMs),
    });
    if (!res.ok) throw new Error(`${method} ${path} -> HTTP ${res.status}`);
  }
}
