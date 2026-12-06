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
  /** Tea on weekend afternoons. */
  weekendTea?: boolean;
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

export interface PipLook {
  eyes: PipEyes;
  lookX: number;
  lookUp: boolean;
  sproutSway: number;
  scarf: boolean;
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
  weekendTea: boolean;
  /** 24-hour clock instead of 12-hour. */
  clock24: boolean;
}
