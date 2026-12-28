import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { SectionHeader } from "./section-header";
import CircularProgress from "../ui/circular-progress";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";
import {
  Pause,
  Play,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  AlertTriangle,
  Repeat2,
  Lock,
} from "lucide-react";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { useState } from "react";
import { getTaskCraft, type Item, type Overview } from "@/fetchers/craft";
import { toast } from "@/lib/toast";
import { active, met, ratio } from "../craft/model";
import { TaskCheck } from "../craft/task-check";
import { MetricEditor } from "../craft/metric-editor";
import { useCelebration } from "../craft/use-celebration";
import { Button } from "../ui/button";

function Whisper({
  item,
  data,
  workspaceId,
}: {
  workspaceId: string;
  item: Item;
  data: Overview;
}) {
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
    const Icon =
      edge.relationType === "blocks"
        ? Lock
        : edge.relationType === "reuses"
          ? Repeat2
          : edge.relationType === "hinders"
            ? AlertTriangle
            : ArrowUpRight;
    return (
      <Link
        to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
        params={{ workspaceId, projectId: peer.projectId, taskId: peer.id }}
        className="flex items-center gap-1.5 truncate text-xs text-muted-foreground hover:text-foreground"
      >
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">
          {label} {peer.title}
        </span>
      </Link>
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
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  async function change(
    id: string,
    edit:
      | { prepId: string }
      | { dormant: boolean }
      | { metricId: string; node: HTMLElement },
  ) {
    if (busy || !editable) return;
    setBusy(true);
    try {
      const { craft } = await getTaskCraft(id);
      if (craft?.kind !== "matter") throw new Error("Plan changed");
      if ("dormant" in edit) {
        await save.mutateAsync({
          taskId: id,
          craft: { ...craft, dormant: edit.dormant },
        });
        return;
      }
      if ("prepId" in edit) {
        const row = craft.materials.find((m) => m.id === edit.prepId);
        if (!row) throw new Error("Preparation removed");
        if (!row.done)
          await save.mutateAsync({
            taskId: id,
            craft: {
              ...craft,
              materials: craft.materials.map((m) =>
                m === row ? { ...m, done: true } : m,
              ),
            },
          });
        return;
      }
      const metric = craft.quantMetrics.find((m) => m.id === edit.metricId);
      if (!metric) throw new Error("Goal removed");
      const next = {
        ...metric,
        current: Number((metric.current + metric.step).toPrecision(14)),
      };
      if (!Number.isFinite(next.current)) throw new Error("Invalid progress");
      await save.mutateAsync({
        taskId: id,
        craft: {
          ...craft,
          quantMetrics: craft.quantMetrics.map((m) =>
            m === metric ? next : m,
          ),
        },
      });
      if (!met(metric) && met(next)) celebrate(edit.node);
    } catch {
      toast.error(t("tasks:craft.error"));
    } finally {
      setBusy(false);
    }
  }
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
    const n = item.subtaskCounts;
    const prepDone = c.materials.filter((m) => m.done).length;
    const firstPrep = c.materials.find((m) => !m.done);
    const parts: number[] = [];
    if (c.materials.length) parts.push(prepDone / c.materials.length);
    if (n.total) parts.push(n.completed / n.total);
    if (c.quantMetrics.length)
      parts.push(
        c.quantMetrics.reduce((sum, m) => sum + ratio(m), 0) /
          100 /
          c.quantMetrics.length,
      );
    if (c.qualCriteria.length)
      parts.push(
        c.qualCriteria.filter((q) => q.done).length / c.qualCriteria.length,
      );
    const pct = Math.min(
      100,
      Math.max(
        0,
        Math.round(
          parts.length
            ? (100 * parts.reduce((a, b) => a + b, 0)) / parts.length
            : c.progress,
        ),
      ),
    );
    const title = (
      <Link
        className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-foreground hover:underline"
        to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
        params={{ workspaceId, projectId: item.projectId, taskId: item.id }}
      >
        {item.title}
      </Link>
    );
    const toggle = editable && (
      <Button
        size="xs"
        variant="ghost"
        disabled={busy}
        className={
          c.dormant
            ? ""
            : "ml-auto text-muted-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        }
        onClick={() => void change(item.id, { dormant: !c.dormant })}
      >
        {c.dormant ? <Play /> : <Pause />}
        {t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
      </Button>
    );
    if (c.dormant)
      return (
        <article
          key={item.id}
          className="flex items-start justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-3.5"
        >
          <div className="min-w-0">
            {title}
            <p className="mt-1 break-words text-xs text-muted-foreground">
              {c.dormantReason}
            </p>
          </div>
          {toggle}
        </article>
      );
    const action =
      firstPrep?.text ?? item.nextStep?.title ?? c.qualCriteria[0]?.text;
    return (
      <article
        key={item.id}
        className="group flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/20"
      >
        <header className="flex items-start gap-2">
          {title}
          <span className="rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            v{c.version}
          </span>
          {toggle}
        </header>
        <div className="flex items-center gap-2.5">
          <div
            role="progressbar"
            aria-label={item.title}
            aria-valuenow={pct}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={`h-full rounded-full transition-[width] ${pct === 100 ? "bg-emerald-600" : "bg-foreground/80"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {pct}%
          </span>
        </div>
        {(!!c.materials.length || !!n.total) && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                [t("tasks:craft.materials"), prepDone, c.materials.length],
                [t("tasks:craft.route"), n.completed, n.total],
              ] as const
            ).map(
              ([label, done, total]) =>
                total > 0 && (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs tabular-nums ${done === total ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted/60 text-muted-foreground"}`}
                  >
                    <CircularProgress
                      completed={done}
                      total={total}
                      size={14}
                    />
                    {label} {done}/{total}
                  </span>
                ),
            )}
          </div>
        )}
        {!!c.quantMetrics.length && (
          <fieldset className="min-w-0" disabled={!editable || busy}>
            <MetricEditor
              metrics={c.quantMetrics.slice(0, 2)}
              onIncrement={(metricId, node) =>
                void change(item.id, { metricId, node })
              }
            />
          </fieldset>
        )}
        {action && (
          <div className="mt-auto flex items-center gap-2.5 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-sm">
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${firstPrep ? "bg-amber-500/12 text-amber-700 dark:text-amber-400" : item.nextStep ? "bg-primary/10 text-primary" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"}`}
            >
              {t(
                firstPrep
                  ? "tasks:craft.pool"
                  : item.nextStep
                    ? "tasks:craft.nextStep"
                    : "tasks:craft.reviewGoal",
              )}
            </span>
            {firstPrep ? (
              <CompletionCheckbox
                checked={false}
                disabled={!editable || busy}
                label={firstPrep.text}
                onToggle={() => void change(item.id, { prepId: firstPrep.id })}
              />
            ) : (
              editable &&
              item.nextStep && (
                <TaskCheck key={item.nextStep.id} item={item.nextStep} />
              )
            )}
            <span className="truncate" title={action}>
              {action}
            </span>
          </div>
        )}
        <Whisper workspaceId={workspaceId} item={item} data={data} />
      </article>
    );
  }
  return (
    <section className="space-y-3">
      <SectionHeader
        title={t("tasks:craft.matters")}
        detail={String(pending.length)}
        action={
          <Link
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            to="/dashboard/workspace/$workspaceId/craft"
            params={{ workspaceId }}
            search={{ view: "ideas" }}
          >
            {t("tasks:craft.ideas")}
            <ArrowUpRight size={14} />
          </Link>
        }
      />
      <div className="grid gap-3.5 sm:grid-cols-2">{pending.map(card)}</div>
      {!!rest.length && (
        <>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="flex w-full items-center justify-between rounded-md py-1 text-[13px] font-medium text-muted-foreground hover:text-foreground"
          >
            {t("tasks:craft.dormant")} ({rest.length})
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          {expanded && (
            <div className="grid gap-3 sm:grid-cols-2">{rest.map(card)}</div>
          )}
        </>
      )}
      {burst}
    </section>
  );
}
