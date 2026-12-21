import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import useCreateTask from "./use-create-task";
import useCreateTaskRelation from "../task-relation/use-create-task-relation";

export type SubtaskParent = {
  parentTaskId: string;
  projectId: string;
  parentStatus: string;
  columns: readonly { slug?: string | null; isFinal?: boolean | null }[];
};

export function useCreateSubtasks() {
  const { t } = useTranslation();
  const { mutateAsync: createTask } = useCreateTask();
  const { mutateAsync: createRelation } = useCreateTaskRelation();
  const queue = useRef(Promise.resolve());
  // Serialize rapid Enter presses as well as pasted lines. The two mutations
  // refresh the board and both endpoints, including inactive relation caches.
  return ({
    parentTaskId,
    projectId,
    parentStatus,
    columns,
    titles,
  }: SubtaskParent & { titles: string[] }) => {
    const status =
      parentStatus === "planned"
        ? "planned"
        : columns.find((c) => !c.isFinal)?.slug;
    queue.current = queue.current.then(async () => {
      let count = 0;
      let unlinked = false;
      try {
        if (!status) throw new Error("Missing initial column");
        for (const title of titles) {
          const created = await createTask({
            title,
            description: "",
            projectId,
            status,
            priority: "no-priority",
          });
          unlinked = true;
          await createRelation({
            sourceTaskId: parentTaskId,
            targetTaskId: created.id,
            relationType: "subtask",
          });
          unlinked = false;
          count++;
        }
        if (titles.length > 1)
          toast.success(t("tasks:inline.created", { count }));
      } catch {
        toast.error(
          unlinked
            ? t("tasks:inline.linkError", { count })
            : t("tasks:inline.createError", { count }),
        );
      }
    });
    return queue.current;
  };
}
