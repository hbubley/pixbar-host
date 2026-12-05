import { defineApp, type Page, type TextFragment } from "../../core/types.js";
import { SPORTS, fetchScoreboard, type Game } from "./espn.js";

interface SportsConfig {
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

const COLORS = {
  live: "2ECC71",
  pre: "FFFFFF",
  final: "8A919E",
  status: "F5C542",
  league: "5DADE2",
  sep: "444444",
};

export default defineApp<SportsConfig>({
  id: "sports-scores",
  name: "Sports Scores",
  description: "Scrolling scores for the sport you pick.",
  intervalSeconds: 30,
  defaultConfig: { sport: "soccer", show: "live", teams: "", showLeague: true, maxGames: 20 },

  settings: [
    {
      key: "sport",
      label: "Sport",
      type: "select",
      options: Object.entries(SPORTS).map(([value, s]) => ({ value, label: s.label })),
    },
    {
      key: "show",
      label: "Show",
      type: "select",
      options: [
        { value: "live", label: "Live games only" },
        { value: "today", label: "Live + today's games" },
      ],
    },
    { key: "teams", label: "Only these teams", type: "text", placeholder: "e.g. ARS, LIV (blank = all)" },
    { key: "showLeague", label: "Show league tag", type: "boolean" },
  ],

  setup({ config, log }) {
    const sport = SPORTS[config.sport];
    if (!sport) throw new Error(`unknown sport "${config.sport}"`);
    log.info(`${sport.label}: ${config.show === "live" ? "live games" : "today's games"}`);
  },

  async render({ config, log }) {
    const sport = SPORTS[config.sport];
    const results = await Promise.allSettled(sport.leagues.map((l) => fetchScoreboard(l)));
    let games: Game[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") games.push(...r.value);
      else log.warn(`${sport.leagues[i].tag} failed:`, (r.reason as Error).message);
    });
    if (results.every((r) => r.status === "rejected")) throw new Error("all scoreboards failed");

    const teams = config.teams
      .split(/[,\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    if (teams.length) games = games.filter((g) => teams.includes(g.home.abbr) || teams.includes(g.away.abbr));
    if (config.show === "live") games = games.filter((g) => g.state === "in");
    if (!games.length) return null; // nothing to show: drop out of the rotation

    const order = { in: 0, pre: 1, post: 2 };
    games.sort((a, b) => order[a.state] - order[b.state] || a.start - b.start);
    games = games.slice(0, config.maxGames);

    const multiLeague = config.showLeague && sport.leagues.length > 1;
    // Soccer convention is home team first; US sports list away @ home.
    const homeFirst = sport.leagues[0].path.startsWith("soccer/");
    const text: TextFragment[] = [];
    games.forEach((g, i) => {
      if (i) text.push({ t: "  |  ", c: COLORS.sep });
      if (multiLeague) text.push({ t: `${g.league} `, c: COLORS.league });
      const [a, b] = homeFirst ? [g.home, g.away] : [g.away, g.home];
      if (g.state === "pre") {
        text.push({ t: `${a.abbr} ${homeFirst ? "v" : "@"} ${b.abbr} `, c: COLORS.pre });
      } else {
        const color = g.state === "in" ? COLORS.live : COLORS.final;
        text.push({ t: `${a.abbr} ${a.score}-${b.score} ${b.abbr} `, c: color });
      }
      text.push({ t: g.status, c: COLORS.status });
    });

    // Small-screen layout (used by the stock driver): one mini scoreboard per game.
    //   ARS 2      67'
    //   CHE 1      EPL
    const pages: Page[] = games.map((g) => {
      const [a, b] = homeFirst ? [g.home, g.away] : [g.away, g.home];
      const c = g.state === "in" ? COLORS.live : g.state === "post" ? COLORS.final : COLORS.pre;
      const line = (t: Game["home"]) => (g.state === "pre" ? t.abbr : `${t.abbr.padEnd(4)}${t.score}`);
      return {
        rows: [
          { left: { t: line(a), c }, right: { t: g.status, c: COLORS.status } },
          { left: { t: line(b), c }, right: multiLeague ? { t: g.league, c: COLORS.league } : undefined },
        ],
        seconds: 4,
      };
    });

    return { text, pages, icon: config.icon, repeat: 1 };
  },
});
