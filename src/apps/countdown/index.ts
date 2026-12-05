import { defineApp } from "../../core/types.js";

interface CountdownConfig {
  label: string;
  /** ISO date, e.g. "2026-12-25" */
  target: string;
  icon?: string;
}

/** Example: config-driven text app with a progress bar. */
export default defineApp<CountdownConfig>({
  id: "countdown",
  name: "Countdown",
  description: "Days until a date from config.",
  intervalSeconds: 60,
  defaultConfig: { label: "New Year", target: "2027-01-01" },

  setup({ config, log }) {
    if (Number.isNaN(Date.parse(config.target))) throw new Error(`bad target date "${config.target}"`);
    log.info(`counting down to ${config.label} (${config.target})`);
  },

  render({ config }) {
    const msLeft = Date.parse(config.target) - Date.now();
    if (msLeft <= 0) return { text: `${config.label}!`, color: "#FFD700", icon: config.icon };

    const days = Math.ceil(msLeft / 86_400_000);
    return {
      text: `${days}d ${config.label}`,
      color: days <= 7 ? "#FF5555" : "#FFFFFF",
      icon: config.icon,
      progress: Math.max(0, 100 - Math.min(days, 100)),
      duration: 6,
    };
  },
});
