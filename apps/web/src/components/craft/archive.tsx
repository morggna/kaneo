import { useTranslation } from "react-i18next";
import type { Overview, Item } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { toast } from "@/lib/toast";
import { active, field } from "./model";
export function Archive({
  data,
  workspaceId,
  editable,
}: {
  data: Overview;
  workspaceId: string;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const save = useSaveCraft(workspaceId);
  const link = useCreateTaskRelation();
  async function reuse(item: Item, targetId: string, text: string) {
    const target = data.items.find((i) => i.id === targetId);
    if (!target?.craft || !text.trim()) return;
    // Respect Zod's UTF-16 limit without splitting an emoji between materials.
    const parts: string[] = [];
    let part = "";
    for (const char of text) {
      if (part.length + char.length > 500) {
        parts.push(part);
        part = "";
      }
      part += char;
    }
    if (part) parts.push(part);
    const materials = [
      ...target.craft.materials,
      ...parts.map((part) => ({
        id: crypto.randomUUID(),
        text: part,
        sourceTaskId: item.id,
      })),
    ];
    if (materials.length > 100) {
      toast.error(t("tasks:craft.limit"));
      return;
    }
    try {
      if (
        !data.relations.some(
          (e) =>
            e.relationType === "reuses" &&
            [e.sourceTaskId, e.targetTaskId].includes(item.id) &&
            [e.sourceTaskId, e.targetTaskId].includes(targetId),
        )
      )
        await link.mutateAsync({
          sourceTaskId: targetId,
          targetTaskId: item.id,
          relationType: "reuses",
        });
      await save.mutateAsync({
        taskId: targetId,
        craft: { ...target.craft, materials },
      });
      toast.success(t("tasks:craft.saved"));
    } catch {
      toast.error(t("tasks:craft.error"));
    }
  }
  const records = data.items
    .flatMap((item) =>
      item.craft?.kind === "matter"
        ? item.craft.precipitations.map((record) => ({ item, record }))
        : [],
    )
    .sort((a, b) => b.record.archivedAt.localeCompare(a.record.archivedAt));
  if (!records.length) return <p>{t("tasks:craft.noData")}</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {records.map(({ item, record: r }) => (
        <article
          key={`${item.id}-${r.id}`}
          className="space-y-3 rounded-xl border p-5"
        >
          <h3 className="font-semibold">
            {item.title} · v{r.version}{" "}
            <small>{r.archivedAt.slice(0, 10)}</small>
          </h3>
          <h4>{t("tasks:craft.summary")}</h4>
          <p className="whitespace-pre-wrap break-all text-sm">
            {r.quantSummary}
          </p>
          <h4>{t("tasks:craft.takeaway")}</h4>
          <p className="whitespace-pre-wrap break-all text-sm">
            {r.methodTakeaway}
          </p>
          {r.nextHint && <p>{r.nextHint}</p>}
          {editable && (
            <select
              className={`${field} max-w-full`}
              disabled={
                save.isPending || link.isPending || !r.methodTakeaway.trim()
              }
              value=""
              aria-label={t("tasks:craft.reuse")}
              onChange={(e) =>
                void reuse(item, e.target.value, r.methodTakeaway)
              }
            >
              <option value="" disabled>
                {t("tasks:craft.reuse")}
              </option>
              {data.items
                .filter((i) => active(i) && i.id !== item.id)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    [{i.projectSlug} · {i.projectName}] {i.title}
                  </option>
                ))}
            </select>
          )}
        </article>
      ))}
    </div>
  );
}
