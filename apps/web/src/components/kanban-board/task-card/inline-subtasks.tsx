import { TaskRename } from "@/components/task/task-rename";
import { RenameButton } from "@/components/task/rename-button";
import { InlineSubtaskComposer } from "@/components/task/inline-subtask-composer";
import { useContext, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { inlineEvents as events } from "@/components/task-chips/stop-card-events";
import { SubtaskProgressGlyph } from "@/components/task-chips/subtask-progress-glyph";
import { SubtasksChip } from "@/components/task-chips/subtasks-chip";
import { CompletionCheckbox } from "@/components/task-chips/completion-checkbox";
import { cn } from "@/lib/cn";
import { formatDateMedium } from "@/lib/format";
import { flattenSubtaskRows } from "@/lib/subtask-tree";
import type Task from "@/types/task";
import { BoardSubtasks } from "../board-subtasks";

export function InlineSubtasks({
  task,
  workspaceId,
  completed,
  adding,
  add,
  close,
}: {
  task: Task;
  workspaceId: string;
  completed: boolean;
  adding?: boolean;
  add?: () => void;
  close?: () => void;
}) {
  const board = useContext(BoardSubtasks);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string>();
  if (
    !board ||
    (!adding &&
      !board.subtaskChildren
        .get(task.id)
        ?.some((id) => board.tasksById.has(id)))
  )
    return completed ? null : (
      <SubtasksChip task={task} workspaceId={workspaceId} />
    );
  const expanded = adding || board.expandedCardIds[task.id] === true;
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
        if (adding) close?.();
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
      {children.length > 0 &&
        (completed ? (
          <div className="mt-2.5 flex w-full items-center justify-end">
            {button}
          </div>
        ) : (
          button
        ))}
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
                className="group/subtask flex min-h-[34px] w-full items-center overflow-visible rounded-lg text-[13.5px] leading-snug hover:bg-chip-hover"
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
                {editing === rowId && board.canEdit ? (
                  <TaskRename
                    task={child}
                    close={() => setEditing(undefined)}
                  />
                ) : (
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
                )}
                {board.canEdit &&
                  child.status !== "archived" &&
                  editing !== rowId && (
                    <RenameButton
                      className="opacity-0 group-hover/subtask:opacity-100"
                      onRename={() => setEditing(rowId)}
                    />
                  )}
              </div>
            );
          })}
          {adding && add && close ? (
            <InlineSubtaskComposer
              parentTaskId={task.id}
              parentStatus={task.status}
              projectId={task.projectId}
              columns={board.columns}
              onClose={close}
            />
          ) : (
            add && (
              <button
                type="button"
                className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
                onClick={add}
              >
                + {t("tasks:inline.add")}
              </button>
            )
          )}
        </div>
      )}
    </>
  );
}
