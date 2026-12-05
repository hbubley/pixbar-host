import { readdir, access } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { PixbarApp } from "./types.js";

const APPS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "apps");
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function findEntry(dir: string): Promise<string | null> {
  for (const file of ["index.js", "index.ts"]) {
    try {
      await access(join(dir, file));
      return join(dir, file);
    } catch {
      /* try next */
    }
  }
  return null;
}

/** Every folder in src/apps with an index file that default-exports a PixbarApp. */
export async function discoverApps(): Promise<PixbarApp<any>[]> {
  const entries = await readdir(APPS_DIR, { withFileTypes: true });
  const apps: PixbarApp<any>[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    const file = await findEntry(join(APPS_DIR, entry.name));
    if (!file) continue;

    const mod = await import(pathToFileURL(file).href);
    const app = mod.default as PixbarApp | undefined;
    if (!app || typeof app.render !== "function") {
      console.warn(`[registry] ${entry.name}: no default-exported app, skipped.`);
      continue;
    }
    if (!ID_PATTERN.test(app.id)) {
      console.warn(`[registry] ${entry.name}: invalid id "${app.id}", skipped.`);
      continue;
    }
    if (seen.has(app.id)) {
      console.warn(`[registry] duplicate app id "${app.id}", skipped.`);
      continue;
    }
    seen.add(app.id);
    apps.push(app);
  }
  return apps.sort((a, b) => a.id.localeCompare(b.id));
}
