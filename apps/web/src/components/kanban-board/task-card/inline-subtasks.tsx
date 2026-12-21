import { useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { stopCardEvents } from "@/components/task-chips/stop-card-events";
import { SubtaskProgressGlyph } from "@/components/task-chips/subtask-progress-glyph";
import { SubtasksChip } from "@/components/task-chips/subtasks-chip";
import { CompletionCheckbox } from "@/components/task-chips/completion-checkbox";
import { cn } from "@/lib/cn";
import { formatDateMedium } from "@/lib/format";
import { flattenSubtaskRows } from "@/lib/subtask-tree";
import type Task from "@/types/task";
import { BoardSubtasks } from "../board-subtasks";

// MouseSensor listens for mousedown independently of pointerdown.
const events = {
  ...stopCardEvents,
  onContextMenu: stopCardEvents.onPointerDown,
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
  const { optimisticStatusById, pendingIds, toggle } = board.completion;
  const isDone = (child: Task) =>
    board.columns.some(
      (column) =>
        column.isFinal &&
        column.slug === (optimisticStatusById.get(child.id) ?? child.status),
    );
  const counts = {
    completed: children.filter(isDone).length,
    total: children.length,
  };
  const label = expanded
    ? t("tasks:subtasks.collapse")
    : t("tasks:subtasks.expand");
  const button = (
    <button
      type="button"
      {...events}
      aria-expanded={expanded}
      aria-label={`${label} · ${t("tasks:subtasks.progress", counts)}`}
      className="ml-auto inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-muted/75 px-2.5 text-xs font-medium text-foreground shadow-2xs transition-all hover:border-border hover:bg-accent active:scale-95 [&>svg]:size-3.5"
      onClick={(event) => {
        event.stopPropagation();
        board.toggleTaskExpanded(task.id);
      }}
    >
      <SubtaskProgressGlyph {...counts} />
      <span className="tabular-nums">
        {counts.completed}/{counts.total}
      </span>
      <span>{label}</span>
      <ChevronDown
        className={cn(
          "size-3.5 transition-transform duration-200",
          expanded && "rotate-180",
        )}
      />
    </button>
  );
  return (
    <>
      {completed ? (
        <div className="mt-2.5 flex w-full items-center justify-end">
          {button}
        </div>
      ) : (
        button
      )}
      {expanded && (
        <div
          {...events}
          className="mt-2 w-full min-w-0 basis-full space-y-1 overflow-visible border-t border-border/50 pt-1.5"
        >
          {rows.map(({ task: child, depth, rowId }) => {
            const done = isDone(child);
            const available = board.columns.some(
              (column) => Boolean(column.isFinal) !== done,
            );
            return (
              <div
                key={rowId}
                {...events}
                className="flex min-h-[34px] w-full items-center overflow-visible rounded-lg text-[13.5px] leading-snug hover:bg-chip-hover"
                style={{ paddingLeft: Math.min(depth, 5) * 8 }}
              >
                <CompletionCheckbox
                  checked={done}
                  disabled={!available || pendingIds.has(child.id)}
                  label={
                    available
                      ? child.title
                      : t("tasks:subtasks.noCompletionColumn")
                  }
                  onToggle={() => void toggle(child, done)}
                />
                <button
                  type="button"
                  {...events}
                  className={cn(
                    "flex min-w-0 flex-1 self-stretch cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left",
                    done && "text-muted-foreground line-through",
                  )}
                  onClick={(event) => {
                    event.stopPropagation();
                    void navigate({ to: ".", search: { taskId: child.id } });
                  }}
                >
                  <span className="truncate">{child.title}</span>
                  {child.dueDate && (
                    <time
                      className="ml-auto shrink-0 text-[11px] text-muted-foreground"
                      dateTime={child.dueDate}
                    >
                      {formatDateMedium(child.dueDate)}
                    </time>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
