/**
 * ESPN's public (unofficial, keyless) scoreboard endpoint:
 *   https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard
 * Undocumented, so parse defensively.
 */

export interface League {
  path: string; // e.g. "soccer/eng.1"
  tag: string; // short label shown on the ticker
}

export interface Sport {
  label: string;
  leagues: League[];
}

export const SPORTS: Record<string, Sport> = {
  soccer: {
    label: "Soccer",
    leagues: [
      { path: "soccer/eng.1", tag: "EPL" },
      { path: "soccer/esp.1", tag: "LIGA" },
      { path: "soccer/ger.1", tag: "BUN" },
      { path: "soccer/ita.1", tag: "SA" },
      { path: "soccer/fra.1", tag: "L1" },
      { path: "soccer/usa.1", tag: "MLS" },
      { path: "soccer/mex.1", tag: "LMX" },
      { path: "soccer/uefa.champions", tag: "UCL" },
      { path: "soccer/uefa.europa", tag: "UEL" },
    ],
  },
  nfl: { label: "NFL", leagues: [{ path: "football/nfl", tag: "NFL" }] },
  "college-football": { label: "College Football", leagues: [{ path: "football/college-football", tag: "NCAAF" }] },
  nba: { label: "NBA", leagues: [{ path: "basketball/nba", tag: "NBA" }] },
  wnba: { label: "WNBA", leagues: [{ path: "basketball/wnba", tag: "WNBA" }] },
  "college-basketball": {
    label: "College Basketball",
    leagues: [{ path: "basketball/mens-college-basketball", tag: "NCAAB" }],
  },
  mlb: { label: "MLB", leagues: [{ path: "baseball/mlb", tag: "MLB" }] },
  nhl: { label: "NHL", leagues: [{ path: "hockey/nhl", tag: "NHL" }] },
};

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

export async function fetchScoreboard(league: League, timeoutMs = 10_000): Promise<Game[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/${league.path}/scoreboard`;
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${league.tag}: HTTP ${res.status}`);
  return parseScoreboard(await res.json(), league.tag);
}

export function parseScoreboard(data: any, tag: string): Game[] {
  const games: Game[] = [];
  for (const ev of data?.events ?? []) {
    const comp = ev?.competitions?.[0];
    const status = comp?.status ?? ev?.status;
    const state = status?.type?.state as GameState | undefined;
    const teams = comp?.competitors ?? [];
    const home = teams.find((c: any) => c.homeAway === "home") ?? teams[0];
    const away = teams.find((c: any) => c.homeAway === "away") ?? teams[1];
    if (!state || !home || !away) continue;

    const side = (c: any) => ({
      abbr: String(c.team?.abbreviation ?? c.team?.shortDisplayName ?? "?").toUpperCase(),
      score: String(c.score ?? ""),
    });
    games.push({
      id: String(ev.id),
      league: tag,
      state,
      away: side(away),
      home: side(home),
      status: shortStatus(state, status?.type?.shortDetail ?? status?.type?.detail ?? "", Date.parse(ev.date ?? comp?.date ?? "") || 0),
      start: Date.parse(ev.date ?? comp?.date ?? "") || 0,
    });
  }
  return games;
}

function shortStatus(state: GameState, detail: string, start: number): string {
  if (state === "pre") return start ? kickoff(new Date(start)) : detail;
  if (state === "post") return /FT|AET|PEN/i.test(detail) ? detail : "F";
  return detail
    .replace(/\s*-\s*/g, " ")
    .replace(/^(\d)(st|nd|rd|th) Quarter$/i, "Q$1")
    .replace(/^Halftime$/i, "HT")
    .trim();
}

/** Compact local kickoff: "2:45P" today, otherwise the weekday ("SAT"). */
function kickoff(d: Date, now = new Date()): string {
  if (d.toDateString() !== now.toDateString()) {
    return d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  }
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "A" : "P"}`;
}
