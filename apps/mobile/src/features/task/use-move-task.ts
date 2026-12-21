import { useTranslation } from "react-i18next";
import { useToast } from "@/components/toast";
import { api } from "@/lib/api/endpoints";
import { useAction } from "@/lib/query";

export function useMoveTask() {
  const { run } = useAction();
  const { t } = useTranslation(["mobile"]);
  const toast = useToast();
  return (id: string, projectId: string) =>
    run(async () => {
      const result = await api.moveTask(id, projectId, undefined, true);
      const count = result.movedSubtaskCount ?? 0;
      toast.show(
        count > 0
          ? t("mobile:taskDetail.menu.movedWithChildren", { count })
          : t("mobile:taskDetail.menu.moved"),
        "success",
      );
    });
}
