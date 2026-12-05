import { defineApp } from "../../core/types.js";
import { encodeCanvases } from "../../core/gif.js";
import { FRAME_MS, renderScene, type SceneSpec } from "./scenes.js";
import { fetchConditions, skyFromClock, type Conditions, type Sky, type Weather } from "./weather.js";

interface PipConfig {
  /** Location for the weather (2 decimals is plenty). */
  lat?: number;
  lon?: number;
  unit: "F" | "C";
  /** "auto" follows the real weather; anything else forces that scene. */
  weather: "auto" | Weather;
  /** "auto" follows sunrise/sunset; anything else forces it. */
  time: "auto" | Sky;
  /** Widgets on Pip's screen. */
  showTime: boolean;
  showTemp: boolean;
  showDate: boolean;
  decorations: boolean;
  weekendTea: boolean;
  /** 24-hour clock instead of 12-hour. */
  clock24: boolean;
}

const WEATHER_TTL = 10 * 60_000;

let conditions: Conditions | undefined;
let fetchedAt = 0;
let cachedKey = "";
let cachedGif = "";
let lastScene = "";

export default defineApp<PipConfig>({
  id: "pip",
  name: "Pip",
  description: "A little forest spirit whose scene follows the weather, time of day and calendar.",
  // Re-render often so the clock flips within a few seconds of the minute;
  // the GIF is only rebuilt (and re-sent) when something on screen changes.
  intervalSeconds: 5,
  defaultConfig: {
    unit: "F",
    weather: "auto",
    time: "auto",
    showTime: true,
    showTemp: true,
    showDate: false,
    decorations: true,
    weekendTea: true,
    clock24: false,
  },

  settings: [
    {
      key: "weather",
      label: "Weather",
      type: "select",
      options: [
        { value: "auto", label: "Live weather" },
        { value: "clear", label: "Clear" },
        { value: "cloudy", label: "Cloudy" },
        { value: "rain", label: "Rain" },
        { value: "storm", label: "Storm" },
        { value: "snow", label: "Snow" },
        { value: "fog", label: "Fog" },
      ],
    },
    {
      key: "time",
      label: "Time of day",
      type: "select",
      options: [
        { value: "auto", label: "Follow the sun" },
        { value: "dawn", label: "Dawn" },
        { value: "day", label: "Day" },
        { value: "dusk", label: "Dusk" },
        { value: "night", label: "Night" },
      ],
    },
    { key: "showTime", label: "Widget: time", type: "boolean" },
    { key: "clock24", label: "24-hour clock", type: "boolean" },
    { key: "showTemp", label: "Widget: temperature", type: "boolean" },
    { key: "showDate", label: "Widget: date", type: "boolean" },
    { key: "decorations", label: "Holiday decorations", type: "boolean" },
    { key: "weekendTea", label: "Weekend tea", type: "boolean" },
  ],

  setup({ config, log }) {
    fetchedAt = 0; // settings may have changed: refetch
    if (config.lat === undefined || config.lon === undefined) {
      log.warn('no "lat"/"lon" in config: using the clock for day/night and clear weather');
    }
  },

  async render({ config, log }) {
    if (config.lat !== undefined && config.lon !== undefined && Date.now() - fetchedAt > WEATHER_TTL) {
      try {
        conditions = await fetchConditions(config.lat, config.lon, config.unit);
        fetchedAt = Date.now();
      } catch (err) {
        log.warn("weather unavailable:", (err as Error).message);
        fetchedAt = Date.now() - WEATHER_TTL + 60_000; // retry in a minute
      }
    }

    const temp = conditions?.temp;
    const now = new Date();
    const time = config.clock24
      ? `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`
      : `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`;
    const spec: SceneSpec = {
      time: config.showTime ? time : undefined,
      dateLabel: config.showDate
        ? `${now.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()} ${now.getDate()}`
        : undefined,
      decorations: config.decorations,
      weekendTea: config.weekendTea,
      weather: config.weather !== "auto" ? config.weather : (conditions?.weather ?? "clear"),
      sky: config.time !== "auto" ? config.time : (conditions?.sky ?? skyFromClock()),
      temp: config.showTemp ? temp : undefined,
      cold: temp !== undefined && temp <= (config.unit === "F" ? 45 : 7),
      date: now,
    };

    const key = JSON.stringify({ ...spec, date: spec.date.toDateString() });
    if (key !== cachedKey) {
      cachedGif = "data:image/gif;base64," + encodeCanvases(renderScene(spec), FRAME_MS).toString("base64");
      cachedKey = key;
      const scene = `${spec.sky} / ${spec.weather}`;
      if (scene !== lastScene) log.info(`scene: ${scene}${temp !== undefined ? ` / ${temp}°${config.unit}` : ""}`);
      lastScene = scene;
    }
    return { image: { data: cachedGif }, duration: 12 };
  },
});
