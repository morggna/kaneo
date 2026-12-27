import type { Craft, Item } from "@/fetchers/craft";
export const stages = [
  "principle",
  "materials",
  "route",
  "iterate",
  "verify",
  "precipitate",
] as const;
export function met(m: Craft["quantMetrics"][number]) {
  return m.direction === "at_least"
    ? m.current >= m.target
    : m.current <= m.target;
}
export function ratio(m: Craft["quantMetrics"][number]) {
  return met(m)
    ? 100
    : Math.max(
        0,
        Math.min(
          100,
          100 *
            (m.direction === "at_least"
              ? m.current / m.target
              : m.target / m.current),
        ),
      );
}
export const active = (i: Item) =>
  i.craft?.kind === "matter" &&
  !i.craft.dormant &&
  !i.isCompleted &&
  i.status !== "archived";
