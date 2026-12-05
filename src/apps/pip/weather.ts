/**
 * Current conditions from Open-Meteo (free, no API key):
 * https://open-meteo.com/en/docs
 */
export type Weather = "clear" | "cloudy" | "fog" | "rain" | "storm" | "snow";
export type Sky = "dawn" | "day" | "dusk" | "night";

export interface Conditions {
  weather: Weather;
  sky: Sky;
  temp: number;
}

/** WMO weather code -> the scene family we draw. */
export function weatherFromCode(code: number): Weather {
  if (code <= 1) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  if (code >= 51 && code <= 82) return "rain";
  return "cloudy";
}

/** Dawn = sunrise -30 min to +45 min; dusk = sunset -60 min to +20 min. */
export function skyAt(now: number, sunrise: number, sunset: number): Sky {
  const min = 60_000;
  if (now >= sunrise - 30 * min && now <= sunrise + 45 * min) return "dawn";
  if (now >= sunset - 60 * min && now <= sunset + 20 * min) return "dusk";
  return now > sunrise && now < sunset ? "day" : "night";
}

/** Fallback when there's no location or the API is down: guess from the clock. */
export function skyFromClock(d = new Date()): Sky {
  const h = d.getHours();
  if (h >= 6 && h < 7) return "dawn";
  if (h >= 18 && h < 19) return "dusk";
  return h >= 7 && h < 18 ? "day" : "night";
}

export async function fetchConditions(lat: number, lon: number, unit: "F" | "C"): Promise<Conditions> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    current: "temperature_2m,weather_code",
    daily: "sunrise,sunset",
    timezone: "auto",
    timeformat: "unixtime",
    forecast_days: "1",
    temperature_unit: unit === "F" ? "fahrenheit" : "celsius",
  }).toString();
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const data = (await res.json()) as {
    current: { temperature_2m: number; weather_code: number };
    daily: { sunrise: number[]; sunset: number[] };
  };
  return {
    weather: weatherFromCode(data.current.weather_code),
    sky: skyAt(Date.now(), data.daily.sunrise[0] * 1000, data.daily.sunset[0] * 1000),
    temp: Math.round(data.current.temperature_2m),
  };
}
