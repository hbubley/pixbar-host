# pixbar-host

A small app host for the **Ulanzi TC002 Pixbar Pixel Clock II** (52×16 LEDs).
Your apps live in `src/apps/`. The host runs them on a timer and sends what they
return to the clock through a swappable **driver**.

```
src/
  index.ts            entry: load config → find apps → start scheduler
  core/
    types.ts          PixbarApp, AppContent, DrawCommand, Driver, DISPLAY
    config.ts         reads pixbar.config.json
    registry.ts       auto-discovers every folder in src/apps
    scheduler.ts      runs each app's render() on its interval
  ui/
    server.ts         control panel + JSON API (node:http, no deps)
    page.ts           the toggle page
  drivers/
    console.ts        dry run: prints JSON + ASCII preview of draw commands
    awtrix.ts         HTTP to AWTRIX-style firmware (/api/custom, /api/notify)
    stock.ts          stub for Ulanzi stock firmware (fill in when API is known)
  apps/
    hello-pixels/     drawing example
    countdown/        config-driven text example
    breaking-news/    RSS breaking-news alerts (index, rss parser, detector)
    sports-scores/    live scores from ESPN with a sport dropdown
scripts/new-app.ts    generator
```

## Setup

```bash
npm install
cp pixbar.config.example.json pixbar.config.json
npm run dev          # watch mode, console driver by default
npm run once         # render every app once and exit
```

## Make an app

```bash
npm run new-app spotify-now-playing
```

That creates `src/apps/spotify-now-playing/index.ts`:

```ts
export default defineApp({
  id: "spotify-now-playing",
  name: "Spotify Now Playing",
  intervalSeconds: 30,
  async render({ config, log, notify }) {
    return { text: "Hello", icon: "1234", color: "#1DB954", duration: 5 };
  },
});
```

- Return `null` from `render()` to hide the app from the rotation.
- Use `draw: [...]` for pixel graphics. Coordinates are physical pixels and
  `(51, 15)` is bottom-right.
- App options go in `pixbar.config.json` under `apps["<id>"]`, or set
  `"enabled": false` to switch an app off.
- Folders starting with `_` are ignored, which is handy for drafts.

## Breaking news ticker (`src/apps/breaking-news`)

Checks RSS feeds from both sides of the spectrum every 2 minutes. These feeds
are free, need no API key and arrive in real time.

| Right | Left |
|---|---|
| Fox News, Daily Wire, The Blaze | NY Times, Washington Post, NBC News, MS NOW, CNN* |

\*CNN's own RSS feeds stopped updating, so CNN comes through a Google News
search limited to cnn.com.

When something big breaks, the headline scrolls across the clock as a
notification, then the clock goes back to whatever it was showing.

A story counts as "big" when either:

1. **The headline is marked.** It contains a trigger such as "BREAKING", "JUST
   IN" or "DEVELOPING", or one of your own trigger words.
2. **Several outlets agree.** At least `minSources` (default 3) outlets run the
   same story within `windowMinutes`. With `requireBothSides: true` (default),
   those outlets must include at least one left and one right source. A story
   both sides are covering is usually genuinely big. A story only one side
   cares about won't set it off.

How to choose sources:

- `"leans": ["right"]` or `["left"]` watches only one side. `requireBothSides`
  is ignored then.
- `"enabled": false` on a single feed turns off just that outlet.
- Add any outlet with `{ "name", "lean": "left|right|center", "url" }`.
- The ticker shows the headline from whichever outlet is listed first in
  `feeds`. Reorder the list to choose whose wording you see.

Built-in safeguards:

- Headlines that already exist at startup are ignored.
- The same story is never alerted twice within 12 hours.
- There's a limit of `maxAlertsPerHour`.
- If one feed fails, the others keep working.

`alertOnStart: true` shows the newest headline once at startup, so you can
test the setup. Publishers' RSS terms generally allow personal, non-commercial
use only.

## Sports scores (`src/apps/sports-scores`)

Scrolls the current scores for one sport, refreshing every 30 seconds. Data
comes from ESPN's public scoreboard endpoint, which is free and needs no key.
It's unofficial and undocumented, so ESPN could change it.

Pick the sport in the control panel. You can choose soccer, NFL, college
football, NBA, WNBA, college basketball, MLB or NHL. Soccer combines the EPL,
La Liga, Bundesliga, Serie A, Ligue 1, MLS, Liga MX, the Champions League and
the Europa League.

The text is colour coded:

- Green: live score.
- Yellow: clock or period (`67'`, `HT`, `Q3`).
- White: upcoming game and its kickoff time.
- Grey: final score.
- Blue: league tag.

Soccer lists the home team first (`ARS 2-1 CHE`). US sports use away @ home.

Settings in the control panel:

- **Show**: "Live games only" (default) or "Live + today's games". If nothing
  matches, the app drops out of the rotation until a game starts.
- **Only these teams**: a list of abbreviations, e.g. `ARS, LIV`. Leave it
  blank for all teams.
- **Show league tag**: shows the league before each soccer match.

Add a sport or league in `SPORTS` in `espn.ts`. ESPN uses paths like
`soccer/eng.1` or `basketball/nba`.

## App settings in the control panel

Any app can add dropdowns, checkboxes or text boxes to the control panel by
declaring `settings`:

```ts
settings: [
  { key: "sport", label: "Sport", type: "select", options: [{ value: "nba", label: "NBA" }] },
  { key: "showLeague", label: "Show league tag", type: "boolean" },
  { key: "teams", label: "Only these teams", type: "text", placeholder: "ARS, LIV" },
],
```

When you change a setting, the matching key in the app's config is updated
and saved to `pixbar.config.json`, and the app restarts with the new value.

## Control panel

While the host is running, open **http://localhost:3000**. Every app in
`src/apps/` shows up with an on/off switch:

- Toggling takes effect immediately, with no restart. Turning an app off also removes it
  from the clock.
- Your choices are saved to `pixbar.config.json` (only the `enabled` flags
  are touched, so the rest of your settings are kept).
- A green dot means the app is running. Render errors show in red.

To open it from your phone, set `"ui": { "host": "0.0.0.0" }` and visit
`http://<host-computer-ip>:3000`. There's no login, so only do this on a
network you trust. Set `"ui": { "enabled": false }` to turn the panel off.

API, if you want to script it:

```bash
curl localhost:3000/api/apps
curl -X POST localhost:3000/api/apps/countdown -d '{"enabled":false}'
curl -X POST localhost:3000/api/apps/sports-scores/settings -d '{"sport":"nba"}'
```

## Point it at the clock

Set `"driver": "awtrix"` and `awtrix.baseUrl` to your clock's IP address
(add `:port` if it isn't 80), or run `PIXBAR_DRIVER=awtrix npm run dev`.

The AWTRIX driver uses the upstream AWTRIX HTTP endpoints. The TC002 port is
unofficial and experimental, so confirm the endpoints in its web UI before
relying on them. To use the stock firmware, implement the three methods in
`src/drivers/stock.ts`.

## Production

```bash
npm run build && npm start
```

Run it on anything that's always on (a Raspberry Pi, NAS or home server) with
pm2, systemd or Docker.
