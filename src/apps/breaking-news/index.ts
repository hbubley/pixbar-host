import { defineApp } from "../../core/types.js";
import { fetchFeed, type Headline } from "./rss.js";
import { cluster, keywords, markedBreaking, sameStory } from "./detect.js";

type Lean = "left" | "right" | "center";

interface Feed {
  name: string;
  url: string;
  lean: Lean;
  enabled?: boolean;
}

interface BreakingNewsConfig {
  feeds: Feed[];
  /** Which sides of the spectrum to watch. */
  leans: Lean[];
  /**
   * Multi-outlet alerts must include at least one left AND one right outlet.
   * Filters out stories only one side cares about; only applies when both
   * sides are in `leans`.
   */
  requireBothSides: boolean;
  /** Phrases that make a headline breaking on their own (case-insensitive). */
  triggers: string[];
  /** Alert when this many different outlets run the same story... */
  minSources: number;
  /** ...within this many minutes. */
  windowMinutes: number;
  /** Shared significant words needed to call two headlines the same story. */
  minSharedWords: number;
  /** Safety valve so a busy news day doesn't take over the clock. */
  maxAlertsPerHour: number;
  /** Don't re-alert the same story for this long. */
  repeatAfterHours: number;
  /** How many times the headline scrolls past. */
  scrollRepeats: number;
  color: string;
  icon?: string;
  /** Show the newest headline once at startup, to test the setup. */
  alertOnStart: boolean;
}

interface Alerted {
  words: Set<string>;
  at: number;
}

const seen = new Set<string>();
const recent: Headline[] = [];
let alerted: Alerted[] = [];
let primed = false;

export default defineApp<BreakingNewsConfig>({
  id: "breaking-news",
  name: "Breaking News",
  description: "Scrolls a headline when a big story breaks, then returns to your apps.",
  intervalSeconds: 120,
  defaultConfig: {
    feeds: [
      // right-leaning
      { name: "Fox News", lean: "right", url: "https://moxie.foxnews.com/google-publisher/latest.xml" },
      { name: "Daily Wire", lean: "right", url: "https://www.dailywire.com/feeds/rss.xml" },
      { name: "The Blaze", lean: "right", url: "https://www.theblaze.com/feeds/feed.rss" },
      // left-leaning
      { name: "NY Times", lean: "left", url: "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml" },
      { name: "Washington Post", lean: "left", url: "https://www.washingtonpost.com/arcio/rss/" },
      { name: "NBC News", lean: "left", url: "https://feeds.nbcnews.com/nbcnews/public/news" },
      { name: "MS NOW", lean: "left", url: "https://www.ms.now/feed" },
      {
        // CNN's own RSS stopped updating; Google News limited to cnn.com is the workaround.
        name: "CNN",
        lean: "left",
        url: "https://news.google.com/rss/search?q=site:cnn.com+when:1h&hl=en-US&gl=US&ceid=US:en",
      },
    ],
    leans: ["right", "left"],
    requireBothSides: true,
    triggers: ["breaking", "just in", "developing", "alert:"],
    minSources: 3,
    windowMinutes: 90,
    minSharedWords: 3,
    maxAlertsPerHour: 4,
    repeatAfterHours: 12,
    scrollRepeats: 2,
    color: "#FF3B30",
    alertOnStart: false,
  },

  setup({ config, log }) {
    const feeds = activeFeeds(config);
    if (!feeds.length) throw new Error(`no enabled feeds for leans ${JSON.stringify(config.leans)}`);
    log.info(`watching ${feeds.map((f) => `${f.name} (${f.lean})`).join(", ")}`);
  },

  async render({ config, log, notify }) {
    const feeds = activeFeeds(config);
    const leanOf = new Map(feeds.map((f) => [f.name, f.lean]));
    const bothSides =
      config.requireBothSides && config.leans.includes("left") && config.leans.includes("right");

    // 1. Pull every feed; one failing feed shouldn't stop the others.
    const results = await Promise.allSettled(feeds.map((f) => fetchFeed(f.url, f.name)));
    const fresh: Headline[] = [];
    results.forEach((r, i) => {
      if (r.status === "rejected") return log.warn(`${feeds[i].name} failed:`, (r.reason as Error).message);
      for (const h of r.value) {
        // Google News appends " - Outlet" to titles.
        h.title = h.title.replace(new RegExp(`\\s+-\\s+${escapeRe(h.source)}$`, "i"), "");
        const key = `${h.source}|${h.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(h);
        recent.push(h);
      }
    });
    if (results.every((r) => r.status === "rejected")) throw new Error("all feeds failed");

    const now = Date.now();
    const windowMs = config.windowMinutes * 60_000;
    prune(recent, (h) => now - h.published < windowMs);
    alerted = alerted.filter((a) => now - a.at < config.repeatAfterHours * 3_600_000);
    if (seen.size > 5000) seen.clear(); // crude cap; feeds only hold ~25 items each

    // 2. First run: remember what's already out there so we don't alert on old news.
    if (!primed) {
      primed = true;
      log.info(`primed with ${fresh.length} existing headlines`);
      if (config.alertOnStart && recent.length) {
        const newest = recent.reduce((a, b) => (b.published > a.published ? b : a));
        await send(newest, "TEST");
      }
      return null;
    }

    // 3. Decide what's big.
    const candidates: { h: Headline; why: string }[] = [];
    for (const h of fresh) {
      const k = markedBreaking(h.title, config.triggers);
      if (k) candidates.push({ h, why: `marked "${k}"` });
    }
    for (const c of cluster(recent, config.minSharedWords)) {
      const hasFresh = c.headlines.some((h) => fresh.includes(h));
      if (!hasFresh || c.sources.size < config.minSources) continue;
      const sides = new Set([...c.sources].map((s) => leanOf.get(s)));
      if (bothSides && !(sides.has("left") && sides.has("right"))) continue;
      // Use the headline from whichever outlet is listed first in your feeds.
      const lead =
        feeds.map((f) => c.headlines.find((h) => h.source === f.name)).find(Boolean) ?? c.headlines[0];
      candidates.push({ h: lead, why: `${c.sources.size} outlets: ${[...c.sources].join(", ")}` });
    }

    // 4. De-dupe, rate-limit, notify.
    for (const { h, why } of candidates) {
      const words = keywords(h.title);
      if (alerted.some((a) => sameStory(a.words, words, config.minSharedWords))) continue;
      const lastHour = alerted.filter((a) => now - a.at < 3_600_000).length;
      if (lastHour >= config.maxAlertsPerHour) {
        log.warn(`rate limit hit, skipped: ${h.title}`);
        break;
      }
      alerted.push({ words, at: now });
      log.info(`ALERT (${why}): ${h.title}`);
      await send(h, "BREAKING");
    }

    return null; // never takes a slot in the rotation: alerts only

    function send(h: Headline, label: string) {
      return notify({
        text: `${label}: ${h.title.replace(/^(breaking( news)?|just in)\s*[:\-–—|]\s*/i, "")}  ·  ${h.source}`,
        color: config.color,
        icon: config.icon,
        repeat: config.scrollRepeats,
        pushIcon: 2,
        stack: true,
        wakeup: true,
      });
    }
  },
});

function activeFeeds(config: BreakingNewsConfig): Feed[] {
  return config.feeds.filter((f) => f.enabled !== false && config.leans.includes(f.lean));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function prune<T>(arr: T[], keep: (x: T) => boolean) {
  let w = 0;
  for (const x of arr) if (keep(x)) arr[w++] = x;
  arr.length = w;
}
