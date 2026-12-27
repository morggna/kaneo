import { CompletionCheckbox } from "@/components/task-chips/completion-checkbox";
import { CraftBadge } from "@/components/craft/craft-badge";
import { TaskRename } from "@/components/task/task-rename";
import { RenameButton } from "@/components/task/rename-button";
import { BoardSubtasks } from "../board-subtasks";
import { inlineEvents } from "@/components/task-chips/stop-card-events";
import { useContext } from "react";
import { ListPlus, Trash2Icon } from "lucide-react";
import { memo, type TouchEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { TaskPullRequests } from "@/components/task/task-pull-requests";
import { TaskRecurrenceBadge } from "@/components/task/task-recurrence-badge";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { CardFieldList } from "@/components/custom-fields/card-field-list";
import { CheckboxMark } from "@/components/custom-fields/checkbox-mark";
import { AssigneeButton } from "@/components/task-chips/assignee-button";
import { ChecklistChip } from "@/components/task-chips/checklist-chip";
import { DueDateChip } from "@/components/task-chips/due-date-chip";
import { LabelChips } from "@/components/task-chips/label-chips";
import { PriorityChip } from "@/components/task-chips/priority-chip";
import { InlineSubtasks } from "./inline-subtasks";
import { taskChipClass } from "@/components/task-chips/task-chip-class";
import { useTaskCardFields } from "@/components/custom-fields/use-task-card-fields";
import { useDeleteTask } from "@/hooks/mutations/task/use-delete-task";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { cn } from "@/lib/cn";
import { isOwnDomEvent } from "@/lib/is-own-dom-event";
import { isTaskCompleted } from "@/lib/due-date-status";
import { toast } from "@/lib/toast";
import useBulkSelectionStore from "@/store/bulk-selection";
import useProjectStore from "@/store/project";
import { useUserPreferencesStore } from "@/store/user-preferences";
import type Task from "@/types/task";
import TaskCardContextMenuContent from "../task-card-context-menu/task-card-context-menu-content";
import { useTaskCardClick } from "./use-task-card-click";
import { useTouchDragMenu } from "./use-touch-drag-menu";

type TaskCardContentProps = {
  editing?: boolean;
  setEditing?: (editing: boolean) => void;
  task: Task;
  disableDragDrop: boolean;
  isFinalColumn?: boolean;
  isDragging: boolean;
  onDragTouchStart?: (event: TouchEvent<HTMLDivElement>) => void;
};

function TaskCardContent({
  editing,
  setEditing,
  task,
  disableDragDrop,
  isFinalColumn,
  isDragging,
  onDragTouchStart,
}: TaskCardContentProps) {
  const { t } = useTranslation();
  const board = useContext(BoardSubtasks);
  const [adding, setAdding] = useState(false);
  const rename =
    board?.canEdit && setEditing && task.status !== "archived"
      ? () => setEditing(true)
      : undefined;
  const add =
    board?.canAdd && setEditing && task.status !== "archived"
      ? () => {
          if (!board.expandedCardIds[task.id])
            board.toggleTaskExpanded(task.id);
          setAdding(true);
        }
      : undefined;
  const actions = { adding, add, close: () => setAdding(false) };
  const columns = useProjectStore((state) =>
    isFinalColumn === undefined ? state.project?.columns : undefined,
  );
  const projectId = useProjectStore((state) => state.project?.id);
  const projectSlug = useProjectStore((state) => state.project?.slug);
  const taskIsCompleted =
    isFinalColumn ?? isTaskCompleted(task.status, columns);
  const optimisticStatus = board?.completion.optimisticStatusById.get(task.id);
  const effectiveDone =
    board && optimisticStatus !== undefined
      ? isTaskCompleted(optimisticStatus, board.columns)
      : taskIsCompleted;
  const hasPriority = Boolean(task.priority) && task.priority !== "no-priority";
  const { data: workspace } = useActiveWorkspace();
  const workspaceId = workspace?.id ?? "";
  const { mutateAsync: deleteTask } = useDeleteTask();
  const {
    showAssignees,
    showPriority,
    showDueDates,
    showLabels,
    showTaskNumbers,
    showTaskItemCounts,
  } = useUserPreferencesStore();

  const [isDeleteTaskModalOpen, setIsDeleteTaskModalOpen] = useState<
    boolean | null
  >(null);
  const [hasOpenedMenu, setHasOpenedMenu] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const isTaskSelected = useBulkSelectionStore((state) =>
    state.selectedTaskIds.has(task.id),
  );
  const isTaskFocused = useBulkSelectionStore(
    (state) => state.focusedTaskId === task.id,
  );
  const showIdRow = showTaskNumbers || showAssignees || isTaskSelected;

  const cardFields = useTaskCardFields(task.projectId, task.id);

  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(workspaceId);

  const assignee = useMemo(() => {
    return workspaceUsers?.members?.find(
      (member) => member.userId === task.userId,
    );
  }, [workspaceUsers, task.userId]);

  const { handleClick } = useTaskCardClick(task);
  const touchDragMenu = useTouchDragMenu(isDragging, onDragTouchStart);

  const handleDeleteTask = async () => {
    try {
      await deleteTask(task.id);
      toast.success(t("tasks:delete.success"), { icon: Trash2Icon });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("tasks:delete.error"),
      );
    }
  };

  return (
    <>
      <ContextMenu
        open={touchDragMenu.isMenuOpen}
        onOpenChange={(open) => {
          touchDragMenu.setIsMenuOpen(open);
          if (open) setHasOpenedMenu(true);
        }}
      >
        <ContextMenuTrigger asChild>
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- the focusable sortable wrapper owns keyboard access */}
          <div
            onClick={handleClick}
            onTouchStart={touchDragMenu.onTouchStart}
            onTouchMove={touchDragMenu.onTouchMove}
            onPointerDown={(event) => {
              if (isOwnDomEvent(event)) setIsPressed(true);
            }}
            onPointerUp={() => setIsPressed(false)}
            onPointerLeave={() => setIsPressed(false)}
            onPointerCancel={() => setIsPressed(false)}
            className={cn(
              "group relative flex flex-col overflow-visible rounded-xl border p-4 transition-[background-color,border-color,box-shadow,scale] duration-150 ease-out",
              isPressed && "scale-[0.98]",
              disableDragDrop ? "cursor-default" : "cursor-move",
              taskIsCompleted
                ? "border-board-card-done-border bg-board-card-done"
                : "border-board-card-border bg-board-card shadow-board-card",
              isDragging
                ? "border-board-card-border-hover bg-board-card shadow-[0_8px_24px_rgb(0_0_0/0.12)]"
                : !isTaskFocused && "hover:border-board-card-border-hover",
              isTaskSelected &&
                "border-board-card-selected-border bg-board-card-selected",
              isTaskFocused && "border-board-card-focus",
            )}
          >
            {rename && !editing && (
              <div
                {...inlineEvents}
                className={cn(
                  "absolute top-2 z-10 flex rounded-md border bg-popover p-0.5 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-within:opacity-100",
                  showAssignees ? "right-11" : "right-2",
                )}
              >
                <RenameButton onRename={rename} />
                {add && (
                  <button
                    type="button"
                    title={t("tasks:inline.add")}
                    aria-label={t("tasks:inline.add")}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={add}
                  >
                    <ListPlus className="size-3.5" />
                  </button>
                )}
              </div>
            )}
            {showIdRow && (
              <div className="flex h-4.5 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isTaskSelected && (
                    <CheckboxMark checked className="size-3.5 shrink-0" />
                  )}
                  {showTaskNumbers && (
                    <span
                      className={cn(
                        "truncate font-mono text-[11px] leading-3.5",
                        taskIsCompleted
                          ? "text-board-id-done"
                          : "text-board-id",
                      )}
                    >
                      {projectSlug}-{task.number}
                    </span>
                  )}
                </div>
                {showAssignees && (
                  <AssigneeButton
                    task={task}
                    workspaceId={workspaceId}
                    name={assignee?.user?.name ?? task.assigneeName}
                    image={assignee?.user?.image}
                    avatarFallbackClassName={cn(
                      isTaskSelected && "bg-avatar-selected",
                      taskIsCompleted &&
                        "bg-avatar-done text-avatar-foreground-done",
                    )}
                  />
                )}
              </div>
            )}

            <div
              className={cn(
                "line-clamp-3 break-words text-[14.5px] leading-[21px]",
                showIdRow && "mt-1",
                taskIsCompleted
                  ? "text-board-title-done"
                  : "font-semibold text-board-title",
              )}
            >
              {board?.canEdit &&
                task.status !== "archived" &&
                board.columns.some((c) => c.isFinal) && (
                  <CompletionCheckbox
                    label={task.title}
                    checked={effectiveDone}
                    disabled={board.completion.pendingIds.has(task.id)}
                    onToggle={() =>
                      void board.completion.toggle(task, effectiveDone, false)
                    }
                  />
                )}
              {editing && rename ? (
                <TaskRename task={task} close={() => setEditing?.(false)} />
              ) : (
                task.title
              )}
            </div>

            <CraftBadge workspaceId={workspaceId} taskId={task.id} />
            {taskIsCompleted ? (
              <InlineSubtasks
                {...actions}
                task={task}
                workspaceId={workspaceId}
                completed
              />
            ) : (
              <div className="mt-2.5 flex flex-wrap items-center gap-1 empty:hidden">
                {showPriority && hasPriority && <PriorityChip task={task} />}
                {showDueDates && <DueDateChip task={task} />}
                <TaskRecurrenceBadge task={task} />
                {showTaskItemCounts && <ChecklistChip task={task} />}
                <TaskPullRequests
                  externalLinks={task.externalLinks}
                  className={cn(taskChipClass, "bg-transparent font-normal")}
                />
                {showLabels && (
                  <LabelChips task={task} workspaceId={workspaceId} />
                )}
                <CardFieldList
                  fields={cardFields}
                  max={2}
                  className="contents"
                />
                <InlineSubtasks
                  {...actions}
                  task={task}
                  workspaceId={workspaceId}
                  completed={false}
                />
              </div>
            )}
          </div>
        </ContextMenuTrigger>

        {hasOpenedMenu && projectId && workspace && (
          <TaskCardContextMenuContent
            onRenameClick={rename}
            onAddSubtaskClick={add}
            task={task}
            taskCardContext={{
              projectId,
              worskpaceId: workspace.id,
              workspaceSlug: workspace.slug,
            }}
            onDeleteClick={() => setIsDeleteTaskModalOpen(true)}
          />
        )}
      </ContextMenu>

      {isDeleteTaskModalOpen !== null && (
        <AlertDialog
          open={isDeleteTaskModalOpen}
          onOpenChange={setIsDeleteTaskModalOpen}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("tasks:delete.title")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("tasks:delete.description")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" size="sm" />}>
                {t("common:actions.cancel")}
              </AlertDialogClose>
              <AlertDialogClose
                render={
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDeleteTask}
                  />
                }
              >
                {t("tasks:delete.action")}
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

export default memo(TaskCardContent);
