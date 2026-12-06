export type Lean = "left" | "right" | "center";

export interface Headline {
  id: string;
  title: string;
  link: string;
  source: string;
  published: number; // epoch ms
}

export interface Cluster {
  words: Set<string>;
  headlines: Headline[];
  sources: Set<string>;
}

export interface Feed {
  name: string;
  url: string;
  lean: Lean;
  enabled?: boolean;
}

export interface BreakingNewsConfig {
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

export interface Alerted {
  words: Set<string>;
  at: number;
}
