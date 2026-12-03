import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useToast } from "@/components/toast";
import { userMessage } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import type { AssignedTask } from "@/lib/api/types";

/**
 * One-tap task completion aligned with the customized web Home Today view:
 * - Only enabled when `task.doneStatus` is present (never guesses a `"done"` slug).
 * - Deduplicates in-flight taps and clears optimistic checked state once the active
 *   assigned-task query refreshes so tasks reopened on another client are never stuck.
 * - For recurring tasks (`hasRecurrence: true`), suppresses Undo because reverting the
 *   status does not roll back server-side recurrence handling.
 * - For regular tasks, offers an inline Undo action in the toast.
 */
export function useQuickComplete() {
  const { t } = useTranslation(["mobile"]);
  const client = useQueryClient();
  const toast = useToast();
  const pendingRef = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [completedIds, setCompletedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const clearCompleted = useCallback((taskId: string) => {
    setCompletedIds((prev) => {
      if (!prev.has(taskId)) return prev;
      const next = new Set(prev);
      next.delete(taskId);
      return next;
    });
  }, []);

  const complete = useCallback(
    async (task: AssignedTask) => {
      const doneStatus = task.doneStatus;
      if (!doneStatus) return;
      if (pendingRef.current.has(task.id)) return;

      pendingRef.current.add(task.id);
      setPendingIds(new Set(pendingRef.current));
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        () => {},
      );

      const previousStatus = task.status;
      try {
        await api.updateStatus(task.id, doneStatus);
        setCompletedIds((prev) => {
          const next = new Set(prev);
          next.add(task.id);
          return next;
        });

        await client.refetchQueries({
          queryKey: ["assigned"],
          type: "active",
        });
        clearCompleted(task.id);
        void client.invalidateQueries();

        if (task.hasRecurrence) {
          toast.show(t("mobile:quickComplete.recurringDone"), "success");
        } else {
          toast.show(t("mobile:quickComplete.done"), "success", {
            label: t("mobile:quickComplete.undo"),
            onPress: () => {
              void (async () => {
                try {
                  await api.updateStatus(task.id, previousStatus);
                  clearCompleted(task.id);
                  await client.invalidateQueries();
                } catch (e) {
                  toast.show(userMessage(e), "error");
                }
              })();
            },
          });
        }
      } catch (e) {
        clearCompleted(task.id);
        toast.show(userMessage(e), "error");
      } finally {
        pendingRef.current.delete(task.id);
        setPendingIds(new Set(pendingRef.current));
      }
    },
    [clearCompleted, client, t, toast],
  );

  return {
    complete,
    isCompleting: (taskId: string) => pendingIds.has(taskId),
    isCompleted: (taskId: string) => completedIds.has(taskId),
  };
}
