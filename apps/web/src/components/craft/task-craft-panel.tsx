import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  ChevronDown,
  Compass,
  Lightbulb,
  Archive,
  Trash2,
  Pause,
  Play,
  CheckCircle2,
} from "lucide-react";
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
import { met, stages } from "./model";
import { Composer } from "./composer";
import { AiAction } from "./ai-action";
import { VoiceInputButton } from "./voice-input-button";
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
  const [expanded, toggle] = useState(true);
  const [snapshot, setSnapshot] = useState(false);
  const sections = ["basics", "acceptance", "history"] as const;
  const [section, setSection] = useState<(typeof sections)[number]>("basics");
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
      enabled={!!data?.aiEnabled && editable && !draft && !save.isPending}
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
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
        <Lightbulb className="size-4 text-amber-500" />
        <span className="mr-auto">{t("tasks:craft.intro")}</span>
        <Button
          variant="outline"
          size="xs"
          type="button"

          disabled={save.isPending}
          onClick={() =>
            save.mutate({ taskId: task.id, craft: { ...c, kind: "matter" } })
          }
        >
          <Compass />
          {t("tasks:craft.upgrade")}
        </Button>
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
    <section className="mb-4 min-w-0 rounded-2xl border border-border/80 bg-card text-sm shadow-2xs">
      <header className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        <Button
          variant="ghost"
          size="xs"
          type="button"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
          className="gap-2 font-semibold sm:text-sm"
        >
          <ChevronDown className={expanded ? "" : "-rotate-90"} />
          <Compass className="text-teal-600" />
          {t("tasks:craft.title")}
        </Button>
        <Badge variant="secondary">v{c.version}</Badge>
        <Badge variant="success">{c.progress}%</Badge>
        <span role="status" className="ml-auto text-xs text-muted-foreground">
          {save.isError ? (
            <Button
              variant="ghost"
              size="xs"
              type="button"
              onClick={() => write(c)}
            >
              {t("tasks:craft.retry")}
            </Button>
          ) : (
            t(draft ? "tasks:craft.saving" : "tasks:craft.saved")
          )}
        </span>
        {ai}
      </header>
      <div hidden={!expanded} className="border-t border-border/60 p-4">
        <fieldset
          className="min-w-0 space-y-4 [&_h4]:mb-2 [&_h4]:font-medium"
          disabled={!editable}
        >
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
            {stages.map((stage, i) => (
              <Button
                variant="ghost"
                size="xs"
                className={`min-w-0 rounded-full px-1 text-xs aria-pressed:bg-emerald-600 aria-pressed:text-white ${i < stages.indexOf(c.stage) ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted/50 text-muted-foreground"}`}
                aria-pressed={c.stage === stage}
                type="button"
                key={stage}
                onClick={() => change({ stage })}
              >
                0{i + 1} {t(`tasks:craft.${stage}`)}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="h-1.5 min-w-24 flex-1 cursor-pointer rounded-full accent-emerald-600"
              aria-label={t("tasks:craft.progress")}
              type="range"
              value={c.progress}
              onChange={(e) =>
                change({ progress: Number(e.target.value) }, 300)
              }
            />
            <span className="text-xs tabular-nums">{c.progress}%</span>
            <Button
              variant="ghost"
              size="xs"
              type="button"

              disabled={c.version >= 999}
              onClick={() => change(nextRound)}
            >
              {t("tasks:craft.next")} v{c.version + 1}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              type="button"

              onClick={() => change({ dormant: !c.dormant })}
            >
              {c.dormant ? <Play /> : <Pause />}
              {t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
            </Button>
          </div>
          {c.dormant && (
            <Input
              className="border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              aria-label={t("tasks:craft.reason")}
              maxLength={300}
              placeholder={t("tasks:craft.reason")}
              value={c.dormantReason}
              onChange={(e) => change({ dormantReason: e.target.value }, 450)}
            />
          )}
        </fieldset>
        <nav className="my-4 grid grid-cols-3 gap-1 rounded-xl border border-border/60 bg-muted/40 p-1">
          {sections.map((k) => (
            <Button
              variant="ghost"
              size="xs"
              type="button"
              key={k}
              aria-pressed={section === k}
              onClick={() => setSection(k)}
              className="h-auto min-w-0 flex-wrap whitespace-normal px-1 py-1.5 text-xs text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
            >
              {t(`tasks:craft.${k}`)}
              {k === "acceptance" && (
                <Badge variant="secondary" size="sm">
                  {c.quantMetrics.filter(met).length}/{c.quantMetrics.length}
                </Badge>
              )}
            </Button>
          ))}
        </nav>
        <fieldset
          disabled={!editable}
          className="min-w-0 space-y-4 [&_h4]:font-medium"
        >
          <div
            className={section === "basics" ? "block" : "hidden"}
            hidden={section !== "basics"}
          >
            01 · {t("tasks:craft.method")}
            {expanded && editable && section === "basics" && (
              <VoiceInputButton
                onTranscript={(text) =>
                  change(
                    { methodology: (c.methodology + text).slice(0, 4000) },
                    450,
                  )
                }
              />
            )}
            <Textarea
              aria-label={t("tasks:craft.method")}
              className="mt-2 rounded-xl bg-muted/25 text-sm leading-relaxed [&_textarea]:p-3"
              rows={4}
              maxLength={4000}
              value={c.methodology}
              onChange={(e) => change({ methodology: e.target.value }, 450)}
            />
          </div>
          {section === "basics" && (
            <p className="text-xs text-muted-foreground">
              {t("tasks:craft.steps")}
            </p>
          )}
          {(["materials", "discoveries", "qualCriteria"] as const).map(
            (key) => {
              const label = t(
                key === "materials"
                  ? "tasks:craft.pool"
                  : key === "discoveries"
                    ? "tasks:craft.notes"
                    : "tasks:craft.criterion",
              );
              return (
                <section
                  key={key}
                  hidden={
                    section !==
                    (
                      {
                        materials: "basics",
                        discoveries: "history",
                        qualCriteria: "acceptance",
                      } as const
                    )[key]
                  }
                  className="space-y-2"
                >
                  {key === "qualCriteria" && (
                    <MetricEditor
                      metrics={c.quantMetrics}
                      change={(quantMetrics) => change({ quantMetrics })}
                      celebrate={celebrate}
                    />
                  )}
                  <h4 className="flex items-center gap-2 pt-1">
                    {key === "qualCriteria" ? (
                      <CheckCircle2 size={15} />
                    ) : (
                      <BookOpen size={15} />
                    )}
                    {label}
                  </h4>{" "}
                  {c[key].map((row, i) => (
                    <div
                      key={row.id}
                      className={`flex items-start gap-2 py-1 ${key === "discoveries" ? "ml-2 border-l border-teal-500/30 pl-3" : " "}`}
                    >
                      {key === "materials" && (
                        <BookOpen className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                      )}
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
                        <span className="grid gap-1 text-[11px] text-muted-foreground">
                          <Badge variant="secondary">v{row.version}</Badge>
                          {row.date}
                        </span>
                      )}
                      {"sourceTaskId" in row && row.sourceTaskId && (
                        <Badge variant="info">{t("tasks:craft.source")}</Badge>
                      )}
                      <span className="min-w-0 flex-1 break-words leading-relaxed">
                        {row.text}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        type="button"
                        aria-label={t("common:actions.remove")}
                        onClick={() =>
                          change({ [key]: c[key].filter((_, j) => i !== j) })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                  <Composer
                    voice={
                      expanded &&
                      editable &&
                      key === "discoveries" &&
                      section === "history"
                    }
                    label={label}
                    max={
                      { materials: 500, discoveries: 1000, qualCriteria: 300 }[
                        key
                      ]
                    }
                    disabled={
                      c[key].length >=
                      { materials: 100, discoveries: 200, qualCriteria: 30 }[
                        key
                      ]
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
            },
          )}
          <div
            hidden={section !== "history"}
            className="rounded-xl border bg-muted/20 p-3"
          >
            <Button
              variant="ghost"
              size="xs"
              type="button"
              aria-expanded={snapshot}
              onClick={() => setSnapshot(!snapshot)}
            >
              <ChevronDown className={snapshot ? "" : "-rotate-90"} />
              {t("tasks:craft.snapshot")}
            </Button>
            {snapshot && (
              <form
                className="mt-3 grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const values = new FormData(form);
                  const mode = (
                    e.nativeEvent as SubmitEvent
                  ).submitter?.getAttribute("value");
                  if (mode !== "restart" && mode !== "archiveTask") return;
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
                      setSnapshot(false);
                      if (mode === "archiveTask")
                        status.mutate(
                          {
                            id: task.id,
                            projectId: task.projectId,
                            status: "archived",
                          },
                          {
                            onError: () => toast.error(t("tasks:craft.error")),
                          },
                        );
                    },
                  );
                }}
              >
                <span className="text-xs text-muted-foreground">
                  {t("tasks:craft.summary")}
                </span>
                <Textarea
                  className="rounded-xl"
                  name="summary"
                  aria-label={t("tasks:craft.summary")}
                  maxLength={1000}
                  defaultValue={c.quantMetrics
                    .map(
                      (m) => `${m.label}: ${m.current}/${m.target} ${m.unit}`,
                    )
                    .join(" · ")
                    .slice(0, 1000)}
                />
                <Textarea
                  className="rounded-xl"
                  required
                  name="takeaway"
                  maxLength={2000}
                  placeholder={t("tasks:craft.takeaway")}
                />
                <Input
                  className="rounded-xl"
                  name="hint"
                  maxLength={500}
                  placeholder={t("tasks:craft.hint")}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    value="restart"
                    disabled={
                      save.isPending ||
                      c.version >= 999 ||
                      c.precipitations.length >= 50
                    }
                  >
                    {t("tasks:craft.restart")}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    value="archiveTask"
                    disabled={
                      save.isPending ||
                      status.isPending ||
                      c.precipitations.length >= 50
                    }
                  >
                    <Archive />
                    {t("tasks:craft.finish")}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </fieldset>
      </div>{" "}
      {burst && <CompletionBurst burst={burst} />}
    </section>
  );
}
