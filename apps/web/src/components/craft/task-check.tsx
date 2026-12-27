import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import type { Item } from "@/fetchers/craft";
import { toast } from "@/lib/toast";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";
export function TaskCheck({
  item,
}: {
  item: Pick<Item, "title" | "status" | "id" | "projectId" | "doneStatus"> &
    Partial<Pick<Item, "isCompleted" | "firstOpenStatus">>;
}) {
  const { t } = useTranslation();
  const mutation = useUpdateTaskStatus();
  const [preview, set] = useState<boolean>();
  const status = item.isCompleted ? item.firstOpenStatus : item.doneStatus;
  return (
    <CompletionCheckbox
      label={item.title}
      checked={preview ?? item.isCompleted ?? false}
      disabled={!status || mutation.isPending || item.status === "archived"}
      onToggle={() => {
        if (!status) return;
        set(!item.isCompleted);
        mutation.mutate(
          { status, id: item.id, projectId: item.projectId },
          {
            onError: () => toast.error(t("tasks:craft.error")),
            onSettled: () => set(undefined),
          },
        );
      }}
    />
  );
}
