import { useState } from "react";
import { useTranslation } from "react-i18next";
import getColumns from "@/fetchers/column/get-columns";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { toast } from "@/lib/toast";
import queryClient from "@/query-client";
import type Task from "@/types/task";

export function useToggleTaskCompletion() {
  const { t } = useTranslation();
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();

  const [pending, setPending] = useState(new Map<string, boolean>());
  const toggle = async (
    task: Pick<Task, "id" | "projectId" | "status">,
    isCompleted: boolean,
  ) => {
    if (task.status === "archived" || pending.has(task.id)) return;
    setPending((current) => new Map(current).set(task.id, !isCompleted));
    try {
      const columns = await queryClient.fetchQuery({
        queryKey: ["columns", task.projectId],
        queryFn: () => getColumns(task.projectId),
        staleTime: 0,
      });
      // The status endpoint accepts a slug, so it cannot target a duplicate.
      const counts = new Map<string, number>();
      for (const { slug } of columns) {
        counts.set(slug, (counts.get(slug) ?? 0) + 1);
      }
      const nextColumn = columns.find(
        ({ isFinal, slug }) =>
          isFinal === !isCompleted &&
          slug.trim() &&
          slug !== "archived" &&
          slug !== "planned" &&
          counts.get(slug) === 1,
      );
      if (!nextColumn) {
        toast.error(t("tasks:subtasks.noCompletionColumn"));
        return;
      }
      await updateTaskStatus({
        id: task.id,
        projectId: task.projectId,
        status: nextColumn.slug,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.status.updateError"),
      );
    } finally {
      setPending((current) => {
        const next = new Map(current);
        next.delete(task.id);
        return next;
      });
    }
  };
  return { pending, toggle };
}
