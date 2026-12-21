import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import reorderTasks, { type TaskReorder } from "@/fetchers/task/reorder-tasks";
import { markBoardCacheChanged } from "@/lib/board-cache-version";
import { invalidateMyWork } from "@/lib/invalidate-my-work";
import { toast } from "@/lib/toast";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import { rollbackBoardReorder } from "../kanban-board/apply-reorder";
import { moveBoardTask } from "../kanban-board/move-task";
import { selectReorderBoard } from "../kanban-board/select-reorder-board";
import { useBoardMoveQueue } from "../kanban-board/use-board-move-queue";

export function useListReorder(
  project: ProjectWithTasks,
  roots: ReadonlySet<string>,
  disabled: boolean,
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { setProject } = useProjectStore();
  const showError = () => toast.error(t("tasks:board.reorderFailed"));
  const { mutate, isPending } = useMutation({
    mutationFn: ({
      request,
    }: {
      request: TaskReorder;
      previous: ProjectWithTasks;
    }) => reorderTasks(request),
    onSuccess: (_, { request }) => {
      if (request.tasks.some((task) => task.status !== undefined)) {
        invalidateMyWork(queryClient);
        void queryClient.invalidateQueries({ queryKey: ["projects"] });
      }
      for (const task of request.tasks)
        void queryClient.invalidateQueries({ queryKey: ["task", task.id] });
    },
    onError: (_, { request, previous }) => {
      const key = ["tasks", request.projectId];
      const current = queryClient.getQueryData<ProjectWithTasks>(key);
      const restored =
        current && rollbackBoardReorder(current, previous, request.tasks);
      if (restored) {
        queryClient.setQueryData(key, restored);
        if (useProjectStore.getState().project?.id === request.projectId)
          setProject(restored);
      }
      showError();
    },
    onSettled: (_, __, { request }) =>
      queryClient.invalidateQueries({ queryKey: ["tasks", request.projectId] }),
  });
  const { queueMove } = useBoardMoveQueue({
    projectId: project.id,
    disabled,
    waiting: isPending,
    onCancel: showError,
    onMove: ({ activeId, overId }, done) => {
      if (
        !roots.has(activeId) ||
        (!roots.has(overId) &&
          !project.columns.some((column) => column.id === overId))
      ) {
        done();
        return;
      }
      // Use complete columns for conflict detection even when filters hide rows.
      const key = ["tasks", project.id];
      const previous = selectReorderBoard(
        project.id,
        activeId,
        queryClient.getQueryData<ProjectWithTasks>(key),
        project,
      );
      const moved = previous && moveBoardTask(previous, activeId, overId);
      if (!previous || !moved?.tasks.length) {
        done();
        return;
      }
      for (const task of moved.tasks)
        markBoardCacheChanged(queryClient, project.id, task.id);
      setProject(moved.project);
      queryClient.setQueryData(key, moved.project);
      mutate(
        {
          request: {
            projectId: project.id,
            tasks: moved.tasks,
            expectedTasks: moved.expectedTasks,
          },
          previous,
        },
        { onSettled: (_, error) => done(Boolean(error)) },
      );
    },
  });
  return (activeId: string, overId: string) => queueMove({ activeId, overId });
}
