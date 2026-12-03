import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { toast } from "@/lib/toast";

export function useQuickCompleteTask(tasks?: AssignedTask[]) {
  const { t } = useTranslation();
  const { mutateAsync: updateTaskStatus } = useUpdateTaskStatus();
  const inFlightRef = useRef<Set<string>>(new Set());
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<string>>(
    () => new Set(),
  );

  // Drop settled IDs once the refreshed list no longer includes them so a
  // completed row stays disabled until the server refetch removes it.
  useEffect(() => {
    if (!tasks) return;
    const activeIds = new Set(tasks.map((task) => task.id));
    setPendingTaskIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (activeIds.has(id) || inFlightRef.current.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [tasks]);

  const completeTask = useCallback(
    async (task: AssignedTask) => {
      if (!task.doneStatus) return;
      if (inFlightRef.current.has(task.id)) return;

      inFlightRef.current.add(task.id);
      setPendingTaskIds((prev) => {
        if (prev.has(task.id)) return prev;
        const next = new Set(prev);
        next.add(task.id);
        return next;
      });

      const doneStatus = task.doneStatus;
      try {
        await updateTaskStatus({
          id: task.id,
          projectId: task.projectId,
          status: doneStatus,
        });

        if (task.hasRecurrence) {
          toast.success(
            t("workspace:home.upNext.completedRecurring", {
              title: task.title,
              defaultValue: "已完成「{{title}}」（已自动生成下一期重复任务）",
            }),
          );
        } else {
          toast.success(
            t("workspace:home.upNext.completed", {
              title: task.title,
              defaultValue: "已完成「{{title}}」",
            }),
            {
              action: {
                label: t("workspace:home.upNext.undo", {
                  defaultValue: "撤销",
                }),
                onClick: () => {
                  void updateTaskStatus({
                    id: task.id,
                    projectId: task.projectId,
                    status: task.status,
                  })
                    .then(() => {
                      setPendingTaskIds((prev) => {
                        if (!prev.has(task.id)) return prev;
                        const next = new Set(prev);
                        next.delete(task.id);
                        return next;
                      });
                    })
                    .catch(() => {
                      toast.error(
                        t("workspace:home.upNext.undoError", {
                          defaultValue: "撤销失败，请重试",
                        }),
                      );
                    });
                },
              },
            },
          );
        }
      } catch {
        setPendingTaskIds((prev) => {
          if (!prev.has(task.id)) return prev;
          const next = new Set(prev);
          next.delete(task.id);
          return next;
        });
        toast.error(
          t("workspace:home.upNext.completeError", {
            defaultValue: "更新任务状态失败",
          }),
        );
      } finally {
        inFlightRef.current.delete(task.id);
      }
    },
    [t, updateTaskStatus],
  );

  return {
    completeTask,
    completingTaskIds: pendingTaskIds,
  };
}
