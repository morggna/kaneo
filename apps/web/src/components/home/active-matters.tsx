import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Pause, Play } from "lucide-react";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import type { Craft, Item, Overview } from "@/fetchers/craft";
import { toast } from "@/lib/toast";
import { active } from "../craft/model";
import { TaskCheck } from "../craft/task-check";
import { MetricEditor } from "../craft/metric-editor";
import { useCelebration } from "../craft/use-celebration";
import { Button } from "../ui/button";

function Whisper({ item, data }: { item: Item; data: Overview }) {
  const { t } = useTranslation();
  for (const edge of data.relations) {
    const out = edge.sourceTaskId === item.id;
    if (!out && edge.targetTaskId !== item.id) continue;
    const peer = data.items.find(
      (i) =>
        i.id === (out ? edge.targetTaskId : edge.sourceTaskId) &&
        i.craft?.kind === "matter" &&
        i.id !== item.id,
    );
    if (!peer || edge.relationType === "subtask") continue;
    const label =
      edge.relationType === "hinders"
        ? t("tasks:craft.conflict")
        : edge.relationType === "blocks"
          ? t(out ? "tasks:craft.blocks" : "tasks:craft.before")
          : edge.relationType === "boosts"
            ? t(out ? "tasks:craft.boost" : "tasks:craft.support")
            : edge.relationType === "reuses"
              ? t(out ? "tasks:craft.uses" : "tasks:craft.usedBy")
              : t("tasks:relations.related");
    return (
      <p className="truncate text-xs text-muted-foreground">
        {label} {peer.title}
      </p>
    );
  }
  return null;
}
export function ActiveMatters({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const { data } = useGetWorkspaceCraft(workspaceId, true);
  const save = useSaveCraft(workspaceId);
  const { canUpdateTasks } = useWorkspacePermission();
  const editable = canUpdateTasks();
  const { celebrate, burst } = useCelebration();
  if (!data) return null;
  const pending = data.items.filter(active),
    rest = data.items.filter(
      (i) =>
        i.craft?.kind === "matter" &&
        i.craft.dormant &&
        !i.isCompleted &&
        i.status !== "archived",
    );
  if (!pending.length && !rest.length) return null;
  function card(item: Item) {
    const c = item.craft;
    if (!c || !data) return null;
    const change = (patch: Partial<Craft>) =>
      save.mutate(
        { taskId: item.id, craft: { ...c, ...patch } },
        { onError: () => toast.error(t("tasks:craft.error")) },
      );
    const n = item.subtaskCounts;
    return (
      <article
        key={item.id}
        className={
          c.dormant
            ? "group py-2"
            : "group space-y-2 rounded-xl border border-border/70 bg-card p-4"
        }
      >
        <header className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Link
            className="break-words text-sm font-medium text-foreground hover:underline"
            to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
            params={{ workspaceId, projectId: item.projectId, taskId: item.id }}
          >
            {item.title}
          </Link>
          <span className="rounded border px-1 font-mono">v{c.version}</span>
          {!!c.materials.length && (
            <span className="rounded-full bg-muted px-2 py-0.5">
              {t("tasks:craft.materials")}{" "}
              {c.materials.filter((m) => m.done).length}/{c.materials.length}
            </span>
          )}
          {n.total > 0 && (
            <span className="rounded-full bg-muted px-2 py-0.5">
              {t("tasks:craft.route")} {n.completed}/{n.total}
            </span>
          )}
          {editable && (
            <Button
              variant="ghost"
              size="xs"
              className={
                c.dormant
                  ? "ml-auto"
                  : "ml-auto sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              }
              disabled={save.isPending}
              onClick={() => change({ dormant: !c.dormant })}
            >
              {c.dormant ? <Play /> : <Pause />}
              {t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
            </Button>
          )}
        </header>
        {c.dormant ? (
          <p className="text-xs text-muted-foreground">{c.dormantReason}</p>
        ) : (
          <>
            {(c.qualCriteria.length > 0 || c.quantMetrics.length > 0) && (
              <fieldset
                disabled={!editable || save.isPending}
                className="flex min-w-0 flex-wrap items-center gap-2"
              >
                <span className="truncate text-sm text-muted-foreground">
                  {c.qualCriteria[0]?.text}
                </span>
                <MetricEditor
                  compact
                  metrics={c.quantMetrics}
                  celebrate={celebrate}
                  change={(quantMetrics) => change({ quantMetrics })}
                />
              </fieldset>
            )}
            {item.nextStep && (
              <div className="flex items-center gap-2 text-sm">
                {editable && (
                  <TaskCheck key={item.nextStep.id} item={item.nextStep} />
                )}
                {item.nextStep.title}
              </div>
            )}
            <Whisper item={item} data={data} />
          </>
        )}
      </article>
    );
  }
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">{t("tasks:craft.matters")}</h2>
      {pending.map(card)}
      {!!rest.length && (
        <details>
          <summary className="cursor-pointer text-sm text-muted-foreground">
            {t("tasks:craft.dormant")} ({rest.length})
          </summary>
          {rest.map(card)}
        </details>
      )}
      {burst}
    </section>
  );
}
