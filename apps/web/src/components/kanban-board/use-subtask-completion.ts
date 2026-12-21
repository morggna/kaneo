import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { toast } from "@/lib/toast";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";

// Keep the history above virtual cards: scrolling can unmount a row, and a
// child with multiple parents must show the same pending state everywhere.
export function useSubtaskCompletion({
  id: projectId,
  columns,
}: ProjectWithTasks) {
  const { t } = useTranslation();
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();
  const previous = useRef(new Map<string, string>());
  const pending = useRef(new Set<string>());
  const [optimisticStatusById, setOptimistic] = useState(
    new Map<string, string>(),
  );
  const toggle = useCallback(
    async (task: Task, done: boolean) => {
      const { id, status } = task;
      if (pending.current.has(id)) return;
      const target = done
        ? (columns.find(
            (c) => !c.isFinal && c.slug === previous.current.get(id),
          ) ?? columns.find((c) => !c.isFinal))
        : columns.find((c) => c.isFinal);
      if (!target) return;
      pending.current.add(id);
      setOptimistic((current) => new Map(current).set(id, target.slug));
      try {
        await updateTaskStatus({ id, projectId, status: target.slug });
        if (!done) previous.current.set(id, status);
        else previous.current.delete(id);
      } catch {
        toast.error(t("tasks:popover.status.updateError"));
      } finally {
        pending.current.delete(id);
        setOptimistic((current) => {
          const next = new Map(current);
          next.delete(id);
          return next;
        });
      }
    },
    [columns, projectId, t, updateTaskStatus],
  );
  return useMemo(
    () => ({ optimisticStatusById, toggle }),
    [optimisticStatusById, toggle],
  );
}
