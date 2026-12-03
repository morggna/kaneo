import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import { resolveLabelColor } from "@/lib/label-color";
import { getPriorityIcon } from "@/lib/priority";
import { DueDateText } from "./due-date-text";

type AssignedTaskRowProps = {
  task: AssignedTask;
  workspaceId: string;
  showLabels?: boolean;
  onComplete?: (task: AssignedTask) => void;
  isCompleting?: boolean;
};

export function AssignedTaskRow({
  task,
  workspaceId,
  showLabels = false,
  onComplete,
  isCompleting = false,
}: AssignedTaskRowProps) {
  const { t } = useTranslation();
  const ticketId =
    task.number == null
      ? task.projectSlug
      : `${task.projectSlug}-${task.number}`;

  const rowContent = (
    <>
      <span className="hidden w-16 shrink-0 truncate font-medium text-muted-foreground text-xs sm:block">
        {ticketId}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-foreground text-sm",
          isCompleting && "line-through opacity-50",
        )}
      >
        {task.title}
      </span>
      {showLabels && task.labels.length > 0 && (
        <span className="hidden w-44 shrink-0 items-center gap-2.5 overflow-hidden lg:flex">
          {task.labels.slice(0, 2).map((label) => (
            <span
              key={label.id}
              className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs"
            >
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: resolveLabelColor(label.color) }}
              />
              <span className="truncate">{label.name}</span>
            </span>
          ))}
        </span>
      )}
      <span className="hidden w-28 shrink-0 truncate text-muted-foreground text-xs sm:block">
        {task.projectName}
      </span>
      <DueDateText
        dueDate={task.dueDate}
        className="shrink-0 text-right sm:w-20"
      />
    </>
  );

  if (onComplete && task.doneStatus) {
    const completeLabel = t("workspace:home.upNext.markDone", {
      title: task.title,
      defaultValue: "标记为已完成",
    });

    return (
      <div className="flex h-11 items-center gap-2.5 border-border/50 border-b px-1 transition-colors hover:bg-accent/50">
        <span className="flex w-4 shrink-0 justify-center [&_svg]:size-3.5">
          {getPriorityIcon(task.priority)}
        </span>
        <button
          type="button"
          disabled={isCompleting}
          onClick={() => onComplete(task)}
          title={completeLabel}
          aria-label={completeLabel}
          className="group/check relative flex size-5 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-emerald-500/15 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span className="flex items-center justify-center transition-opacity group-hover/check:opacity-0">
            {getColumnIcon(task.status, false, task.statusIcon)}
          </span>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover/check:opacity-100">
            <span className="flex size-4 items-center justify-center rounded-full border border-emerald-500/80 bg-emerald-500/15 text-emerald-500">
              <Check className="size-2.5 stroke-[2.75]" />
            </span>
          </span>
        </button>
        <Link
          to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
          params={{ workspaceId, projectId: task.projectId, taskId: task.id }}
          className="flex h-full min-w-0 flex-1 items-center gap-2.5 outline-none focus-visible:underline"
        >
          {rowContent}
        </Link>
      </div>
    );
  }

  return (
    <Link
      to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
      params={{ workspaceId, projectId: task.projectId, taskId: task.id }}
      className="flex h-11 items-center gap-2.5 border-border/50 border-b px-1 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50"
    >
      <span className="flex w-4 shrink-0 justify-center [&_svg]:size-3.5">
        {getPriorityIcon(task.priority)}
      </span>
      <span
        className="shrink-0"
        title={getStatusDisplayLabel(task.status, task.statusName ?? undefined)}
      >
        {getColumnIcon(task.status, false, task.statusIcon)}
      </span>
      {rowContent}
    </Link>
  );
}
