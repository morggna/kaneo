import { InlineSubtaskComposer } from "@/components/task/inline-subtask-composer";
import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { AnimatePresence, motion } from "motion/react";
import { Archive, ChevronRight, Plus } from "lucide-react";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { getColumnIcon } from "@/lib/column";
import { EASE_OUT } from "@/lib/motion";
import type { SubtaskRow } from "@/lib/subtask-tree";
import type { ProjectWithTasks } from "@/types/project";
import { columnKey } from "../kanban-board/column-key";
import TaskRow from "./task-row";
import type { useToggleTaskCompletion } from "../task/use-toggle-task-completion";

type Column = ProjectWithTasks["columns"][number];
type ColumnTask = Column["tasks"][number];

type ListColumnSectionProps = {
  column: Column;
  sectionId: string;
  disableDragDrop: boolean;
  projectSlug: string;
  completion: ReturnType<typeof useToggleTaskCompletion>;
  canAdd: boolean;
  columns: ProjectWithTasks["columns"];
  expandedTasks: Record<string, boolean>;
  canEdit: boolean;
  isExpanded: boolean;
  showDropIndicator: boolean;
  disableCollectionActions: boolean;
  onToggle: (columnId: string) => void;
  onAddTask: (columnId: string) => void;
  onArchive: (column: Column) => void;
  /** The section's roots and expanded descendants in display order. */
  rows: SubtaskRow<ColumnTask>[];
  onToggleTaskExpanded: (rowId: string) => void;
  relationsLoading: boolean;
  draggingTaskId: string | null;
};

const ListColumnSection = memo(function ListColumnSection({
  column,
  sectionId,
  disableDragDrop,
  projectSlug,
  completion,
  canAdd,
  columns,
  expandedTasks,
  canEdit,
  isExpanded,
  showDropIndicator,
  disableCollectionActions,
  onToggle,
  onAddTask,
  onArchive,
  rows,
  onToggleTaskExpanded,
  relationsLoading,
  draggingTaskId,
}: ListColumnSectionProps) {
  const { t } = useTranslation();
  const [animateExpand, setAnimateExpand] = useState(false);
  const [adding, setAdding] = useState<string>();
  const footerAt = new Map<number, SubtaskRow<ColumnTask>>();
  if (canAdd) {
    let end = rows.length - 1;
    for (let i = end; i >= 0; i--) {
      const row = rows[i];
      if (row.depth !== 0) continue;
      if (
        row.task.status !== "archived" &&
        (row.isExpanded || adding === row.rowId)
      )
        footerAt.set(end, row);
      end = i - 1;
    }
  }
  const topLevelTasks = rows
    .filter((row) => row.depth === 0)
    .map((row) => row.task);
  const { setNodeRef } = useDroppable({
    id: columnKey(column),
    data: { type: "column", column },
  });

  // Reserving the toggle column on every row keeps the titles aligned, but
  // only where the group actually has subtasks. Until the relations arrive,
  // every task looks childless; holding the column open means the chevrons
  // appear in place instead of shifting every title sideways.
  const groupHasSubtasks =
    relationsLoading || rows.some((row) => row.childCount > 0 || row.depth > 0);

  return (
    <div
      className={cn(
        "border-b border-border/50 transition-colors duration-150 overflow-auto",
        showDropIndicator && "border-l-4 border-l-ring bg-accent/35",
      )}
    >
      <div className="flex items-center justify-between py-2 px-4 bg-muted/60 border-b border-border/50">
        <button
          type="button"
          onClick={() => {
            setAnimateExpand(true);
            onToggle(sectionId);
          }}
          aria-expanded={isExpanded}
          className="touch-hitbox relative flex items-center gap-2 text-sm font-medium text-foreground hover:text-foreground transition-colors"
        >
          <ChevronRight
            className={cn(
              "w-3 h-3 transition-transform duration-150 ease-out",
              isExpanded && "rotate-90",
            )}
          />
          <div className="flex items-center gap-2 h-4">
            {getColumnIcon(column.id, column.isFinal, column.icon)}
            <div className="flex items-center gap-1">
              <span className="mt-1 mr-1">
                {getStatusDisplayLabel(column.slug ?? column.id, column.name)}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5">
                {topLevelTasks.length}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 pointer-coarse:gap-6">
          <button
            type="button"
            onClick={() => onAddTask(column.id)}
            className="touch-hitbox relative p-1 hover:bg-accent rounded text-muted-foreground hover:text-foreground transition-colors"
            title={t("tasks:listView.addTask")}
            aria-label={t("tasks:listView.addTask")}
          >
            <Plus className="w-3 h-3" />
          </button>

          {column.isFinal && topLevelTasks.length > 0 && (
            <button
              type="button"
              disabled={disableCollectionActions}
              onClick={() => onArchive(column)}
              className="touch-hitbox relative p-1 hover:bg-accent rounded text-muted-foreground hover:text-foreground transition-colors"
              title={t("tasks:listView.archiveAllTooltip")}
              aria-label={t("tasks:listView.archiveAllTooltip")}
            >
              <Archive className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div
          ref={setNodeRef}
          className={cn(
            "bg-card",
            animateExpand &&
              "transition-[translate,opacity] duration-150 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0",
          )}
        >
          <SortableContext
            items={topLevelTasks}
            strategy={verticalListSortingStrategy}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {rows.flatMap((row, index) => {
                const root =
                  row.depth === 0 && canAdd && row.task.status !== "archived";
                const open = () => {
                  if (!expandedTasks[row.rowId])
                    onToggleTaskExpanded(row.rowId);
                  setAdding(row.rowId);
                };
                const elements = [
                  <motion.div
                    key={row.rowId}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15, ease: EASE_OUT }}
                  >
                    <TaskRow
                      onAddSubtaskClick={root ? open : undefined}
                      task={row.task}
                      disableDragDrop={disableDragDrop}
                      projectSlug={projectSlug}
                      depth={row.depth}
                      completion={row.depth > 0 ? completion : undefined}
                      canEdit={canEdit}
                      rowId={row.rowId}
                      childCount={row.childCount}
                      isExpanded={row.isExpanded}
                      onToggleExpanded={onToggleTaskExpanded}
                      reserveToggleSpace={groupHasSubtasks}
                      isTaskDragging={draggingTaskId === row.task.id}
                    />
                  </motion.div>,
                ];
                const parent = footerAt.get(index);
                if (parent)
                  elements.push(
                    <div key={`add:${parent.rowId}`} className="pl-14 pr-4">
                      {adding === parent.rowId ? (
                        <InlineSubtaskComposer
                          parentTaskId={parent.task.id}
                          parentStatus={parent.task.status}
                          projectId={parent.task.projectId}
                          columns={columns}
                          onClose={() => setAdding(undefined)}
                        />
                      ) : (
                        <button
                          type="button"
                          className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
                          onClick={() => setAdding(parent.rowId)}
                        >
                          + {t("tasks:inline.add")}
                        </button>
                      )}
                    </div>,
                  );
                return elements;
              })}
            </AnimatePresence>
          </SortableContext>

          {rows.length === 0 && (
            <div className="py-6 px-4 text-center text-xs text-muted-foreground">
              {t("tasks:listView.noTasks")}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default ListColumnSection;
