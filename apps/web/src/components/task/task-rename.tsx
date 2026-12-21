import { useTranslation } from "react-i18next";
import { useUpdateTaskTitle } from "@/hooks/mutations/task/use-update-task-title";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";
import { InlineTitleEditor } from "./inline-title-editor";

export function TaskRename({ task, close }: { task: Task; close: () => void }) {
  const { mutateAsync } = useUpdateTaskTitle();
  const { t } = useTranslation();
  return (
    <InlineTitleEditor
      initialTitle={task.title}
      onCancel={close}
      onSave={(title) => {
        close();
        void mutateAsync({ ...task, title }).catch(() =>
          toast.error(t("tasks:inline.renameError")),
        );
      }}
    />
  );
}
