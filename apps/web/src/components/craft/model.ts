import type { Craft, Item, Overview } from "@/fetchers/craft";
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

export const inboxOf = (data: Overview) =>
  data.projects.find(
    (p) => p.name.toLowerCase() === "inbox" || p.slug.toLowerCase() === "inb",
  );
export function openIdeas(data: Overview) {
  const inbox = inboxOf(data);
  return data.items.filter(
    (i) =>
      !i.isCompleted &&
      i.status !== "archived" &&
      (i.craft?.kind === "idea" ||
        (!i.craft && i.status === "planned" && i.projectId === inbox?.id)),
  );
}
