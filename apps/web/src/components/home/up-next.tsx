import { Link } from "@tanstack/react-router";
import {
  differenceInCalendarDays,
  isBefore,
  isSameDay,
  startOfDay,
} from "date-fns";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AssignedTaskRow } from "@/components/my-work/assigned-task-row";
import { Skeleton } from "@/components/ui/skeleton";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { useLocalDay } from "@/hooks/use-local-day";
import { formatDate } from "@/lib/format";
import { SectionHeader } from "./section-header";

type UpNextProps = {
  tasks: AssignedTask[] | undefined;
  total: number;
  isLoading: boolean;
  isError: boolean;
  workspaceId: string;
  selectedDate?: Date;
  isTruncated?: boolean;
  onResetToToday?: () => void;
  onCompleteTask?: (task: AssignedTask) => void;
  completingTaskIds?: ReadonlySet<string>;
};

export function UpNext({
  tasks,
  total,
  isLoading,
  isError,
  workspaceId,
  selectedDate,
  isTruncated = false,
  onResetToToday,
  onCompleteTask,
  completingTaskIds,
}: UpNextProps) {
  const { t } = useTranslation();
  const day = useLocalDay();
  const today = useMemo(() => startOfDay(new Date(day)), [day]);
  const activeDate = useMemo(
    () => (selectedDate ? startOfDay(selectedDate) : today),
    [selectedDate, today],
  );
  const dayOffset = differenceInCalendarDays(activeDate, today);
  const isViewingToday = dayOffset === 0;

  const { dayTasks, overdueTasks } = useMemo(() => {
    const list = tasks ?? [];
    const matchingDay: AssignedTask[] = [];
    const overdue: AssignedTask[] = [];

    for (const task of list) {
      if (!task.dueDate) continue;
      const due = new Date(task.dueDate);
      if (isSameDay(due, activeDate)) {
        matchingDay.push(task);
      } else if (isViewingToday && isBefore(startOfDay(due), today)) {
        overdue.push(task);
      }
    }

    return { dayTasks: matchingDay, overdueTasks: overdue };
  }, [tasks, activeDate, isViewingToday, today]);

  const title = isViewingToday
    ? t("workspace:myWork.due.today")
    : dayOffset === 1
      ? t("workspace:myWork.due.tomorrow")
      : formatDate(activeDate, {
          month: "short",
          day: "numeric",
          weekday: "short",
        });

  const detail = useMemo(() => {
    if (isViewingToday) {
      if (overdueTasks.length > 0 && dayTasks.length > 0) {
        return t("workspace:home.upNext.todayWithOverdue", {
          count: dayTasks.length,
          overdue: overdueTasks.length,
          defaultValue: "{{count}} 个待办 · {{overdue}} 个已逾期",
        });
      }
      if (overdueTasks.length > 0) {
        return t("workspace:home.upNext.overdueOnly", {
          count: overdueTasks.length,
          defaultValue: "{{count}} 个已逾期",
        });
      }
      if (dayTasks.length > 0) {
        return t("workspace:home.upNext.dayCount", {
          count: dayTasks.length,
          defaultValue: "{{count}} 个待办",
        });
      }
      return undefined;
    }

    if (dayTasks.length > 0) {
      return t("workspace:home.upNext.dayCount", {
        count: dayTasks.length,
        defaultValue: "{{count}} 个待办",
      });
    }
    return undefined;
  }, [isViewingToday, dayTasks.length, overdueTasks.length, t]);

  const hasVisibleTasks = dayTasks.length > 0 || overdueTasks.length > 0;

  return (
    <section>
      <SectionHeader
        title={title}
        detail={detail}
        action={
          <div className="flex shrink-0 items-center gap-3">
            {!isViewingToday && onResetToToday && (
              <button
                type="button"
                onClick={onResetToToday}
                className="font-medium text-[13px] text-foreground/80 transition-colors hover:text-foreground"
              >
                {t("workspace:home.week.backToToday", {
                  defaultValue: "回到今天",
                })}
              </button>
            )}
            {total > 0 && (
              <Link
                to="/dashboard/workspace/$workspaceId/my-tasks"
                params={{ workspaceId }}
                className="shrink-0 font-medium text-[13px] text-muted-foreground hover:text-foreground"
              >
                {t("workspace:home.upNext.viewAll")}
              </Link>
            )}
          </div>
        }
      />

      {isLoading ? (
        <div className="delayed-reveal flex flex-col">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex h-11 items-center gap-3 border-border/50 border-b px-1"
            >
              <Skeleton className="size-4 rounded-full" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-3.5 flex-1" />
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      ) : isError && !tasks ? (
        <p role="alert" className="py-6 text-muted-foreground text-sm">
          {t("workspace:myWork.loadError")}
        </p>
      ) : !hasVisibleTasks ? (
        <p className="py-6 text-muted-foreground text-sm">
          {isTruncated
            ? t("workspace:home.upNext.emptyTruncated", {
                shown: tasks?.length ?? 0,
                defaultValue:
                  "已加载的前 {{shown}} 个任务中当天暂无安排，可点右上角「查看全部」浏览完整列表",
              })
            : isViewingToday
              ? t("workspace:home.upNext.emptyToday", {
                  defaultValue: "今天没有待办任务",
                })
              : t("workspace:home.upNext.emptyDay", {
                  defaultValue: "当天没有安排任务",
                })}
        </p>
      ) : (
        <div className="flex flex-col">
          {overdueTasks.length > 0 && (
            <div className="flex flex-col">
              <div className="flex items-center gap-2 border-border/50 border-b bg-destructive/6 px-2 py-1.5 text-xs">
                <span className="font-medium text-destructive-foreground">
                  {t("workspace:myWork.due.overdue")}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {overdueTasks.length}
                </span>
              </div>
              {overdueTasks.map((task) => (
                <AssignedTaskRow
                  key={task.id}
                  task={task}
                  workspaceId={workspaceId}
                  onComplete={onCompleteTask}
                  isCompleting={completingTaskIds?.has(task.id)}
                />
              ))}
            </div>
          )}

          {dayTasks.map((task) => (
            <AssignedTaskRow
              key={task.id}
              task={task}
              workspaceId={workspaceId}
              onComplete={onCompleteTask}
              isCompleting={completingTaskIds?.has(task.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
