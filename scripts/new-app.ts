import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";

const id = process.argv[2];
if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
  console.error("Usage: npm run new-app <app-id>   (lowercase, dashes, e.g. spotify-now-playing)");
  process.exit(1);
}

const dir = join("src", "apps", id);
try {
  await access(dir);
  console.error(`${dir} already exists`);
  process.exit(1);
} catch {
  /* good, doesn't exist */
}

const name = id.replace(/(^|-)(\w)/g, (_, sep, c) => (sep ? " " : "") + c.toUpperCase());

await mkdir(dir, { recursive: true });
await writeFile(
  join(dir, "index.ts"),
  `import { defineApp } from "../../core/types.js";

interface Config {
  // options read from pixbar.config.json -> apps["${id}"]
}

export default defineApp<Config>({
  id: "${id}",
  name: "${name}",
  intervalSeconds: 30,
  defaultConfig: {},

  async setup({ log }) {
    log.info("ready");
  },

  async render() {
    return { text: "${name}", color: "#FFFFFF", duration: 5 };
  },
});
`,
);
console.log(`Created ${dir}/index.ts. Restart \`npm run dev\` and it will be picked up.`);
