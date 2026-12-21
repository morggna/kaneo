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
import { produce } from "immer";
import { Flag, ArchiveIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { priorityColorsTaskCard } from "@/constants/priority-colors";
import { useUpdateTask } from "@/hooks/mutations/task/use-update-task";
import { useProjectSubtasks } from "@/hooks/use-project-subtasks";
import { useTaskViewShortcuts } from "@/components/project/task-view-keys/use-task-view-shortcuts";
import { useCollapsedSections } from "@/hooks/use-collapsed-sections";
import { cn } from "@/lib/cn";
import { flattenSubtaskRows } from "@/lib/subtask-tree";
import type Task from "@/types/task";
import { toast } from "@/lib/toast";
import useBulkSelectionStore from "@/store/bulk-selection";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import BulkToolbar from "../bulk-selection/bulk-toolbar";
import { ArchiveTasksModal } from "../shared/modals/archive-tasks-modal";
import CreateTaskModal from "../shared/modals/create-task-modal";
import ListColumnSection from "./list-column-section";
import { useListReorder } from "./use-list-reorder";

type ListViewProps = {
  project: ProjectWithTasks;
  subtaskLookupTasks?: readonly Task[];
  disableDragDrop?: boolean;
  disableCollectionActions?: boolean;
};

function ListView({
  project,
  subtaskLookupTasks,
  disableDragDrop = false,
  disableCollectionActions = false,
}: ListViewProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { project: storedProject, setProject } = useProjectStore();
  // Mutations must retain tasks excluded by filters or the subtask preference.
  const fullProject =
    storedProject?.id === project.id ? storedProject : project;
  const setAvailableTasks = useBulkSelectionStore(
    (state) => state.setAvailableTasks,
  );
  const clearFocus = useBulkSelectionStore((state) => state.clearFocus);
  const { mutate: updateTask } = useUpdateTask();
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const { isExpanded, toggleSection, toggleAllSections } = useCollapsedSections(
    project.id,
    "list",
  );
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [columnToArchive, setColumnToArchive] = useState<string | null>(null);
  const archiveColumn = project.columns.find(
    (column) => column.id === columnToArchive,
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
  } = useProjectSubtasks(project, fullProject, subtaskLookupTasks, "list");
  const archiveIds = useMemo(
    () => (archiveColumn ? archiveFor(archiveColumn.id) : new Set<string>()),
    [archiveColumn, archiveFor],
  );

  // Each section's rows, in the order they are shown, expanded subtasks
  // included. Built once per change and shared with the sections, so their
  // memoization holds. Nothing stays expanded while a drag is in flight.
  const rowsByColumn = useMemo(
    () =>
      new Map(
        (project?.columns ?? []).map((column) => [
          column.id,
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
      ...new Set((rowsByColumn.get(column.id) ?? []).map((row) => row.task.id)),
    ],
    [rowsByColumn],
  );

  useEffect(() => {
    if (project?.columns) {
      const visibleTaskIds = project.columns
        .filter((column) => isExpanded(column.id))
        .flatMap(shownTaskIds);
      setAvailableTasks([...new Set(visibleTaskIds)]);
    }
  }, [project, isExpanded, setAvailableTasks, shownTaskIds]);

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

    if (project?.columns?.some((col) => col.id === over.id)) {
      setOverColumnId(over.id.toString());
      return;
    }

    const taskId = over.id.toString();
    const columnWithTask = project?.columns?.find((col) =>
      col.tasks.some((task) => task.id === taskId),
    );

    if (columnWithTask) {
      setOverColumnId(columnWithTask.id);
    } else {
      setOverColumnId(null);
    }
  };

  const moveTask = useListReorder(fullProject, roots, disableDragDrop);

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
        id: column.id,
        taskIds: shownTaskIds(column),
        rows: (rowsByColumn.get(column.id) ?? []).map((row) => ({
          taskId: row.task.id,
          rowId: row.rowId,
        })),
        collapsed: !isExpanded(column.id),
      })),
    // Keyboard moves use the same targets as pointer drag.
    getMoveGroups: () =>
      project.columns.map((column) => ({
        id: column.id,
        taskIds: column.tasks
          .map((task) => task.id)
          .filter((id) => roots.has(id)),
      })),
    project,
    enabled: activeId === null,
    canMove: !disableDragDrop,
    onMove: moveTask,
    onToggleGroup: toggleSection,
    onToggleAllGroups: () =>
      toggleAllSections(project.columns.map((column) => column.id)),
  });

  const handleAddTask = useCallback((columnId: string) => {
    setIsTaskModalOpen(true);
    setActiveColumn(columnId);
  }, []);

  const handleArchiveClick = useCallback(
    (column: ProjectWithTasks["columns"][number]) => {
      if (
        disableCollectionActions ||
        !column.isFinal ||
        column.tasks.length === 0
      )
        return;
      setColumnToArchive(column.id);
      setIsArchiveModalOpen(true);
    },
    [disableCollectionActions],
  );

  const handleConfirmArchive = () => {
    if (disableCollectionActions || !archiveColumn?.isFinal || !archiveIds.size)
      return;

    const updatedProject = produce(fullProject, (draft) => {
      const archivedColumn = draft?.columns?.find(
        (col) => col.id === columnToArchive,
      );
      if (!archivedColumn) return;

      for (const task of archivedColumn.tasks) {
        if (!archiveIds.has(task.id)) continue;
        updateTask({
          ...task,
          status: "archived",
        });
      }

      archivedColumn.tasks = archivedColumn.tasks.filter(
        (task) => !archiveIds.has(task.id),
      );
    });

    setProject(updatedProject);
    toast.success(t("tasks:archive.success", { count: archiveIds.size }), {
      icon: ArchiveIcon,
    });

    setIsArchiveModalOpen(false);
    setColumnToArchive(null);
  };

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
              key={column.id}
              column={column}
              projectSlug={project.slug ?? ""}
              isExpanded={isExpanded(column.id)}
              showDropIndicator={
                Boolean(activeId) && overColumnId === column.id
              }
              disableCollectionActions={
                disableCollectionActions || relationsLoading || relationsFailed
              }
              onToggle={toggleSection}
              onAddTask={handleAddTask}
              onArchive={handleArchiveClick}
              rows={rowsByColumn.get(column.id) ?? []}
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
      <ArchiveTasksModal
        open={isArchiveModalOpen}
        onClose={() => {
          setIsArchiveModalOpen(false);
          setColumnToArchive(null);
        }}
        disabled={disableCollectionActions || !archiveIds.size}
        onConfirm={handleConfirmArchive}
        taskCount={archiveIds.size}
      />

      <BulkToolbar />
    </DndContext>
  );
}

export default ListView;
