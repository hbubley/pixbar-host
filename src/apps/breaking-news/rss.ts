/** Minimal dependency-free RSS 2.0 / Atom reader: just what a ticker needs. */

export interface Headline {
  id: string;
  title: string;
  link: string;
  source: string;
  published: number; // epoch ms
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…",
};

export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : undefined;
}

export function parseFeed(xml: string, source: string): Headline[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: Headline[] = [];
  for (const b of blocks) {
    const title = tag(b, "title");
    if (!title) continue;
    const link = tag(b, "link") ?? b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "";
    const date = tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date");
    const published = date ? Date.parse(date) : NaN;
    out.push({
      id: tag(b, "guid") ?? tag(b, "id") ?? link ?? title,
      title,
      link,
      source,
      published: Number.isNaN(published) ? Date.now() : published,
    });
  }
  return out;
}

export async function fetchFeed(url: string, source: string, timeoutMs = 10_000): Promise<Headline[]> {
  const res = await fetch(url, {
    headers: { "user-agent": "pixbar-host/0.1 (personal RSS reader)", accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
  return parseFeed(await res.text(), source);
}
