import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { stopCardEvents } from "@/components/task-chips/stop-card-events";
import { SubtaskProgressGlyph } from "@/components/task-chips/subtask-progress-glyph";
import { SubtasksChip } from "@/components/task-chips/subtasks-chip";
import { taskChipClass } from "@/components/task-chips/task-chip-class";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { formatDateMedium } from "@/lib/format";
import { flattenSubtaskRows } from "@/lib/subtask-tree";
import type Task from "@/types/task";
import { BoardSubtasks } from "../board-subtasks";

// MouseSensor listens for mousedown independently of pointerdown.
const events = {
  ...stopCardEvents,
  onMouseDown: stopCardEvents.onPointerDown,
  onKeyDown: stopCardEvents.onPointerDown,
};

export function InlineSubtasks({
  task,
  workspaceId,
  completed,
}: {
  task: Task;
  workspaceId: string;
  completed: boolean;
}) {
  const board = useContext(BoardSubtasks);
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (
    !board ||
    !board.subtaskChildren.get(task.id)?.some((id) => board.tasksById.has(id))
  )
    return completed ? null : (
      <SubtasksChip task={task} workspaceId={workspaceId} />
    );
  const expanded = board.expandedCardIds[task.id] === true;
  const rows = flattenSubtaskRows({
    tasks: [task],
    children: board.subtaskChildren,
    tasksById: board.tasksById,
    isExpanded: () => expanded,
  }).slice(1);
  const children = (board.subtaskChildren.get(task.id) ?? []).flatMap(
    (id) => board.tasksById.get(id) ?? [],
  );
  const counts = {
    completed: children.filter(
      (child) =>
        board.columns.find((column) => column.slug === child.status)?.isFinal,
    ).length,
    total: children.length,
  };
  return (
    <>
      <button
        type="button"
        {...events}
        aria-expanded={expanded}
        aria-label={t("tasks:subtasks.progress", counts)}
        className={cn(
          taskChipClass,
          "tabular-nums",
          completed && "mt-2 self-start",
        )}
        onClick={(event) => {
          event.stopPropagation();
          board.toggleTaskExpanded(task.id);
        }}
      >
        <SubtaskProgressGlyph {...counts} />
        {counts.completed}/{counts.total}
        <ChevronRight
          className={cn("transition-transform", expanded && "rotate-90")}
        />
      </button>
      {expanded && (
        <div className="mt-2 w-full min-w-0 basis-full border-t border-border/50 pt-1.5">
          {rows.map(({ task: child, depth, rowId }) => {
            const column = board.columns.find(
              (column) => column.slug === child.status,
            );
            const done = column?.isFinal ?? false;
            return (
              <button
                key={rowId}
                type="button"
                {...events}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1 pr-1 text-left text-xs hover:bg-chip-hover [&_svg]:size-3.5 [&_svg]:shrink-0"
                style={{ paddingLeft: Math.min(depth, 5) * 8 }}
                onClick={(event) => {
                  event.stopPropagation();
                  void navigate({ to: ".", search: { taskId: child.id } });
                }}
              >
                {getColumnIcon(child.status, done, column?.icon)}
                <span
                  className={cn(
                    "truncate",
                    done && "text-muted-foreground line-through",
                  )}
                >
                  {child.title}
                </span>
                {child.dueDate && (
                  <time
                    className="ml-auto shrink-0 text-[11px] text-muted-foreground"
                    dateTime={child.dueDate}
                  >
                    {formatDateMedium(child.dueDate)}
                  </time>
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
