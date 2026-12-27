import { useTranslation } from "react-i18next";
import { useState, useRef, useEffect } from "react";
import { useReducedMotion } from "motion/react";
import {
  CompletionBurst,
  CompletionCheckbox,
} from "@/components/task-chips/completion-checkbox";
import type { Craft, Item } from "@/fetchers/craft";
import { useSaveCraft, useTaskCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useGetProject from "@/hooks/queries/project/use-get-project";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { playCompleteSound } from "@/lib/completion-sound";
import { toast } from "@/lib/toast";
import { action, field, primary, stages } from "./model";
import { Composer } from "./composer";
import { AiAction } from "./ai-action";
import { MetricEditor } from "./metric-editor";
export function TaskCraftPanel({
  task,
  workspaceId,
}: {
  task: Pick<Item, "id" | "projectId" | "title" | "number" | "status">;
  workspaceId: string;
}) {
  const { t } = useTranslation();
  const { canUpdateTasks } = useWorkspacePermission();
  const { data: project } = useGetProject({ id: task.projectId, workspaceId });
  const { data, isError } = useTaskCraft(task.id);
  const save = useSaveCraft(workspaceId, task.id);
  const status = useUpdateTaskStatus();
  const [draft, setDraft] = useState<Craft>();
  const reduced = useReducedMotion();
  const [burst, setBurst] = useState<{ id: number; x: number; y: number }>();
  const timer = useRef<number | undefined>(undefined);
  const flush = useRef<(() => void) | undefined>(undefined);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      flush.current?.();
    },
    [],
  );
  useEffect(() => {
    if (!burst) return;
    const id = window.setTimeout(() => setBurst(undefined), 720);
    return () => window.clearTimeout(id);
  }, [burst]);
  function celebrate(node: HTMLElement) {
    playCompleteSound();
    if (!reduced) {
      const r = node.getBoundingClientRect();
      setBurst({
        id: Date.now(),
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      });
    }
  }
  const c = draft ?? data?.craft;
  const editable = canUpdateTasks() && task.status !== "archived";
  const ai = project && (
    <AiAction
      task={{ ...task, projectSlug: project.slug, craft: c ?? null }}
      workspaceId={workspaceId}
    />
  );
  function write(next: Craft, delay = 0, after?: () => void) {
    setDraft(next);
    window.clearTimeout(timer.current);
    const submit = () => {
      flush.current = undefined;
      save.mutate(
        { taskId: task.id, craft: next },
        {
          onSuccess: () => {
            setDraft((current) => (current === next ? undefined : current));
            after?.();
          },
        },
      );
    };
    if (delay) {
      flush.current = submit;
      timer.current = window.setTimeout(submit, delay);
    } else submit();
  }
  if (isError) return <p role="alert">{t("tasks:craft.error")}</p>;
  if (!data) return null;
  if (!c || c.kind !== "matter")
    return editable ? (
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{t(c ? "tasks:craft.idea" : "tasks:craft.task")}</span>
        <button
          type="button"
          className={action}
          disabled={save.isPending}
          onClick={() =>
            save.mutate({ taskId: task.id, craft: { ...c, kind: "matter" } })
          }
        >
          {t("tasks:craft.upgrade")}
        </button>
        {ai}
        {save.isError && t("tasks:craft.error")}
      </div>
    ) : null;
  const change = (patch: Partial<Craft>, delay = 0) =>
    write({ ...c, ...patch }, delay);
  const nextRound = {
    version: c.version + 1,
    progress: 0,
    stage: "principle" as const,
    dormant: false,
  };
  return (
    <details open className="mb-4 rounded-2xl border bg-muted/20 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t("tasks:craft.title")} · v{c.version} · {c.progress}%
      </summary>
      <div className="my-3 flex flex-wrap items-center gap-3">
        {ai}
        <span className="ml-auto text-xs text-muted-foreground">
          {save.isError ? (
            <button type="button" onClick={() => write(c)}>
              {t("tasks:craft.retry")}
            </button>
          ) : (
            t(draft ? "tasks:craft.saving" : "tasks:craft.saved")
          )}
        </span>
      </div>
      <fieldset
        className="min-w-0 space-y-4 [&_h4]:mb-2 [&_h4]:font-medium"
        disabled={!editable}
      >
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
          {stages.map((stage, i) => (
            <button
              className="rounded-md bg-muted px-1 py-2 text-xs aria-pressed:bg-emerald-600 aria-pressed:text-white"
              aria-pressed={c.stage === stage}
              type="button"
              key={stage}
              onClick={() => change({ stage })}
            >
              0{i + 1} {t(`tasks:craft.${stage}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="min-w-24 flex-1 accent-emerald-600"
            aria-label={t("tasks:craft.progress")}
            type="range"
            value={c.progress}
            onChange={(e) => change({ progress: Number(e.target.value) }, 300)}
          />
          {c.progress}%
          <button
            type="button"
            className={action}
            disabled={c.version >= 999}
            onClick={() => change(nextRound)}
          >
            {t("tasks:craft.next")} v{c.version + 1}
          </button>
          <button
            type="button"
            className={action}
            onClick={() => change({ dormant: !c.dormant })}
          >
            {t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
          </button>
        </div>
        {c.dormant && (
          <input
            className={`${field} w-full`}
            maxLength={300}
            placeholder={t("tasks:craft.reason")}
            value={c.dormantReason}
            onChange={(e) => change({ dormantReason: e.target.value }, 450)}
          />
        )}
        <label className="block">
          01 · {t("tasks:craft.method")}
          <textarea
            className={`${field} mt-2 w-full`}
            rows={4}
            maxLength={4000}
            value={c.methodology}
            onChange={(e) => change({ methodology: e.target.value }, 450)}
          />
        </label>
        {(["materials", "discoveries", "qualCriteria"] as const).map((key) => {
          const label = t(
            key === "materials"
              ? "tasks:craft.pool"
              : key === "discoveries"
                ? "tasks:craft.notes"
                : "tasks:craft.criterion",
          );
          return (
            <section key={key} className="space-y-2">
              {key === "discoveries" && (
                <p className="mb-4 text-muted-foreground">
                  03 · {t("tasks:craft.steps")}
                </p>
              )}
              {key === "qualCriteria" && (
                <MetricEditor
                  metrics={c.quantMetrics}
                  change={(quantMetrics) => change({ quantMetrics })}
                  celebrate={celebrate}
                />
              )}
              <h4>
                {key === "materials"
                  ? "02"
                  : key === "discoveries"
                    ? "04"
                    : "05"}{" "}
                · {label}
              </h4>
              {c[key].map((row, i) => (
                <div key={row.id} className="flex items-center gap-2">
                  {"done" in row && (
                    <CompletionCheckbox
                      checked={row.done}
                      label={row.text}
                      onToggle={() =>
                        change({
                          qualCriteria: c.qualCriteria.map((r, j) =>
                            i === j ? { ...r, done: !r.done } : r,
                          ),
                        })
                      }
                    />
                  )}{" "}
                  {"version" in row && (
                    <small>
                      v{row.version} · {row.date}
                    </small>
                  )}
                  {"sourceTaskId" in row && row.sourceTaskId && (
                    <small>{t("tasks:craft.source")}</small>
                  )}
                  <span className="flex-1 break-all">{row.text}</span>
                  <button
                    type="button"
                    aria-label={t("common:actions.remove")}
                    onClick={() =>
                      change({ [key]: c[key].filter((_, j) => i !== j) })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              <Composer
                label={label}
                max={
                  { materials: 500, discoveries: 1000, qualCriteria: 300 }[key]
                }
                disabled={
                  c[key].length >=
                  { materials: 100, discoveries: 200, qualCriteria: 30 }[key]
                }
                onAdd={(text) => {
                  const row = { id: crypto.randomUUID(), text };
                  change({
                    [key]: [
                      ...c[key],
                      key === "discoveries"
                        ? {
                            ...row,
                            version: c.version,
                            date: new Date().toISOString().slice(0, 10),
                          }
                        : key === "qualCriteria"
                          ? { ...row, done: false }
                          : row,
                    ],
                  });
                }}
              />
            </section>
          );
        })}
        <details>
          <summary className="cursor-pointer font-medium">
            06 · {t("tasks:craft.snapshot")}
          </summary>
          <form
            className="mt-3 grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = new FormData(form);
              const mode = values.get("mode");
              const record = {
                id: crypto.randomUUID(),
                archivedAt: new Date().toISOString(),
                version: c.version,
                quantSummary: String(values.get("summary")),
                methodTakeaway: String(values.get("takeaway")).trim(),
                nextHint: String(values.get("hint")),
              };
              if (!record.methodTakeaway) return;
              write(
                {
                  ...c,
                  stage: "precipitate",
                  ...(mode === "restart" ? nextRound : {}),
                  precipitations: [...c.precipitations, record],
                },
                0,
                () => {
                  celebrate(form);
                  form.reset();
                  if (mode === "archiveTask")
                    status.mutate(
                      {
                        id: task.id,
                        projectId: task.projectId,
                        status: "archived",
                      },
                      { onError: () => toast.error(t("tasks:craft.error")) },
                    );
                },
              );
            }}
          >
            <textarea
              className={field}
              name="summary"
              aria-label={t("tasks:craft.summary")}
              maxLength={1000}
              defaultValue={c.quantMetrics
                .map((m) => `${m.label}: ${m.current}/${m.target} ${m.unit}`)
                .join(" · ")
                .slice(0, 1000)}
            />
            <textarea
              className={field}
              required
              name="takeaway"
              maxLength={2000}
              placeholder={t("tasks:craft.takeaway")}
            />
            <input
              className={field}
              name="hint"
              maxLength={500}
              placeholder={t("tasks:craft.hint")}
            />
            <select className={field} name="mode">
              {(["keep", "restart", "archiveTask"] as const).map((k) => (
                <option
                  disabled={k === "restart" && c.version === 999}
                  key={k}
                  value={k}
                >
                  {t(`tasks:craft.${k}`)}
                </option>
              ))}
            </select>
            <button
              className={primary}
              disabled={save.isPending || c.precipitations.length >= 50}
              type="submit"
            >
              {t("tasks:craft.save")} v{c.version}
            </button>
          </form>
        </details>
      </fieldset>
      {burst && <CompletionBurst burst={burst} />}
    </details>
  );
}
