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
export const field =
  "min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm";
export const action =
  "rounded-lg bg-muted px-2.5 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50";
export const primary =
  "rounded-lg bg-primary text-primary-foreground px-3 py-2 text-sm disabled:opacity-50";
