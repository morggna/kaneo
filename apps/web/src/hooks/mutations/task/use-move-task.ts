import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FolderInputIcon } from "lucide-react";
import { invalidateMyWork } from "@/lib/invalidate-my-work";
import { invalidateTaskRelations } from "@/lib/invalidate-task-relations";
import { isPerTaskRelationQuery } from "@/lib/relation-query-keys";
import { useTranslation } from "react-i18next";
import moveTask from "@/fetchers/task/move-task";
import { toast } from "@/lib/toast";

export function useMoveTask() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: moveTask,
    onSuccess: (result, variables) => {
      invalidateMyWork(queryClient);
      const count = result.movedSubtaskCount ?? 0;
      if (count > 0) {
        // The response gives a count, not IDs; inactive details also embed project data.
        void queryClient.invalidateQueries({
          queryKey: ["task-relations"],
          predicate: isPerTaskRelationQuery,
          refetchType: "all",
        });
      } else {
        void invalidateTaskRelations(queryClient, variables.taskId);
      }
      toast.success(
        count > 0
          ? t("tasks:move.withSubtasks", { count })
          : t("tasks:move.success"),
        { icon: FolderInputIcon },
      );
      for (const key of ["external-links", "task", "activities"]) {
        void queryClient.invalidateQueries({
          queryKey: count > 0 ? [key] : [key, variables.taskId],
        });
      }
      queryClient.invalidateQueries({
        queryKey: ["tasks", result.sourceProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["tasks", result.destinationProjectId],
      });
      // The list view reads relations per project, and moving a task changes
      // which edges are internal to each side. The websocket broadcast skips
      // the window that started the move, so this is the only path that
      // refreshes it for whoever performed it.
      queryClient.invalidateQueries({
        queryKey: ["task-relations", "project", result.sourceProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["task-relations", "project", result.destinationProjectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["projects"],
      });
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t("tasks:move.error"),
      );
    },
  });
}
