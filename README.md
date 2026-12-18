# pixbar-host

**TL;DR:** Runs your own apps on a Ulanzi TC002 pixel clock: Pip (a little forest spirit whose scene follows the weather and time of day), live sports scores and breaking-news alerts, with a browser control panel.

## Overview

The TC002 Pixbar Pixel Clock II has a 52×16 LED matrix and a small HTTP API, but no easy way to run your own apps on it. pixbar-host runs on a computer on the same network. It calls each app on a timer, draws what the app returns into a 52×16 image using hand-made pixel fonts, and sends that image to the clock. The host also decides what's on screen and for how long, so the clock only has to display pictures.

- **Apps that load themselves:** every folder in `src/apps/` is an app, and `npm run new-app` creates one for you
- **Drawn on the host:** with the stock driver, text, scoreboards and animations are drawn with custom 5px and 7px pixel fonts and sent as PNGs and animated GIFs, so text is measured to fit and never overlaps
- **Screen-time split:** give an app a percentage (say Pip 90%) and the others share what's left
- **Alerts:** an app can show an alert on top of whatever is on screen, then the rotation carries on
- **Control panel:** turn apps on and off, change their settings and screen time from a browser, with changes saved to your config file
- **Preview:** `npm run preview` draws what every app would show, as an LED-style PNG, without a clock
- **Drivers:** Ulanzi's stock firmware (recommended, and the only one that shows Pip and the scoreboards), AWTRIX firmware (plain text only), or a console dry run

## Screenshots

Pip's scenes change with the weather, the time of day and the calendar:

![Pip on a sunny day, in dawn rain, at dusk with fireflies, in snow at night with a holiday tree, and in fog](docs/screenshots/pip-scenes.gif)

A few screens as they appear on the clock: Pip with the time and temperature, two soccer scoreboards, and a news alert.

![Pip with the time, two soccer scoreboards and a breaking-news alert, drawn as LEDs](docs/screenshots/clock-screens.png)

The control panel at `http://localhost:3000`:

<img src="docs/screenshots/control-panel.png" alt="Control panel with on/off switches, screen-time percentages and settings for each app" width="480">

## Install

Requires Node.js 20 or newer and a TC002 on the same network as the computer running the host.

1. Clone and install:

   ```bash
   git clone https://github.com/hbubley/pixbar-host.git
   cd pixbar-host
   npm install
   ```

