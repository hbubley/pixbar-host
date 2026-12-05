/**
 * Screen-time split. Apps with an explicit percentage get it; the remainder is
 * divided evenly between the rest. Results always add up to 100 (unless empty).
 *
 *   resolveShares(["pip","sports","countdown"], { pip: 90 })
 *     -> { pip: 90, sports: 5, countdown: 5 }
 */
export function resolveShares(
  ids: string[],
  explicit: Record<string, number | undefined>,
): Record<string, number> {
  if (!ids.length) return {};
  const fixed = ids.filter((id) => typeof explicit[id] === "number");
  const auto = ids.filter((id) => typeof explicit[id] !== "number");
  const raw: Record<string, number> = {};
  let used = 0;
  for (const id of fixed) {
    raw[id] = Math.max(0, Math.min(100, explicit[id]!));
    used += raw[id];
  }
  const rest = Math.max(0, 100 - used);
  for (const id of auto) raw[id] = rest / auto.length;

  // Normalise so the split always fills the cycle (e.g. explicit 50 + 20 with no auto apps).
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  for (const id of ids) out[id] = total > 0 ? (raw[id] * 100) / total : 100 / ids.length;
  return out;
}
