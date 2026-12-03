import { Link } from "@tanstack/react-router";
import { addDays, isSameDay, isSameWeek } from "date-fns";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { useLocalDay } from "@/hooks/use-local-day";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { useUserPreferencesStore } from "@/store/user-preferences";
import { buildWeek, toLocalDateKey } from "./build-week";

type WeekStripProps = {
  tasks: AssignedTask[];
  workspaceId: string;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onResetToToday: () => void;
};

const VISIBLE_TASKS_PER_DAY = 2;

export function WeekStrip({
  tasks,
  workspaceId,
  selectedDate,
  onSelectDate,
  onResetToToday,
}: WeekStripProps) {
  const { t } = useTranslation();
  const day = useLocalDay();
  const weekStartsOn = useUserPreferencesStore((state) => state.weekStartsOn);
  const todayDate = useMemo(() => new Date(day), [day]);
  const week = useMemo(
    () => buildWeek(tasks, todayDate, 0, weekStartsOn, selectedDate),
    [tasks, todayDate, weekStartsOn, selectedDate],
  );
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);

  const selectedKey = toLocalDateKey(selectedDate);
  const isViewingToday = isSameDay(selectedDate, todayDate);
  const isCurrentWeek = isSameWeek(selectedDate, todayDate, { weekStartsOn });

  const rangeLabel = useMemo(() => {
    const first = week[0]?.date;
    const last = week[week.length - 1]?.date;
    if (!first || !last) return "";
    const startText = formatDate(first, { month: "short", day: "numeric" });
    const endText = formatDate(last, { month: "short", day: "numeric" });
    return `${startText} – ${endText}`;
  }, [week]);

  // On narrow screens the strip scrolls; keep the selected day centred.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const target = activeRef.current;
    if (!scroller || !target) return;
    scroller.scrollLeft =
      target.offsetLeft - (scroller.clientWidth - target.offsetWidth) / 2;
  }, [day, selectedKey, weekStartsOn]);

  const toggleExpanded = (dateKey: string) => {
    setExpandedDays((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-border/70 border-b px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-foreground tabular-nums">
            {rangeLabel}
          </span>
          {isCurrentWeek && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-[11px] text-muted-foreground">
              {t("workspace:myWork.due.thisWeek")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!isViewingToday && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onResetToToday}
              className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {t("workspace:home.week.backToToday", {
                defaultValue: "回到今天",
              })}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onSelectDate(addDays(selectedDate, -7))}
            aria-label={t("workspace:home.week.previousWeek", {
              defaultValue: "上一周",
            })}
            title={t("workspace:home.week.previousWeek", {
              defaultValue: "上一周",
            })}
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onSelectDate(addDays(selectedDate, 7))}
            aria-label={t("workspace:home.week.nextWeek", {
              defaultValue: "下一周",
            })}
            title={t("workspace:home.week.nextWeek", {
              defaultValue: "下一周",
            })}
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>

      <div ref={scrollerRef} className="relative overflow-x-auto">
        <ol className="flex min-w-[46rem] divide-x divide-border/70">
          {week.map((weekDay) => {
            const isSelected = weekDay.dateKey === selectedKey;
            const isExpanded = Boolean(expandedDays[weekDay.dateKey]);
            const visibleTasks = isExpanded
              ? weekDay.tasks
              : weekDay.tasks.slice(0, VISIBLE_TASKS_PER_DAY);
            const hiddenCount = weekDay.tasks.length - VISIBLE_TASKS_PER_DAY;

            return (
              <li
                key={weekDay.dateKey}
                ref={isSelected ? activeRef : undefined}
                className={cn(
                  "relative flex min-h-28 min-w-0 flex-1 flex-col gap-2.5 px-3 py-3 transition-colors",
                  isSelected
                    ? "bg-muted/70"
                    : weekDay.isToday
                      ? "bg-muted/35 hover:bg-muted/55"
                      : "hover:bg-accent/30",
                )}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-foreground"
                  />
                )}

                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectDate(weekDay.date)}
                  className="flex w-full cursor-pointer items-center gap-1.5 rounded-sm text-left text-xs outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {weekDay.isToday ? (
                    <span className="font-semibold text-foreground">
                      {t("workspace:myWork.due.today")}
                    </span>
                  ) : (
                    <>
                      <span
                        className={cn(
                          "font-medium",
                          isSelected
                            ? "text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {formatDate(weekDay.date, { weekday: "short" })}
                      </span>
                      <span
                        className={cn(
                          "tabular-nums",
                          isSelected
                            ? "font-medium text-foreground/90"
                            : "text-muted-foreground/80",
                        )}
                      >
                        {formatDate(weekDay.date, { day: "numeric" })}
                      </span>
                    </>
                  )}

                  {weekDay.tasks.length > 0 && (
                    <span
                      className={cn(
                        "ml-auto flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-semibold text-[11px] tabular-nums",
                        isSelected || weekDay.isToday
                          ? "bg-foreground text-background"
                          : weekDay.isPast
                            ? "bg-destructive/15 text-destructive-foreground"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {weekDay.tasks.length}
                    </span>
                  )}
                </button>

                <div className="flex flex-col gap-1">
                  {visibleTasks.map((task) => (
                    <Link
                      key={task.id}
                      to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
                      params={{
                        workspaceId,
                        projectId: task.projectId,
                        taskId: task.id,
                      }}
                      className={cn(
                        "relative z-10 flex flex-col gap-0.5 rounded-md px-2 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        weekDay.isPast
                          ? "bg-destructive/8 hover:bg-destructive/12"
                          : isSelected || weekDay.isToday
                            ? "border border-border bg-background hover:bg-accent/50"
                            : "bg-muted/70 hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "font-medium text-[11px]",
                          weekDay.isPast
                            ? "text-destructive-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {weekDay.isPast
                          ? t("workspace:myWork.due.overdue")
                          : task.number == null
                            ? task.projectSlug
                            : `${task.projectSlug}-${task.number}`}
                      </span>
                      <span className="truncate text-foreground text-xs">
                        {task.title}
                      </span>
                    </Link>
                  ))}

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpanded(weekDay.dateKey)}
                      className="relative z-10 flex items-center justify-between gap-1 rounded-md px-2 py-1 text-left font-medium text-[11px] text-muted-foreground outline-none transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>
                        {isExpanded
                          ? t("workspace:home.week.collapse", {
                              defaultValue: "收起",
                            })
                          : t("workspace:home.week.more", {
                              count: hiddenCount,
                            })}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="size-3 shrink-0" />
                      ) : (
                        <ChevronDown className="size-3 shrink-0" />
                      )}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
