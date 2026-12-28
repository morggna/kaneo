import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { inboxOf } from "./model";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Picker } from "./controls";
import { Badge } from "@/components/ui/badge";
import { Target, BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Overview, Item } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { toast } from "@/lib/toast";
import { active } from "./model";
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
  const [targets, setTargets] = useState<Record<string, string>>({});
  const save = useSaveCraft(workspaceId);
  const { canCreateTasks } = useWorkspacePermission();
  const create = useCreateTask();
  const inbox = inboxOf(data);
  async function start(item: Item, methodology: string) {
    if (!inbox || !canCreateTasks() || !editable) return;
    let created = false;
    try {
      const next = await create.mutateAsync({
        projectId: inbox.id,
        status: inbox.firstOpenStatus ?? "planned",
        description: "",
        title: item.title,
        priority: "no-priority",
      });
      created = true;
      await save.mutateAsync({
        taskId: next.id,
        craft: {
          kind: "matter",
          methodology,
          materials:
            item.craft?.materials.map(({ text, sourceTaskId }) => ({
              id: crypto.randomUUID(),
              text,
              sourceTaskId,
              done: false,
            })) ?? [],
        },
      });
      toast.success(t("tasks:craft.saved"));
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  }
  const link = useCreateTaskRelation();
  async function reuse(item: Item, targetId: string, text: string) {
    const target = data.items.find((i) => i.id === targetId);
    if (
      !target?.craft ||
      !active(target) ||
      target.id === item.id ||
      !text.trim()
    )
      return;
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
        done: false,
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
            e.targetTaskId === item.id &&
            e.sourceTaskId === targetId,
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
    <div className="grid gap-3.5 sm:grid-cols-2">
      {records.map(({ item, record: r }) => {
        const key = `${item.id}-${r.id}`;
        const options = data.items
          .filter((i) => active(i) && i.id !== item.id)
          .map((i) => ({
            value: i.id,
            label: `[${i.projectSlug} · ${i.projectName}] ${i.title}`,
          }));
        const target =
          options.find((o) => o.value === targets[key])?.value ?? "";
        const busy =
          create.isPending ||
          save.isPending ||
          link.isPending ||
          !r.methodTakeaway.trim();
        return (
          <article
            key={key}
            className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-5 text-sm"
          >
            <header className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">v{r.version}</Badge>
              <h3 className="break-words font-semibold">{item.title}</h3>
              <time className="ml-auto text-xs tabular-nums text-muted-foreground">
                {r.archivedAt.slice(0, 10)}
              </time>
              {!!item.craft?.materials.length && (
                <Badge variant="outline">
                  {t("tasks:craft.prepList")} · {item.craft.materials.length}
                </Badge>
              )}
            </header>
            {r.quantSummary && (
              <div className="space-y-1 text-muted-foreground">
                <h4 className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Target size={14} />
                  {t("tasks:craft.summary")}
                </h4>
                <p className="whitespace-pre-wrap break-words tabular-nums">
                  {r.quantSummary}
                </p>
              </div>
            )}
            <blockquote className="space-y-1 border-l-2 border-border pl-3">
              <h4 className="text-xs text-muted-foreground">
                {t("tasks:craft.takeaway")}
              </h4>
              <p className="whitespace-pre-wrap break-words leading-relaxed">
                {r.methodTakeaway}
              </p>
            </blockquote>
            {r.nextHint && (
              <p className="break-words text-xs text-muted-foreground">
                {t("tasks:craft.hint")} · {r.nextHint}
              </p>
            )}
            <footer className="mt-auto space-y-2 border-t border-border/70 pt-3">
              {editable && inbox && canCreateTasks() && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void start(item, r.methodTakeaway)}
                >
                  <BookOpen />
                  {t("tasks:craft.reuseNew")}
                </Button>
              )}
              {editable && options.length > 0 && (
                <div className="flex items-center gap-2">
                  <Picker
                    label={t("tasks:craft.reuse")}
                    value={target}
                    change={(v) =>
                      setTargets((prev) => ({ ...prev, [key]: v }))
                    }
                    options={options}
                    disabled={busy}
                    className="flex-1"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !target}
                    onClick={() => void reuse(item, target, r.methodTakeaway)}
                  >
                    <BookOpen />
                    {t("tasks:craft.inject")}
                  </Button>
                </div>
              )}
            </footer>
          </article>
        );
      })}
    </div>
  );
}
