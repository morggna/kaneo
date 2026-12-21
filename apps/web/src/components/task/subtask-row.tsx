import { TaskRename } from "@/components/task/task-rename";
import { RenameButton } from "@/components/task/rename-button";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { CompletionCheckbox } from "@/components/task-chips/completion-checkbox";
import TaskCardContextMenuContent from "@/components/kanban-board/task-card-context-menu/task-card-context-menu-content";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { EASE_OUT } from "@/lib/motion";
import type Task from "@/types/task";
import { ReferenceAssigneeButton } from "./sections/reference-assignee-button";
import { ReferenceStatusButton } from "./sections/reference-status-button";
import { TaskReferenceRow } from "./sections/task-reference-row";

type SubtaskRowProps = {
  task: Task;
  tasks: Task[];
  displayId: string | null;
  projectId: string;
  workspaceId: string;
  workspaceSlug?: string | null;
  isSelected: boolean;
  isFocused: boolean;
  isCompleted: boolean;
  canEdit: boolean;
  selectionRadius: string;
  assignee: {
    user?: { image?: string | null; name?: string | null } | null;
  } | null;
  onToggleComplete: () => void;
  onNavigate: () => void;
  onDeleteClick: () => void;
};

export default function SubtaskRow({
  task,
  tasks,
  displayId,
  projectId,
  workspaceId,
  workspaceSlug,
  isSelected,
  isFocused,
  isCompleted,
  canEdit,
  selectionRadius,
  assignee,
  onToggleComplete,
  onNavigate,
  onDeleteClick,
}: SubtaskRowProps) {
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const archived = task.status === "archived";
  const [editing, setEditing] = useState(false);
  const rename = canEdit && !archived ? () => setEditing(true) : undefined;
  const archivedIcon = isCompleted ? "CheckCircle2" : "Circle";

  return (
    <motion.div
      layout={!reduceMotion}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <TaskReferenceRow
            className={cn(
              "gap-3 sm:h-10",
              selectionRadius,
              isSelected && "bg-primary/10 hover:bg-primary/15",
              isFocused && !isSelected && "bg-accent",
            )}
            status={
              archived ? (
                <ReferenceStatusButton
                  className="size-7 text-muted-foreground"
                  aria-pressed={isCompleted}
                  aria-label={t("tasks:subtasks.completeAria")}
                  disabled
                >
                  {getColumnIcon(task.status, isCompleted, archivedIcon)}
                </ReferenceStatusButton>
              ) : (
                <CompletionCheckbox
                  checked={isCompleted}
                  disabled={!canEdit || archived}
                  label={t("tasks:subtasks.completeAria")}
                  onToggle={onToggleComplete}
                />
              )
            }
            displayId={displayId}
            title={task.title}
            editor={
              editing && rename ? (
                <TaskRename task={task} close={() => setEditing(false)} />
              ) : undefined
            }
            action={
              rename &&
              !editing && (
                <RenameButton
                  onRename={rename}
                  className="opacity-0 group-hover:opacity-100"
                />
              )
            }
            done={isCompleted}
            onOpen={onNavigate}
            tag={
              archived ? (
                <span className="shrink-0 text-muted-foreground text-xs">
                  {t("tasks:status.archived")}
                </span>
              ) : undefined
            }
            assignee={
              <ReferenceAssigneeButton
                tasks={tasks}
                workspaceId={workspaceId}
                name={assignee?.user?.name ?? task.assigneeName}
                image={assignee?.user?.image}
              />
            }
          />
        </ContextMenuTrigger>

        <TaskCardContextMenuContent
          task={task}
          taskCardContext={{
            projectId,
            worskpaceId: workspaceId,
            workspaceSlug,
          }}
          onRenameClick={rename}
          onDeleteClick={onDeleteClick}
        />
      </ContextMenu>
    </motion.div>
  );
}
