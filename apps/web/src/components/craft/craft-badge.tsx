import { Lightbulb } from "lucide-react";
import { Bar } from "./controls";
import { useTranslation } from "react-i18next";
import { useGetWorkspaceCraft } from "@/hooks/use-craft";
import { met } from "./model";
export function CraftBadge({
  workspaceId,
  taskId,
}: {
  workspaceId: string;
  taskId: string;
}) {
  const { t } = useTranslation();
  const { data } = useGetWorkspaceCraft(workspaceId);
  const craft = data?.items.find((i) => i.id === taskId)?.craft;
  if (!craft) return null;
  if (craft.kind === "idea")
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-1 text-xs text-amber-600">
        <Lightbulb size={12} /> {t("tasks:craft.idea")}
      </span>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] tabular-nums">
      {t(`tasks:craft.${craft.dormant ? "dormant" : craft.stage}`)} · v
      {craft.version}
      <Bar value={craft.progress} className="h-1 w-10" />
      {craft.progress}%{" "}
      {!!craft.quantMetrics.length && (
        <span>
          {t("tasks:craft.metrics")} {craft.quantMetrics.filter(met).length}/
          {craft.quantMetrics.length}
        </span>
      )}
    </span>
  );
}
