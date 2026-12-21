import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import { BoardSubtasks } from "../board-subtasks";

import { Archive, Plus } from "lucide-react";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getColumnIcon } from "@/lib/column";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import { ArchiveTasksModal } from "../../shared/modals/archive-tasks-modal";
import { useArchiveTasks } from "../../shared/modals/use-archive-tasks";

type ColumnHeaderProps = {
  column: ProjectWithTasks["columns"][number];
  disableCollectionActions?: boolean;
};

export function ColumnHeader({
  column,
  disableCollectionActions = false,
}: ColumnHeaderProps) {
  const { t } = useTranslation();
  const { project } = useProjectStore();
  const { canUpdateTasks, canCreateTasks } = useWorkspacePermission();
  const canTask = canUpdateTasks();
  const canCreate = canCreateTasks();

  const board = useContext(BoardSubtasks);
  const approved =
    column.isFinal && board?.archiveFor(column.columnId ?? column.id);
  const archiveColumn =
    board && approved
      ? {
          ...column,
          tasks:
            board.columns
              .find(
                (c) => (c.columnId ?? c.id) === (column.columnId ?? column.id),
              )
              ?.tasks.filter((task) => approved.has(task.id)) ?? [],
        }
      : column;
  const { openArchive, archiveModal } = useArchiveTasks(
    project,
    [archiveColumn],
    disableCollectionActions || !canTask,
  );
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  return (
    <div className="flex h-8 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-chip-icon">
          {getColumnIcon(column.id, column.isFinal, column.icon)}
        </span>
        <span className="truncate font-medium text-[13px] text-board-title leading-5">
          {getStatusDisplayLabel(column.slug ?? column.id, column.name)}
        </span>
        <span className="text-board-id text-xs tabular-nums">
          {column.tasks.length}
        </span>
      </div>

      <div className="flex items-center">
        {canTask && column.isFinal && column.tasks.length > 0 && (
          <button
            type="button"
            disabled={disableCollectionActions || !archiveColumn.tasks.length}
            onClick={() => openArchive(column)}
            className="flex size-6 cursor-pointer items-center justify-center rounded-md text-chip-icon transition-colors hover:bg-chip-hover hover:text-board-title"
            title={t("tasks:listView.archiveAllTooltip")}
            aria-label={t("tasks:listView.archiveAllTooltip")}
          >
            <Archive className="size-3.5" />
          </button>
        )}
        {canCreate && (
          <button
            type="button"
            onClick={() => setIsTaskModalOpen(true)}
            className="flex size-6 cursor-pointer items-center justify-center rounded-md text-chip-icon transition-colors hover:bg-chip-hover hover:text-board-title"
            title={t("tasks:kanban.addTask")}
          >
            <Plus className="size-3.5" />
          </button>
        )}
      </div>

      <CreateTaskModal
        open={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        projectId={project?.id}
        status={column.id}
      />

      <ArchiveTasksModal {...archiveModal} />
    </div>
  );
}