2. Create your config file (it's gitignored, so your settings stay local):

   ```bash
   cp pixbar.config.example.json pixbar.config.json
   ```

3. Open `pixbar.config.json` and set:
   - `"driver": "stock"`
   - `stock.baseUrl`: your clock's IP address, e.g. `"http://192.168.1.50"`. Your router's list of connected devices will show it.
   - `apps.pip.lat` / `apps.pip.lon`: your location, for the weather (2 decimal places is plenty)

## Usage

Start the host:

```bash
npm run dev
```

You'll see each app start in the terminal, and the clock switches to the first app with something to show:

```
[stock] connected to http://192.168.1.50 (app ..., mcu ...)
[host] found apps: breaking-news, countdown, hello-pixels, pip, sports-scores
[pip] scene: day / cloudy / Flying a kite + Twig wand / 78°F
[host] running 5/5 app(s) via "stock" driver
[ui] control panel at http://127.0.0.1:3000
```

Then open **http://localhost:3000** to turn apps on and off and change their settings.

To try it without a clock, leave `"driver": "console"` (the default). Each update is printed to the terminal instead. Or draw every app to an image (animated apps like Pip show their first frame):

```bash
npm run preview                 # writes preview.png
npm run preview -- out.png      # or a path of your choice
```

| Script | What it does |
|---|---|
| `npm run dev` | Runs the host and restarts it when you change a file |
| `npm run once` | Renders every app once, sends it to the clock and exits, leaving it on the clock |
| `npm run preview` | Draws every enabled app (and any alerts) to an LED-style PNG |
| `npm run new-app <id>` | Creates `src/apps/<id>/index.ts` from a template |
| `npm run check` | Type-checks without building |
| `npm run build` | Compiles to `dist/` |
| `npm start` | Runs the compiled build |

## Configuration

Everything lives in `pixbar.config.json`. See [`pixbar.config.example.json`](pixbar.config.example.json) for a full example. If the file is missing, the host uses the console driver and default settings.

| Key | Default | What it does |
|---|---|---|
| `driver` | `"console"` | `"stock"` for Ulanzi's own firmware, `"awtrix"` for AWTRIX firmware, `"console"` for a dry run |
| `stock.baseUrl` | `"http://192.168.1.50"` | The clock's address |
| `stock.appPrefix` | `"ph-"` | Added to app names on the clock, so they don't clash with built-in apps |
| `stock.timeoutMs` | `5000` | Request timeout |
| `awtrix.*` | | Same three settings, for the AWTRIX driver |
| `rotation.cycleSeconds` | `120` | Length of one full rotation. Screen-time percentages are shares of this |
| `ui.enabled` | `true` | Turns the control panel on or off |
| `ui.port` | `3000` | Control panel port |
| `ui.host` | `"127.0.0.1"` | Use `"0.0.0.0"` to open the panel from your phone (see [Control panel](#control-panel)) |
| `apps.<id>` | | Each app's settings, plus `enabled` and `share` |

Environment variables override the file:

| Variable | What it does |
|---|---|
| `PIXBAR_CONFIG` | Path to a different config file |
| `PIXBAR_DRIVER` | Overrides `driver`, e.g. `PIXBAR_DRIVER=console npm run dev` |
| `PIXBAR_UI_PORT` | Overrides `ui.port` |

### Screen time

Each app's `share` is the percentage of each rotation it stays on screen. Leave it out (or blank in the control panel) and the app splits what's left evenly with the other apps that have no share. For example, with Pip at `90`, sports and a countdown both set to auto, and a 120-second rotation:

- Pip gets 90%, about 108 seconds
- sports and the countdown get 5% each, about 6 seconds

Apps with nothing to show (no games on, or breaking news between alerts) give their time to the others. Apps with several pages, like sports, pick up where they left off on their next turn.

## Apps

### Pip (`src/apps/pip`)

A small forest spirit with a leaf sprout who wanders around the left of the screen, in a looping animated scene. What Pip is doing changes every 15 minutes, taking turns through five activities for each time of day:

| Time of day | Activities |
|---|---|
| Dawn | Wake-up stretch, watering the flowers, morning hops, birdsong (a bird lands on Pip's sprout), berry picking |
| Day | Chasing a butterfly, flying a kite, playing ball, blowing bubbles, tea time |
| Dusk | Lantern stroll, catching fireflies, campfire (toasting a marshmallow), watching the sunset, gone fishing |
| Night | Fast asleep, stargazing (with a shooting star), moonlight dance, sleepwalking, owl friend |

Every 5 minutes, Pip may also have a nature toy out, if one fits what he's doing. Toys he holds need his side free, toys on the ground need him to stay in one spot, and some depend on the weather or season:

| Kind | Toys |
|---|---|
| Play | Acorn yo-yo, pinecone toss, dandelion puff (dry weather), leaf boat (sails the puddle in the rain), seed-pod rattle, twig wand, maple spinner, snail race |
| Make and collect | Pebble stacking, flower crown, acorn-cap whistle, mushroom umbrella (in the rain), feather |
| Seasonal | Snowball (snow), autumn leaf pile (September to November), cherry-blossom petal (March to May) |

The scene around Pip follows:

- **Weather** (live from Open-Meteo, refreshed every 10 minutes):
  - clear: sun and flowers by day
  - cloudy
  - rain: a leaf umbrella and puddle. Outdoor-only activities (kite, bubbles, campfire and so on) are skipped
  - storm: lightning as well
  - snow: Pip looks up at the flakes
  - fog: glowing motes
- **Time of day**, worked out from your local sunrise and sunset:
  - dawn and dusk skies, with fireflies at dusk
  - a moon and stars at night
- **Calendar**:
  - a scarf when it's cold or in December
  - a pumpkin in late October and a tree in mid-December

Pip's card in the control panel shows a live preview of what's on the clock. Its settings:

| Section | Setting | Options |
|---|---|---|
| Look | Shape | Round, egg, chubby, square, cat ears or wispy |
| | On his head | Sprout, flower, big leaf, mushroom cap, glowing antenna or nothing |
| | Eyes | Big and shiny, little dots, tall ovals or sleepy |
| | Colours | Body, head, eyes and cheeks, each with a colour picker. Rosy cheeks can be turned off |
| Scenes | Scenes | Tick the activities you want, grouped by time of day. If every one for a time of day is off, Pip uses all of them |
| | New scene every | 5, 15 or 30 minutes, or every hour |
| Toys | Toys come out | Never, sometimes, often, or always (when one fits) |
| | Toys | Tick the toys you want |
| Weather and time | Weather | Live weather, or force clear / cloudy / rain / storm / snow / fog |
| | Time of day | Follow the sun, or force dawn / day / dusk / night |
| Widgets | Time, 24-hour clock, temperature, date | The date takes turns with the temperature when both are on |
| | Holiday decorations | The pumpkin and tree |

Also in `pixbar.config.json`: `lat`, `lon` and `unit` (`"F"` or `"C"`). Without `lat`/`lon`, Pip uses the computer's clock for day and night and shows clear weather. Only your coordinates, rounded to 2 decimal places, are sent to Open-Meteo.

### Sports scores (`src/apps/sports-scores`)

One scoreboard per game: team abbreviations and scores on two lines, with the game clock or kickoff time and the league on the right. Scores refresh every 30 seconds. Data comes from ESPN's public scoreboard endpoint, which is free and needs no key. It's unofficial and undocumented, so ESPN could change it.

The sports you can pick are:

- soccer, which combines the EPL, La Liga, Bundesliga, Serie A, Ligue 1, MLS, Liga MX, the Champions League and the Europa League
- NFL and college football
- NBA, WNBA and college basketball
- MLB
- NHL

Colours:

- Green: live game.
- Yellow: the clock or period (`67'`, `HT`, `Q3`), or the kickoff time (`2:45P` today, `SAT` later in the week).
- White: upcoming game.
- Grey: final.
- Blue: league tag.

Settings:

- **Show**: "Live games only" (default) or "Live + today's games". If nothing matches, the app drops out of the rotation until a game starts.
- **Only these teams**: a list of abbreviations, e.g. `ARS, LIV`. Leave it blank for all teams.
- **Show league tag**: shows the league on each scoreboard, for sports that cover several leagues (today that's soccer).

To add a sport or league, add it to `SPORTS` in `espn.ts`. ESPN uses paths like `soccer/eng.1` or `basketball/nba`.

### Breaking news (`src/apps/breaking-news`)

Checks RSS feeds from both sides of the spectrum every 2 minutes. These feeds are free, need no API key and arrive in real time.

| Right | Left |
|---|---|
| Fox News, Daily Wire, The Blaze | NY Times, Washington Post, NBC News, MS NOW, CNN* |

\*CNN's own RSS feeds stopped updating, so CNN comes through a Google News search limited to cnn.com.

When something big breaks, the headline shows as an alert (with a red bar down the left side), then the clock goes back to whatever it was showing.

A story counts as "big" when either:

1. **The headline is marked.** It contains a trigger such as "BREAKING", "JUST IN" or "DEVELOPING", or one of your own trigger words.
2. **Several outlets agree.** At least `minSources` (default 3) outlets run the same story within `windowMinutes`. With `requireBothSides: true` (the default), those outlets must include at least one left and one right source. A story both sides are covering is usually genuinely big. A story only one side cares about won't set it off.

How to choose sources:

- `"leans": ["right"]` or `["left"]` watches only one side. `requireBothSides` is ignored then.
- `"enabled": false` on a single feed turns off just that outlet.
- Add any outlet with `{ "name", "lean": "left|right|center", "url" }`.
- The alert shows the headline from whichever outlet is listed first in `feeds`. Reorder the list to choose whose wording you see.

Built-in safeguards:

- Headlines that already exist at startup are ignored.
- The same story is never alerted twice within 12 hours.
- There's a limit of `maxAlertsPerHour`.
- If one feed fails, the others keep working.

`alertOnStart: true` shows the newest headline once at startup, so you can test the setup. Turn it off once everything works. Publishers' RSS terms generally allow personal, non-commercial use only.

### Countdown and Hello pixels

- **Countdown** (`src/apps/countdown`): days until `target` (e.g. `"2026-12-25"`), with your `label`.
- **Hello pixels** (`src/apps/hello-pixels`): a small drawing example with a border, a bar and a moving dot. A good starting point for your own graphics.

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
    return { text: "Hello", color: "#1DB954", duration: 5 };
  },
});
```

What `render()` can return (see `AppContent` in `src/core/types.ts`):

- `text`: a string, or coloured fragments. With the stock driver, short text is drawn in the large font and longer text wraps onto pages in the small font. Every driver understands `text`.
- `draw: [...]`: pixel graphics (pixels, lines, rectangles, circles, text). Coordinates are physical pixels and `(51, 15)` is bottom-right.
- `progress`: a 0–100 bar along the bottom row.
- `pages` *(stock driver only)*: screens of up to two rows, each with left, centre and right parts in their own colours. Sports uses these for its scoreboards.
- `image` *(stock driver only)*: a PNG or animated GIF as a data URL. Pip draws its scenes on a `Canvas` and encodes them with `encodeCanvases()` from `src/core/gif.ts`.
- Return `null` to hide the app from the rotation.

The AWTRIX driver ignores `pages` and `image`, so if you use `pages`, fill in `text` as well. An app that returns only an image, like Pip, shows nothing on AWTRIX.

Call `notify(content)` to show an alert on top of the rotation.

App options go in `pixbar.config.json` under `apps["<id>"]`, or set `"enabled": false` to switch an app off. Folders starting with `_` are ignored, which is handy for drafts.

### App settings in the control panel

Any app can add dropdowns, checkboxes, text boxes, colour pickers or checklists to the control panel by declaring `settings`:

```ts
settings: [
  { key: "sport", label: "Sport", type: "select", options: [{ value: "nba", label: "NBA" }] },
  { key: "showLeague", label: "Show league tag", type: "boolean" },
  { key: "teams", label: "Only these teams", type: "text", placeholder: "ARS, LIV" },
  { key: "accent", label: "Accent colour", type: "color" }, // "#RRGGBB"
  {
    key: "leaguesOff", label: "Leagues", type: "checklist", invert: true,
    groups: [{ label: "Europe", options: [{ value: "epl", label: "EPL" }, { value: "laliga", label: "La Liga" }] }],
  },
],
```

A checklist saves a list of the ticked values; with `invert: true` it saves the unticked ones instead, so options added later start out ticked. Give fields a `section` to show them under a heading. Apps that draw an `image` also get a live preview on their card.

When you change a setting, the matching key in the app's config is updated and saved to `pixbar.config.json`, and the app restarts with the new value.

## Control panel

While the host is running, open **http://localhost:3000**. Every app in `src/apps/` shows up with an on/off switch, a screen-time box and its settings:

- Changes take effect immediately, with no restart. Turning an app off also removes it from the clock.
- Changes are saved to `pixbar.config.json`. Only the keys you changed are written, so the rest of your settings are kept.
- A green dot means the app is running. Render errors show in red.

To open it from your phone, set `"ui": { "host": "0.0.0.0" }` and visit `http://<host-computer-ip>:3000`. There's no login, so only do this on a network you trust. Set `"ui": { "enabled": false }` to turn the panel off.

There's a JSON API if you want to script it:

```bash
curl localhost:3000/api/apps
curl -X POST localhost:3000/api/apps/countdown -d '{"enabled":false}'
curl -X POST localhost:3000/api/apps/sports-scores/settings -d '{"sport":"nba"}'
curl -X POST localhost:3000/api/apps/pip/share -d '{"share":90}'     # null = auto
```

## Data flow

```mermaid
flowchart LR
  OM[Open-Meteo] -- weather, sunrise/sunset --> Pip[pip]
  ESPN[ESPN scoreboard] -- games & scores --> Sports[sports-scores]
  RSS[News RSS feeds] -- headlines --> News[breaking-news]
  Pip & Sports -- AppContent --> Sched[scheduler]
  News -- "notify()" --> Driver
  UI[control panel] -- on/off, settings, share --> Sched
  UI -- saves --> Cfg[(pixbar.config.json)]
  Sched -- content + screen-time shares --> Driver[stock driver]
  Driver -- renderContent: PNG / GIF --> Clock[TC002 clock]
```

The scheduler calls each app's `render()` on its interval and passes the result to the driver. Alerts from `notify()` go straight to the driver, which shows them on top of the rotation. The stock driver turns it into images (`src/core/render.ts`), posts them with `/api/custom`, and switches between apps with `/api/switchDiyApp` according to each app's screen time. It skips sending a screen that hasn't changed, so an animation isn't restarted every few seconds.

## Project structure

```
src/
  index.ts            entry: load config → find apps → start scheduler
  core/
    types.ts          PixbarApp, AppContent, Page, Driver, DISPLAY
    config.ts         reads and saves pixbar.config.json
    registry.ts       finds every folder in src/apps
    scheduler.ts      runs each app's render() and works out screen-time shares
    shares.ts         the screen-time split
    render.ts         AppContent → 52×16 screens (text, pages, alerts)
    font.ts           5px and 7px pixel fonts
    canvas.ts         pixel canvas and PNG encoder
    gif.ts            animated GIF encoder
  drivers/
    stock.ts          Ulanzi stock firmware: posts images, handles rotation and alerts
    awtrix.ts         AWTRIX-style firmware (/api/custom, /api/notify)
    console.ts        dry run: prints to the terminal
  ui/
    server.ts         control panel + JSON API (node:http)
    page.ts           the control panel page
  apps/
    pip/              forest spirit: activities, scenes, weather and sky
    sports-scores/    ESPN scoreboards
    breaking-news/    RSS feeds and big-story detection
    countdown/        days until a date
    hello-pixels/     drawing example
scripts/
  new-app.ts          app generator
  preview.ts          LED-style preview image
```

## Tech stack

- TypeScript on Node.js 20+, run with `tsx` in development
- No runtime dependencies: the control panel uses `node:http`, and PNG and GIF encoding are built in
- Ulanzi TC002 stock firmware HTTP API (`/api/custom`, `/api/switchDiyApp`)
- [Open-Meteo](https://open-meteo.com/) for weather, sunrise and sunset (free, no key)
- ESPN's public (unofficial) scoreboard API
- Publisher RSS feeds, plus a Google News search for CNN

## Known issues

- The stock firmware can't scroll text, rotate custom apps by itself or show anything beyond plain ASCII text. The host handles all of this itself: it splits long text into pages, switches between apps, and replaces accented and other special characters.
- The clock only shows what the host sends it, so if the computer running the host sleeps, the clock stays on the last screen (including a stale time). Run the host on something that's always on, or on a Mac keep it awake with `caffeinate -i npm run dev`.
- ESPN's scoreboard API is unofficial and could change without notice.
- The AWTRIX driver uses the upstream AWTRIX endpoints and only shows `text` and `draw` content, so Pip and the sports scoreboards don't appear on it. The TC002 port of AWTRIX is unofficial, so check its endpoints before relying on it.

## Production

```bash
npm run build && npm start
```

Run it on anything that's always on (a Raspberry Pi, NAS or home server) with pm2, systemd or Docker.
