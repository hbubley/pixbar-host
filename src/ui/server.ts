import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Scheduler } from "../core/scheduler.js";
import { saveAppConfig, type HostConfig } from "../core/config.js";
import { PAGE } from "./page.js";

/**
 * Tiny control panel. No dependencies.
 *   GET  /                      HTML page
 *   GET  /api/apps              list apps + status
 *   POST /api/apps/:id          body {"enabled": true|false}
 *   POST /api/apps/:id/settings body {"<setting key>": value, ...}
 *   POST /api/apps/:id/share    body {"share": 0-100 | null}   (null = auto)
 */
export function startUi(scheduler: Scheduler, config: HostConfig) {
  const server = createServer(async (req, res) => {
    try {
      await route(req, res);
    } catch (err) {
      json(res, 500, { error: (err as Error).message });
    }
  });

  async function route(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://x");

    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(PAGE);
    }
    if (req.method === "GET" && url.pathname === "/api/apps") {
      return json(res, 200, { driver: config.driver, cycleSeconds: config.rotation.cycleSeconds, apps: scheduler.list() });
    }
    const m = url.pathname.match(/^\/api\/apps\/([a-z0-9-]+)$/);
    if (req.method === "POST" && m) {
      const id = m[1];
      if (!scheduler.has(id)) return json(res, 404, { error: `unknown app "${id}"` });
      const body = await readJson(req);
      if (typeof body?.enabled !== "boolean") return json(res, 400, { error: 'body must be {"enabled": boolean}' });
      await scheduler.setEnabled(id, body.enabled);
      await saveAppConfig(config, id, ["enabled"]);
      return json(res, 200, scheduler.list().find((a) => a.id === id));
    }
    const ms = url.pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/settings$/);
    if (req.method === "POST" && ms) {
      const id = ms[1];
      if (!scheduler.has(id)) return json(res, 404, { error: `unknown app "${id}"` });
      const body = await readJson(req);
      if (!body || typeof body !== "object" || Array.isArray(body))
        return json(res, 400, { error: "body must be a JSON object of settings" });
      try {
        await scheduler.updateSettings(id, body);
      } catch (err) {
        return json(res, 400, { error: (err as Error).message });
      }
      await saveAppConfig(config, id, Object.keys(body));
      return json(res, 200, scheduler.list().find((a) => a.id === id));
    }
    const mh = url.pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/share$/);
    if (req.method === "POST" && mh) {
      const id = mh[1];
      if (!scheduler.has(id)) return json(res, 404, { error: `unknown app "${id}"` });
      const body = await readJson(req);
      const share = body?.share;
      if (share !== null && typeof share !== "number") return json(res, 400, { error: 'body must be {"share": number|null}' });
      try {
        scheduler.setShare(id, share ?? undefined);
      } catch (err) {
        return json(res, 400, { error: (err as Error).message });
      }
      await saveAppConfig(config, id, ["share"]);
      return json(res, 200, scheduler.list().find((a) => a.id === id));
    }
    json(res, 404, { error: "not found" });
  }

  server.listen(config.ui.port, config.ui.host, () => {
    const shown = config.ui.host === "0.0.0.0" ? "localhost" : config.ui.host;
    console.log(`[ui] control panel at http://${shown}:${config.ui.port}`);
  });
  return server;
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
}

async function readJson(req: IncomingMessage): Promise<any> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new Error("body too large");
  }
  try {
    return JSON.parse(raw || "null");
  } catch {
    return null;
  }
}
