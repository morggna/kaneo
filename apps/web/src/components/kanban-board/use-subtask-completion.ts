import { useEffect, useCallback, useMemo, useRef, useState } from "react";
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
  const previous = useRef(new Map<string, string>());
  const pending = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState(new Set<string>());
  const release = useCallback((id: string) => {
    if (pending.current.delete(id)) setPendingIds(new Set(pending.current));
  }, []);
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();
  const [optimisticStatusById, setOptimistic] = useState(
    new Map<string, string>(),
  );
  const changes = useRef(new Map<string, { from: string; timer: number }>());
  const clear = useCallback((id: string) => {
    const change = changes.current.get(id);
    if (!change) return;
    window.clearTimeout(change.timer);
    changes.current.delete(id);
    setOptimistic((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }, []);
  useEffect(() => {
    const active = changes.current;
    return () => {
      for (const change of active.values()) window.clearTimeout(change.timer);
      active.clear();
    };
  }, []);
  useEffect(() => {
    if (!changes.current.size) return;
    for (const column of columns) {
      for (const task of column.tasks) {
        const change = changes.current.get(task.id);
        if (change && change.from !== task.status) clear(task.id);
      }
    }
  }, [columns, clear]);
  const toggle = useCallback(
    async (task: Task, done: boolean, restorePrevious = true) => {
      const { id, status } = task;
      if (pending.current.has(id)) return;
      const target = done
        ? (columns.find(
            (c) =>
              restorePrevious &&
              !c.isFinal &&
              c.slug === previous.current.get(id),
          ) ?? columns.find((c) => !c.isFinal))
        : columns.find((c) => c.isFinal);
      if (!target) return;
      pending.current.add(id);
      setPendingIds(new Set(pending.current));
      clear(id);
      const change = {
        from: status,
        timer: window.setTimeout(() => clear(id), 8000),
      };
      changes.current.set(id, change);
      setOptimistic((current) => new Map(current).set(id, target.slug));
      let saved = false;
      try {
        await updateTaskStatus({
          id,
          projectId,
          status: target.slug,
          onSaved: () => {
            saved = true;
            if (!done) previous.current.set(id, status);
            else previous.current.delete(id);
            release(id);
          },
        });
      } catch {
        if (!saved) {
          release(id);
          toast.error(t("tasks:popover.status.updateError"));
        }
      } finally {
        // A newer toggle can start while this request's refresh is pending.
        if (changes.current.get(id) === change) clear(id);
      }
    },
    [columns, projectId, t, updateTaskStatus, release, clear],
  );
  return useMemo(
    () => ({ optimisticStatusById, pendingIds, toggle }),
    [optimisticStatusById, pendingIds, toggle],
  );
}
