import { rgb } from "../../core/canvas.js";
import { defineApp } from "../../core/types.js";
import { encodeCanvases } from "../../core/gif.js";
import { FRAME_MS, renderScene } from "./scenes.js";
import { ACTIVITIES, pickActivity } from "./activities.js";
import { TOYS, pickToy } from "./toys.js";
import { PIP_EYES, PIP_SHAPES, PIP_TOPS } from "./art.js";
import { fetchConditions, skyFromClock } from "./weather.js";
import type { Conditions, PipConfig, PipStyle, SceneSpec, Sky } from "./types.js";

const WEATHER_TTL = 10 * 60_000;
/** How long Pip keeps a toy out (or goes without one). */
const TOY_MINUTES = 5;
const TOY_CHANCE: Record<string, number> = { never: 0, sometimes: 0.35, often: 0.65, always: 1 };
const SKY_LABEL: Record<Sky, string> = { dawn: "Dawn", day: "Day", dusk: "Dusk", night: "Night" };

let conditions: Conditions | undefined;
let fetchedAt = 0;
let cachedKey = "";
let cachedGif = "";
let lastScene = "";

const options = (rec: Record<string, string | { label: string }>) =>
  Object.entries(rec).map(([value, v]) => ({ value, label: typeof v === "string" ? v : v.label }));
const colour = (hex: string | undefined, fallback: string) => rgb(/^#[0-9a-f]{6}$/i.test(hex ?? "") ? hex! : fallback);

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
    clock24: false,
    scenesOff: [],
    sceneMinutes: "15",
    toyChance: "sometimes",
    toysOff: [],
    shape: "round",
    top: "sprout",
    eyes: "big",
    bodyColor: "#C8BFB0",
    cheekColor: "#FF7A9A",
    topColor: "#6BE04A",
    eyeColor: "#1C0E06",
    cheeks: true,
  },

  settings: [
    { section: "Look", key: "shape", label: "Shape", type: "select", options: options(PIP_SHAPES) },
    { section: "Look", key: "top", label: "On his head", type: "select", options: options(PIP_TOPS) },
    { section: "Look", key: "eyes", label: "Eyes", type: "select", options: options(PIP_EYES) },
    { section: "Look", key: "bodyColor", label: "Body colour", type: "color" },
    { section: "Look", key: "topColor", label: "Head colour", type: "color" },
    { section: "Look", key: "eyeColor", label: "Eye colour", type: "color" },
    { section: "Look", key: "cheeks", label: "Rosy cheeks", type: "boolean" },
    { section: "Look", key: "cheekColor", label: "Cheek colour", type: "color" },

    {
      section: "Scenes",
      key: "scenesOff",
      label: "Scenes",
      type: "checklist",
      invert: true,
      groups: (Object.keys(SKY_LABEL) as Sky[]).map((sky) => ({
        label: SKY_LABEL[sky],
        options: ACTIVITIES.filter((a) => a.sky === sky).map((a) => ({ value: a.id, label: a.label })),
      })),
    },
    {
      section: "Scenes",
      key: "sceneMinutes",
      label: "New scene every",
      type: "select",
      options: [
        { value: "5", label: "5 minutes" },
        { value: "15", label: "15 minutes" },
        { value: "30", label: "30 minutes" },
        { value: "60", label: "Hour" },
      ],
    },

    {
      section: "Toys",
      key: "toyChance",
      label: "Toys come out",
      type: "select",
      options: [
        { value: "never", label: "Never" },
        { value: "sometimes", label: "Sometimes" },
        { value: "often", label: "Often" },
        { value: "always", label: "Always (when one fits)" },
      ],
    },
    {
      section: "Toys",
      key: "toysOff",
      label: "Toys",
      type: "checklist",
      invert: true,
      groups: (["Play", "Make and collect", "Seasonal"] as const).map((group) => ({
        label: group,
        options: TOYS.filter((t) => t.group === group).map((t) => ({ value: t.id, label: t.label })),
      })),
    },

    {
      section: "Weather and time",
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
      section: "Weather and time",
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

    { section: "Widgets", key: "showTime", label: "Time", type: "boolean" },
    { section: "Widgets", key: "clock24", label: "24-hour clock", type: "boolean" },
    { section: "Widgets", key: "showTemp", label: "Temperature", type: "boolean" },
    { section: "Widgets", key: "showDate", label: "Date", type: "boolean" },
    { section: "Widgets", key: "decorations", label: "Holiday decorations", type: "boolean" },
  ],

  setup({ config, log }) {
    fetchedAt = 0; // settings may have changed: refetch
    cachedKey = ""; // and redraw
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
    const weather = config.weather !== "auto" ? config.weather : (conditions?.weather ?? "clear");
    const sky = config.time !== "auto" ? config.time : (conditions?.sky ?? skyFromClock());
    const wet = weather === "rain" || weather === "storm";

    const minute = Math.floor(Date.now() / 60_000);
    const every = Math.max(1, Number(config.sceneMinutes) || 15);
    const activity = pickActivity(sky, wet, Math.floor(minute / every), config.scenesOff ?? []);
    const toy = pickToy(
      activity,
      { sky, wet, snowy: weather === "snow", month: now.getMonth() + 1 },
      Math.floor(minute / TOY_MINUTES),
      TOY_CHANCE[config.toyChance] ?? TOY_CHANCE.sometimes,
      config.toysOff ?? [],
    );
    const style: PipStyle = {
      shape: config.shape in PIP_SHAPES ? config.shape : "round",
      top: config.top in PIP_TOPS ? config.top : "sprout",
      eyes: config.eyes in PIP_EYES ? config.eyes : "big",
      body: colour(config.bodyColor, "#C8BFB0"),
      cheek: colour(config.cheekColor, "#FF7A9A"),
      topColor: colour(config.topColor, "#6BE04A"),
      eye: colour(config.eyeColor, "#1C0E06"),
      cheeks: config.cheeks !== false,
    };

    const spec: SceneSpec = {
      time: config.showTime ? time : undefined,
      dateLabel: config.showDate
        ? `${now.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()} ${now.getDate()}`
        : undefined,
      decorations: config.decorations,
      activity: activity.id,
      toy: toy?.id,
      style,
      weather,
      sky,
      temp: config.showTemp ? temp : undefined,
      cold: temp !== undefined && temp <= (config.unit === "F" ? 45 : 7),
      date: now,
    };

    const key = JSON.stringify({ ...spec, date: spec.date.toDateString() });
    if (key !== cachedKey) {
      cachedGif = "data:image/gif;base64," + encodeCanvases(renderScene(spec), FRAME_MS).toString("base64");
      cachedKey = key;
      const scene = `${spec.sky} / ${spec.weather} / ${activity.label}${toy ? ` + ${toy.label}` : ""}`;
      if (scene !== lastScene) log.info(`scene: ${scene}${temp !== undefined ? ` / ${temp}°${config.unit}` : ""}`);
      lastScene = scene;
    }
    return { image: { data: cachedGif }, duration: 12 };
  },
});
