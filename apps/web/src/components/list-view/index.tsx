import {
  closestCorners,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { snapCenterToCursor } from "@dnd-kit/modifiers";
import { Flag } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import {
  columnKey,
  duplicateStatuses,
} from "@/components/kanban-board/column-key";
import { findTaskColumn } from "@/components/kanban-board/drag-preview/find-task-column";
import { moveBoardTask } from "@/components/kanban-board/move-task";
import { Button } from "@/components/ui/button";
import { priorityColorsTaskCard } from "@/constants/priority-colors";
import { useListTaskMove } from "@/hooks/mutations/task/use-list-task-move";
import { useProjectSubtasks } from "@/hooks/use-project-subtasks";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { useToggleTaskCompletion } from "../task/use-toggle-task-completion";
import type Task from "@/types/task";
import { useTaskViewShortcuts } from "@/components/project/task-view-keys/use-task-view-shortcuts";
import { useCollapsedSections } from "@/hooks/use-collapsed-sections";
import { cn } from "@/lib/cn";
import { flattenSubtaskRows } from "@/lib/subtask-tree";
import useBulkSelectionStore from "@/store/bulk-selection";
import type { ProjectWithTasks } from "@/types/project";
import BulkToolbar from "../bulk-selection/bulk-toolbar";
import { ArchiveTasksModal } from "../shared/modals/archive-tasks-modal";
import { useArchiveTasks } from "../shared/modals/use-archive-tasks";
import CreateTaskModal from "../shared/modals/create-task-modal";
import ListColumnSection from "./list-column-section";

type ListViewProps = {
  project: ProjectWithTasks;
  subtaskLookupTasks?: readonly Task[];
  /** Where nested subtasks are looked up; defaults to `project`. */
  subtaskSource?: ProjectWithTasks | null;
  completeProject?: ProjectWithTasks;
  disableDragDrop?: boolean;
  disableCollectionActions?: boolean;
};

function ListView({
  project,
  subtaskLookupTasks,
  subtaskSource,
  completeProject = project,
  disableDragDrop = false,
  disableCollectionActions = false,
}: ListViewProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const completion = useToggleTaskCompletion();
  const permissions = useWorkspacePermission();
  const canEdit = permissions.canUpdateTasks();
  const canAdd = canEdit && permissions.canCreateTasks();
  const setAvailableTasks = useBulkSelectionStore(
    (state) => state.setAvailableTasks,
  );
  const clearFocus = useBulkSelectionStore((state) => state.clearFocus);
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const { isExpanded, toggleSection, toggleAllSections } = useCollapsedSections(
    project.id,
    "list",
  );
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);

  const lookup = useMemo(
    () => subtaskLookupTasks ?? subtaskSource?.columns.flatMap((c) => c.tasks),
    [subtaskLookupTasks, subtaskSource],
  );
  const {
    roots,
    subtaskChildren,
    tasksById,
    archiveFor,
    expandedTasks,
    toggleTaskExpanded,
    relationsLoading,
    relationsFailed,
    refetchRelations,
  } = useProjectSubtasks(project, completeProject, lookup, "list");
  const projectId = project.id;
  const archiveColumns = useMemo(
    () =>
      project.columns.map((column) => {
        if (!column.isFinal) return column;
        const key = column.columnId ?? column.id;
        const approved = archiveFor(key);
        return {
          ...column,
          tasks:
            completeProject.columns
              .find((c) => (c.columnId ?? c.id) === key)
              ?.tasks.filter((task) => approved.has(task.id)) ?? [],
        };
      }),
    [archiveFor, project.columns, completeProject.columns],
  );
  const { openArchive, archiveModal } = useArchiveTasks(
    project,
    archiveColumns,
    disableCollectionActions || relationsLoading || relationsFailed,
  );
  const ambiguous = useMemo(
    () => duplicateStatuses(completeProject.columns),
    [completeProject.columns],
  );
  // Preserve existing collapsed preferences for ordinary, unique statuses.
  const sectionId = useCallback(
    (column: ProjectWithTasks["columns"][number]) =>
      ambiguous.has(column.slug) ? columnKey(column) : column.id,
    [ambiguous],
  );

  // Each section's rows, in the order they are shown, expanded subtasks
  // included. Built once per change and shared with the sections, so their
  // memoization holds. Nothing stays expanded while a drag is in flight.
  const rowsByColumn = useMemo(
    () =>
      new Map(
        (project?.columns ?? []).map((column) => [
          columnKey(column),
          flattenSubtaskRows({
            tasks: column.tasks,
            roots,
            children: subtaskChildren,
            tasksById,
            isExpanded: (rowId) => !activeId && Boolean(expandedTasks[rowId]),
          }),
        ]),
      ),
    [
      project?.columns,
      roots,
      subtaskChildren,
      tasksById,
      expandedTasks,
      activeId,
    ],
  );

  // Bulk actions stay per task, even when the list renders several rows for
  // it. Shift-click ranges use the first appearance in display order.
  const shownTaskIds = useCallback(
    (column: ProjectWithTasks["columns"][number]) => [
      ...new Set(
        (rowsByColumn.get(columnKey(column)) ?? []).map((row) => row.task.id),
      ),
    ],
    [rowsByColumn],
  );

  useEffect(() => {
    if (project?.columns) {
      const visibleTaskIds = project.columns
        .filter((column) => isExpanded(sectionId(column)))
        .flatMap(shownTaskIds);
      setAvailableTasks([...new Set(visibleTaskIds)]);
    }
  }, [project, isExpanded, setAvailableTasks, shownTaskIds, sectionId]);

  useEffect(() => {
    clearFocus();
  }, [clearFocus]);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: disableDragDrop ? 999999 : 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: disableDragDrop ? 999999 : 200,
        tolerance: 8,
      },
    }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    if (disableDragDrop) return;
    setActiveId(event.active.id);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event;
    if (!over || !activeId) {
      setOverColumnId(null);
      return;
    }

    const target = findTaskColumn(project, over.id.toString());
    setOverColumnId(target ? columnKey(target) : null);
  };

  const { moveTask, withPendingMoves } = useListTaskMove({
    projectId,
    completeProject,
    disabled: disableDragDrop,
    move: moveBoardTask,
  });

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    setOverColumnId(null);
    if (over) moveTask(active.id.toString(), over.id.toString());
  };

  // Escape ends a drag without onDragEnd, so without this the dragged row
  // stays active: its children remain collapsed and the overlay lingers.
  const handleDragCancel = () => {
    setActiveId(null);
    setOverColumnId(null);
  };

  useTaskViewShortcuts({
    layout: "list",
    selection: useBulkSelectionStore,
    getGroups: () =>
      project.columns.map((column) => ({
        id: sectionId(column),
        taskIds: shownTaskIds(column),
        rows: (rowsByColumn.get(columnKey(column)) ?? []).map((row) => ({
          taskId: row.task.id,
          rowId: row.rowId,
        })),
        collapsed: !isExpanded(sectionId(column)),
      })),
    // A nested child moves in its own status group. Top-level shortcuts
    // should step past children that have no top-level row.
    getMoveGroups: () => {
      const { focusedTaskId, focusedTaskRowId } =
        useBulkSelectionStore.getState();
      const nested = focusedTaskRowId && focusedTaskRowId !== focusedTaskId;
      const source = nested && subtaskSource ? subtaskSource : project;
      return withPendingMoves(source).columns.map((column) => ({
        id: columnKey(column),
        taskIds: column.tasks
          .filter((task) => nested || roots.has(task.id))
          .map((task) => task.id),
      }));
    },
    project,
    enabled: activeId === null,
    canMove: !disableDragDrop,
    onMove: moveTask,
    onToggleGroup: toggleSection,
    onToggleAllGroups: () => toggleAllSections(project.columns.map(sectionId)),
  });

  const handleAddTask = useCallback((columnId: string) => {
    setIsTaskModalOpen(true);
    setActiveColumn(columnId);
  }, []);

  if (!project?.columns) {
    return null;
  }

  const activeTask = activeId
    ? project.columns
        ?.flatMap((col) => col.tasks)
        .find((task) => task.id === activeId)
    : null;

  return (
    <DndContext
      sensors={disableDragDrop ? [] : sensors}
      accessibility={{
        screenReaderInstructions: {
          draggable: t("tasks:board.keyboardInstructions"),
        },
      }}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
      modifiers={[snapCenterToCursor]}
    >
      <div className="w-full h-full overflow-auto bg-muted/20">
        {relationsFailed && (
          // Without relations every task renders as a top-level row, which
          // reads exactly like a project with no subtasks; this says it isn't.
          <div
            role="alert"
            className="flex items-center justify-between gap-3 border-b border-border/50 px-4 py-2 text-sm text-muted-foreground"
          >
            <span>{t("tasks:listView.subtasksLoadError")}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetchRelations()}
            >
              {t("common:error.tryAgain")}
            </Button>
          </div>
        )}
        <div aria-busy={relationsLoading} className="divide-y divide-border/50">
          {project.columns.map((column) => (
            <ListColumnSection
              key={columnKey(column)}
              sectionId={sectionId(column)}
              disableDragDrop={disableDragDrop || ambiguous.has(column.slug)}
              column={column}
              projectSlug={project.slug ?? ""}
              completion={completion}
              canEdit={canEdit}
              canAdd={canAdd}
              columns={completeProject.columns}
              expandedTasks={expandedTasks}
              isExpanded={isExpanded(sectionId(column))}
              showDropIndicator={
                Boolean(activeId) && overColumnId === columnKey(column)
              }
              disableCollectionActions={
                disableCollectionActions || relationsLoading || relationsFailed
              }
              onToggle={toggleSection}
              onAddTask={handleAddTask}
              onArchive={openArchive}
              rows={rowsByColumn.get(columnKey(column)) ?? []}
              onToggleTaskExpanded={toggleTaskExpanded}
              relationsLoading={relationsLoading}
              draggingTaskId={activeId === null ? null : String(activeId)}
            />
          ))}
        </div>
      </div>

      <DragOverlay dropAnimation={reduceMotion ? null : undefined}>
        {activeTask && (
          <div className="bg-card border border-border rounded-lg shadow-lg p-2 max-w-[200px] cursor-grabbing">
            <div className="flex items-center gap-2">
              <div className="flex-shrink-0">
                <Flag
                  className={cn(
                    "w-3 h-3",
                    priorityColorsTaskCard[
                      activeTask.priority as keyof typeof priorityColorsTaskCard
                    ],
                  )}
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {project?.slug}-{activeTask.number}
                  </span>
                  <span className="text-xs text-foreground truncate">
                    {activeTask.title}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </DragOverlay>

      <CreateTaskModal
        open={isTaskModalOpen}
        projectId={project.id}
        onClose={() => setIsTaskModalOpen(false)}
        status={activeColumn ?? "done"}
      />
      <ArchiveTasksModal {...archiveModal} />

      <BulkToolbar />
    </DndContext>
  );
}

export default ListView;
