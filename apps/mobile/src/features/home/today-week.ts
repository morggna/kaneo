import type { AssignedTask, Project } from "@/lib/api/types";
import {
  addDays,
  compareDays,
  dayToDate,
  parseDay,
  sameDay,
  toIsoDay,
  type Day,
} from "@/lib/format";

export type WeekSlot = {
  day: Day;
  key: string;
  isToday: boolean;
  isPast: boolean;
  tasks: AssignedTask[];
  hasOverdue: boolean;
};

export type DayTaskGroups = {
  overdue: AssignedTask[];
  dayTasks: AssignedTask[];
};

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  "no-priority": 4,
};

function priorityRank(priority?: string | null): number {
  if (!priority) return 4;
  return PRIORITY_RANK[priority] ?? 4;
}

function sortTasks(tasks: AssignedTask[]): AssignedTask[] {
  return [...tasks].sort((a, b) => {
    const da = parseDay(a.dueDate);
    const db = parseDay(b.dueDate);
    if (da && db) {
      const cmp = compareDays(da, db);
      if (cmp !== 0) return cmp;
    } else if (da && !db) {
      return -1;
    } else if (!da && db) {
      return 1;
    }
    const pr = priorityRank(a.priority) - priorityRank(b.priority);
    if (pr !== 0) return pr;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Returns the start day of the calendar week containing `anchor`,
 * with `weekStartsOn = 1` (Monday) or `0` (Sunday).
 */
export function startOfCalendarWeek(anchor: Day, weekStartsOn: 0 | 1 = 1): Day {
  const weekday = dayToDate(anchor).getDay(); // 0=Sun..6=Sat
  const diff = (weekday - weekStartsOn + 7) % 7;
  return addDays(anchor, -diff);
}

/**
 * Builds the 7-day calendar strip anchored on `anchorDay` while evaluating
 * `isToday`/`isPast`/`hasOverdue` against `now`.
 */
export function buildMobileWeek(
  tasks: AssignedTask[],
  anchorDay: Day,
  now: Day,
  weekStartsOn: 0 | 1 = 1,
): WeekSlot[] {
  const start = startOfCalendarWeek(anchorDay, weekStartsOn);
  const byKey = new Map<string, AssignedTask[]>();
  for (const task of tasks) {
    const due = parseDay(task.dueDate);
    if (!due) continue;
    const key = toIsoDay(due);
    const list = byKey.get(key);
    if (list) list.push(task);
    else byKey.set(key, [task]);
  }

  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const key = toIsoDay(day);
    const isPast = compareDays(day, now) < 0;
    const dayTasks = sortTasks(byKey.get(key) ?? []);
    return {
      day,
      key,
      isToday: sameDay(day, now),
      isPast,
      tasks: dayTasks,
      hasOverdue: isPast && dayTasks.length > 0,
    };
  });
}

/**
 * Mirrors the customized web Home Today view:
 * - On Today: separates overdue tasks (strictly before `now`) + today's tasks.
 * - On any other selected day: shows only tasks due on `selectedDay`.
 */
export function filterTasksForDay(
  tasks: AssignedTask[],
  selectedDay: Day,
  now: Day,
): DayTaskGroups {
  const viewingToday = sameDay(selectedDay, now);
  const overdue: AssignedTask[] = [];
  const dayTasks: AssignedTask[] = [];

  for (const task of tasks) {
    const due = parseDay(task.dueDate);
    if (!due) continue;
    if (viewingToday && compareDays(due, now) < 0) {
      overdue.push(task);
    } else if (sameDay(due, selectedDay)) {
      dayTasks.push(task);
    }
  }

  return {
    overdue: sortTasks(overdue),
    dayTasks: sortTasks(dayTasks),
  };
}

/**
 * Picks the default project for quick task creation from Home:
 * prefers active "Inbox" (by slug or name), falling back to the first active project by position.
 */
export function pickDefaultInboxProject(projects: Project[]): Project | null {
  const active = projects
    .filter((p) => !p.archivedAt)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  if (active.length === 0) return null;
  const inbox = active.find(
    (p) =>
      p.slug.trim().toLowerCase() === "inbox" ||
      p.name.trim().toLowerCase() === "inbox",
  );
  return inbox ?? active[0] ?? null;
}

/** Formats a compact week span label like "Dec 1 – Dec 7" or "12月1日 – 12月7日". */
export function formatWeekRange(week: WeekSlot[], locale: string): string {
  if (week.length === 0) return "";
  const first = dayToDate(week[0]!.day);
  const last = dayToDate(week[week.length - 1]!.day);
  const sameYear = first.getFullYear() === last.getFullYear();
  const currentYear = new Date().getFullYear();
  const fmtFirst = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(sameYear && first.getFullYear() === currentYear
      ? {}
      : { year: "numeric" as const }),
  }).format(first);
  const fmtLast = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(last.getFullYear() === currentYear ? {} : { year: "numeric" as const }),
  }).format(last);
  return `${fmtFirst} – ${fmtLast}`;
}
