import type { Headline } from "./rss.js";

/**
 * "Is this big?" heuristics. RSS feeds don't flag breaking news, so a story
 * counts as big when either:
 *   1. its headline is explicitly marked (BREAKING, JUST IN, ...) or contains
 *      one of your own trigger keywords, or
 *   2. several different outlets publish the same story within a short window.
 */

const STOP = new Set(
  ("the a an and or but of to in on at for from with by as is are was were be been has have had " +
    "after over into about amid says said new his her their its this that than more just what who " +
    "why how will would could after before during against under up out off not no it he she they " +
    "you we our your report reports video watch live update updates first").split(" "),
);

export function keywords(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[’']s\b/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  );
}

export function sameStory(a: Set<string>, b: Set<string>, minShared: number): boolean {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const jaccard = shared / (a.size + b.size - shared || 1);
  return shared >= minShared || jaccard >= 0.4;
}

export function markedBreaking(title: string, triggers: string[]): string | null {
  const t = title.toLowerCase();
  for (const k of triggers) if (k && t.includes(k.toLowerCase())) return k;
  return null;
}

export interface Cluster {
  words: Set<string>;
  headlines: Headline[];
  sources: Set<string>;
}

/** Group recent headlines from all feeds into stories. */
export function cluster(headlines: Headline[], minShared: number): Cluster[] {
  const clusters: Cluster[] = [];
  for (const h of [...headlines].sort((a, b) => a.published - b.published)) {
    const words = keywords(h.title);
    if (words.size < 2) continue;
    const match = clusters.find((c) => sameStory(c.words, words, minShared));
    if (match) {
      match.headlines.push(h);
      match.sources.add(h.source);
      for (const w of words) match.words.add(w);
    } else {
      clusters.push({ words, headlines: [h], sources: new Set([h.source]) });
    }
  }
  return clusters;
}
