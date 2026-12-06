export interface League {
  path: string; // e.g. "soccer/eng.1"
  tag: string; // short label shown on the ticker
}

export interface Sport {
  label: string;
  leagues: League[];
}

export type GameState = "pre" | "in" | "post";

export interface Game {
  id: string;
  league: string; // tag
  state: GameState;
  away: { abbr: string; score: string };
  home: { abbr: string; score: string };
  /** "67'", "HT", "Q3 5:21", "Final", "7:30 PM" ... */
  status: string;
  start: number;
}

export interface SportsConfig {
  /** Key of SPORTS, chosen from the dropdown. */
  sport: string;
  /** "live" = games in progress only; "today" = live + upcoming + finals today. */
  show: "live" | "today";
  /** Optional comma-separated team abbreviations, e.g. "ARS, LIV, KC". */
  teams: string;
  /** Prefix each game with its league (useful for soccer). */
  showLeague: boolean;
  maxGames: number;
  icon?: string;
}
