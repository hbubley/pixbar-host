export type Weather = "clear" | "cloudy" | "fog" | "rain" | "storm" | "snow";
export type Sky = "dawn" | "day" | "dusk" | "night";

export interface Conditions {
  weather: Weather;
  sky: Sky;
  temp: number;
}

export interface SceneSpec {
  sky: Sky;
  weather: Weather;
  /** Clock text, e.g. "2:45", shown big in the top-right. */
  time?: string;
  /** Shown under the time when set. */
  temp?: number;
  /** e.g. "SAT 5"; takes turns with the temperature under the time. */
  dateLabel?: string;
  /** Holiday props (tree, pumpkin). */
  decorations?: boolean;
  /** Id of what Pip is doing (see activities.ts). */
  activity: string;
  /** Id of the toy he has out, if any (see toys.ts). */
  toy?: string;
  style?: PipStyle;
  /** Cold enough for a scarf. */
  cold?: boolean;
  date: Date;
}

export const PipEyes = {
  OPEN: "open",
  BLINK: "blink",
  CLOSED: "closed",
} as const;

export type PipEyes = (typeof PipEyes)[keyof typeof PipEyes];

export type PipShape = "round" | "egg" | "chubby" | "square" | "cat" | "ghost";
export type PipTop = "sprout" | "flower" | "leaf" | "mushroom" | "antenna" | "none";
export type PipEyeStyle = "big" | "dots" | "tall" | "sleepy";

/** How Pip looks: picked in the control panel. Colours are 0xRRGGBB. */
export interface PipStyle {
  shape: PipShape;
  top: PipTop;
  eyes: PipEyeStyle;
  body: number;
  cheek: number;
  topColor: number;
  eye: number;
  cheeks: boolean;
}

export interface PipLook {
  eyes: PipEyes;
  lookX: number;
  lookUp: boolean;
  sproutSway: number;
  scarf: boolean;
  /** Mid-step: feet drawn closer together. */
  step?: boolean;
  /** Off the ground: feet tucked away. */
  airborne?: boolean;
  /** Stretching or breathing in: a row taller. */
  stretch?: boolean;
  mouth?: "o" | "yawn";
}

export const TempUnit = {
  F: "F",
  C: "C",
} as const;

export type TempUnit = (typeof TempUnit)[keyof typeof TempUnit]

export interface PipConfig {
  /** Location for the weather (2 decimals is plenty). */
  lat?: number;
  lon?: number;
  unit: TempUnit;
  /** "auto" follows the real weather; anything else forces that scene. */
  weather: "auto" | Weather;
  /** "auto" follows sunrise/sunset; anything else forces it. */
  time: "auto" | Sky;
  /** Widgets on Pip's screen. */
  showTime: boolean;
  showTemp: boolean;
  showDate: boolean;
  decorations: boolean;
  /** Activity ids switched off in the control panel. */
  scenesOff: string[];
  /** Minutes between activity changes. */
  sceneMinutes: string;
  /** How often Pip has a toy out: "never" | "sometimes" | "often" | "always". */
  toyChance: string;
  /** Toy ids switched off in the control panel. */
  toysOff: string[];
  shape: PipShape;
  top: PipTop;
  eyes: PipEyeStyle;
  /** "#RRGGBB" colours. */
  bodyColor: string;
  cheekColor: string;
  topColor: string;
  eyeColor: string;
  cheeks: boolean;
  /** 24-hour clock instead of 12-hour. */
  clock24: boolean;
}
