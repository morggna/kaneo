import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateMyWork } from "@/lib/invalidate-my-work";
import updateTaskStatus from "@/fetchers/task/update-task-status";
import { isPerTaskRelationQuery } from "@/lib/relation-query-keys";
import type Task from "@/types/task";

type UpdateTaskStatusInput = Pick<Task, "id" | "projectId" | "status"> & {
  onSaved?: () => void;
};

export function useUpdateTaskStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ onSaved: _onSaved, ...task }: UpdateTaskStatusInput) =>
      updateTaskStatus(task.id, task),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["workspace-craft"] });
      variables.onSaved?.();
      invalidateMyWork(queryClient);
      queryClient.invalidateQueries({
        queryKey: ["task", variables.id],
      });
      const refreshed = queryClient.invalidateQueries({
        queryKey: ["tasks", variables.projectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });
      queryClient.invalidateQueries({
        queryKey: ["projects"],
      });
      queryClient.invalidateQueries({
        queryKey: ["activities", variables.id],
      });
      // Per-task relation responses embed the linked tasks' status and
      // assignee, so they stale here; the project-scoped query returns edges
      // alone and does not.
      const relations = queryClient.invalidateQueries({
        predicate: isPerTaskRelationQuery,
      });
      return Promise.all([refreshed, relations]);
    },
  });
}
