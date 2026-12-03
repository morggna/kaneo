import {
  addDays,
  addWeeks,
  type Day,
  format,
  isBefore,
  isSameDay,
  startOfDay,
  startOfWeek,
} from "date-fns";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";

export type WeekDay = {
  date: Date;
  dateKey: string;
  isToday: boolean;
  isPast: boolean;
  tasks: AssignedTask[];
};

export function toLocalDateKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

// Builds a 7-day calendar week anchored around `anchorDate` (defaulting to
// `now` shifted by `weekOffset`), while evaluating `isToday`/`isPast` against `now`.
export function buildWeek(
  tasks: AssignedTask[],
  now = new Date(),
  weekOffset = 0,
  weekStartsOn: Day = 1,
  anchorDate?: Date,
): WeekDay[] {
  const today = startOfDay(now);
  const referenceDay = startOfDay(anchorDate ?? now);
  const weekStart = startOfWeek(addWeeks(referenceDay, weekOffset), {
    weekStartsOn,
  });

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);

    return {
      date,
      dateKey: toLocalDateKey(date),
      isToday: isSameDay(date, today),
      isPast: isBefore(date, today),
      tasks: tasks.filter(
        (task) => task.dueDate && isSameDay(new Date(task.dueDate), date),
      ),
    };
  });
}
