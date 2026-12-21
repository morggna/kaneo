import { getStatusDisplayLabel } from "@/lib/i18n/domain";
import { produce } from "immer";
import { Archive, Plus, ArchiveIcon } from "lucide-react";
import { BoardSubtasks } from "../board-subtasks";
import { useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import { useUpdateTask } from "@/hooks/mutations/task/use-update-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getColumnIcon } from "@/lib/column";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import { ArchiveTasksModal } from "../../shared/modals/archive-tasks-modal";

type ColumnHeaderProps = {
  column: ProjectWithTasks["columns"][number];
  disableCollectionActions?: boolean;
};

export function ColumnHeader({
  column,
  disableCollectionActions = false,
}: ColumnHeaderProps) {
  const { t } = useTranslation();
  const { project, setProject } = useProjectStore();
  const { mutate: updateTask } = useUpdateTask();
  const { canUpdateTasks, canCreateTasks } = useWorkspacePermission();
  const canTask = canUpdateTasks();
  const canCreate = canCreateTasks();

  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  const board = useContext(BoardSubtasks);
  const archiveIds = useMemo(
    () =>
      column.isFinal
        ? (board?.archiveFor(column.id) ??
          new Set(column.tasks.map((task) => task.id)))
        : new Set<string>(),
    [board, column],
  );
  const archiveDisabled = disableCollectionActions || !archiveIds.size;
  const handleConfirmArchive = () => {
    if (archiveDisabled || !column.isFinal || !project) return;

    const updatedProject = produce(project, (draft) => {
      const archivedColumn = draft?.columns?.find(
        (col) => col.id === column.id,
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
  };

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
            disabled={archiveDisabled}
            onClick={() => setIsArchiveModalOpen(true)}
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

      <ArchiveTasksModal
        open={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
        disabled={archiveDisabled}
        onConfirm={handleConfirmArchive}
        taskCount={archiveIds.size}
      />
    </div>
  );
}
