import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  PackageCheck,
  Target,
  ChartNoAxesColumn,
  Plus,
  Trash2,
  Pause,
  Play,
  Check,
} from "lucide-react";
import CircularProgress from "../ui/circular-progress";
import { met } from "./model";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";
import type { Craft, Item } from "@/fetchers/craft";
import {
  useGetWorkspaceCraft,
  useSaveCraft,
  useTaskCraft,
} from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useGetProject from "@/hooks/queries/project/use-get-project";
import { Composer } from "./composer";
import { AiAction } from "./ai-action";
import { VoiceInputButton } from "./voice-input-button";
import { MetricEditor } from "./metric-editor";
import { useCelebration } from "./use-celebration";
type Props = {
  task?: Pick<Item, "id" | "projectId" | "title" | "number" | "status">;
  workspaceId: string;
  onSteps?: () => void;
  subtaskCounts?: Item["subtaskCounts"];
  description?: ReactNode;
  children?: ReactNode;
};
export function TaskCraftPanel(props: Props) {
  return props.task ? (
    <Planning {...props} task={props.task} />
  ) : (
    <>
      {props.description}
      {props.children}
    </>
  );
}
function Planning({
  task,
  workspaceId,
  onSteps,
  subtaskCounts,
  description,
  children,
}: Props & { task: NonNullable<Props["task"]> }) {
  const { t } = useTranslation();
  const { canUpdateTasks } = useWorkspacePermission();
  const { data: project } = useGetProject({ id: task.projectId, workspaceId });
  const { data, isError, refetch } = useTaskCraft(task.id);
  const { data: overview } = useGetWorkspaceCraft(workspaceId);
  const save = useSaveCraft(workspaceId, task.id);
  const [draft, setDraft] = useState<Craft>();
  const [method, edit] = useState<string>();
  const [note, showNote] = useState(false);
  const [tab, setTab] = useState<"work" | "method" | "experience">("work");
  const { celebrate, burst } = useCelebration();
  const [refreshing, setRefreshing] = useState(false);
  const editable =
    canUpdateTasks() && task.status !== "archived" && !refreshing && !isError;
  async function recover() {
    setDraft(undefined);
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }
  const c = draft ?? data?.craft;
  const ai = project &&
    editable &&
    (data?.aiEnabled || c?.kind === "matter") && (
      <AiAction
        enabled={!!data?.aiEnabled && !draft && !save.isPending}
        task={{ ...task, projectSlug: project.slug, craft: c ?? null }}
        workspaceId={workspaceId}
      />
    );
  function write(next: Craft, after?: () => void) {
    setDraft(next);
    save.mutate(
      { taskId: task.id, craft: next },
      {
        onError: () => void recover(),
        onSuccess: () => {
          setDraft((current) => (current === next ? undefined : current));
          after?.();
        },
      },
    );
  }
  const matter = c?.kind === "matter" ? c : null;
  const change = (patch: Partial<Craft>) => {
    if (matter) write({ ...matter, ...patch });
  };
  const missing = matter?.materials.filter((m) => !m.done).length ?? 0;
  const item = overview?.items.find((i) => i.id === task.id);
  const completed = item?.isCompleted;
  const n = subtaskCounts ?? item?.subtaskCounts ?? { completed: 0, total: 0 };
  const prepTotal = matter?.materials.length ?? 0,
    prepDone = prepTotal - missing;
  const work = () => setTab("work");
  const steps = [
    {
      label: `${t("tasks:craft.principle")} v${matter?.version}`,
      done: !!matter?.methodology.trim(),
      select: () => setTab("method"),
    },
    {
      label: `${t("tasks:craft.materials")} ${prepDone}/${prepTotal}`,
      done: prepTotal > 0 && !missing,
      select: work,
    },
    {
      label: `${t("tasks:craft.iterate")} ${n.completed}/${n.total}`,
      done: n.total > 0 && n.completed === n.total,
      select: () => {
        if (n.total && onSteps) onSteps();
        else work();
      },
    },
    {
      label: t("tasks:craft.verify"),
      done:
        completed ||
        !!(
          matter &&
          (matter.qualCriteria.length || matter.quantMetrics.length) &&
          matter.qualCriteria.every((q) => q.done) &&
          matter.quantMetrics.every(met)
        ),
      select: work,
    },
  ];
  const current = steps.findIndex((step) => !step.done);
  const tabs = [
    { key: "work", label: t("tasks:craft.workTab"), count: 0 },
    {
      key: "method",
      label: `${t("tasks:craft.methodTab")} (v${matter?.version})`,
      count: matter?.discoveries.length,
    },
    {
      key: "experience",
      label: t("tasks:craft.precipitate"),
      count: matter?.precipitations.length,
    },
  ] as const;
  function checklist(key: "materials" | "qualCriteria") {
    if (!matter) return null;
    const prep = key === "materials",
      rows = matter[key],
      max = prep ? 500 : 300;
    return (
      <div className="space-y-1">
        {rows.map((row) => {
          const update = (patch: { text?: string; done?: boolean }) =>
            change({
              [key]: rows.map((r) =>
                r.id === row.id ? { ...r, ...patch } : r,
              ),
            });
          return (
            <div
              key={row.id}
              className="group flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted/40"
            >
              <CompletionCheckbox
                label={row.text}
                checked={Boolean(row.done)}
                onToggle={() => update({ done: !row.done })}
              />
              <Input
                key={row.text}
                unstyled
                className={`min-w-0 flex-1 text-sm ${row.done ? "text-muted-foreground line-through" : ""}`}
                aria-label={row.text}
                maxLength={max}
                defaultValue={row.text}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  const text = e.target.value.trim();
                  if (!text) e.target.value = row.text;
                  else if (text !== row.text) update({ text });
                }}
              />
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                className="text-muted-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                aria-label={t("common:actions.remove")}
                onClick={() =>
                  change({ [key]: rows.filter((r) => r.id !== row.id) })
                }
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}
        {editable && (
          <Composer
            label={t(prep ? "tasks:craft.addPrep" : "tasks:craft.addGoal")}
            max={max}
            disabled={rows.length >= (prep ? 100 : 30)}
            onAdd={(text) =>
              change({
                [key]: [
                  ...rows,
                  { id: crypto.randomUUID(), text, done: false },
                ],
              })
            }
          />
        )}
      </div>
    );
  }
  return (
    <>
      {(isError || save.isError) && (
        <p role="alert" className="text-xs">
          {t("tasks:craft.error")}
          {isError && (
            <Button
              size="xs"
              variant="ghost"
              disabled={refreshing}
              onClick={() => void recover()}
            >
              {t("common:error.tryAgain")}
            </Button>
          )}
        </p>
      )}
      {data && !matter && editable && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-muted-foreground">
          <Button
            variant="ghost"
            size="xs"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                { taskId: task.id, craft: { ...c, kind: "matter" } },
                { onError: () => void recover() },
              )
            }
          >
            <Plus />
            {t("tasks:craft.upgrade")}
          </Button>
          {ai}
        </div>
      )}
      {matter && (
        <section className="mb-5 min-w-0 overflow-hidden rounded-xl border border-border bg-card text-sm">
          {matter.dormant && (
            <fieldset
              disabled={!editable || save.isPending}
              className="border-b border-border/70 bg-amber-500/8 px-4 py-2 text-xs"
            >
              <span className="font-medium">{t("tasks:craft.reason")}</span>{" "}
              <Input
                key={matter.dormantReason}
                unstyled
                className="w-full text-xs"
                maxLength={300}
                aria-label={t("tasks:craft.reason")}
                defaultValue={matter.dormantReason}
                onBlur={(e) => {
                  if (e.target.value !== matter.dormantReason)
                    change({ dormantReason: e.target.value });
                }}
              />
            </fieldset>
          )}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/25 px-4 py-3">
            <ol className="flex min-w-0 flex-[1_1_22rem] items-center justify-between gap-1 text-xs sm:gap-2">
              {steps.map(({ label, done, select }, i) => (
                <li
                  key={label}
                  className="flex items-center gap-1 sm:gap-2 [&:not(:last-child)]:flex-1 [&:not(:last-child)]:after:h-px [&:not(:last-child)]:after:flex-1 [&:not(:last-child)]:after:bg-border"
                >
                  <button
                    type="button"
                    onClick={select}
                    aria-current={i === current ? "step" : undefined}
                    className="flex flex-col items-center gap-1 rounded-md text-muted-foreground hover:text-foreground aria-[current=step]:text-foreground sm:flex-row"
                  >
                    <span
                      className={`flex size-[18px] shrink-0 items-center justify-center rounded-full text-[10px] font-medium ${done ? "bg-emerald-600 text-white" : i === current ? "border-2 border-foreground text-foreground" : "border border-border text-muted-foreground"}`}
                    >
                      {done ? <Check size={12} /> : i + 1}
                    </span>
                    <span className="text-center font-medium">{label}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-1">
              {ai}
              {editable && (
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={save.isPending}
                  onClick={() => change({ dormant: !matter.dormant })}
                >
                  {matter.dormant ? <Play /> : <Pause />}
                  {t(
                    matter.dormant ? "tasks:craft.resume" : "tasks:craft.pause",
                  )}
                </Button>
              )}
            </div>
          </header>
          <div className="px-4 pt-3">
            <div className="inline-flex max-w-full rounded-lg bg-muted/60 p-0.5 text-xs font-medium">
              {tabs.map(({ key, label, count }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                  className="flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs sm:px-3"
                >
                  <span>{label}</span>
                  {count ? (
                    <span className="rounded bg-background/80 px-1 text-[10px] tabular-nums">
                      {count}
                    </span>
                  ) : (
                    key === "experience" &&
                    completed && (
                      <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                    )
                  )}
                </button>
              ))}
            </div>
          </div>
          <fieldset
            disabled={!editable || save.isPending}
            className="min-w-0 p-4"
          >
            {tab === "work" && (
              <>
                <h4 className="mb-2 flex items-center gap-2 font-medium">
                  <PackageCheck size={16} />
                  {t("tasks:craft.pool")}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs tabular-nums ${prepTotal && !missing ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted/60 text-muted-foreground"}`}
                  >
                    <CircularProgress
                      completed={prepDone}
                      total={prepTotal}
                      size={14}
                    />
                    {t("tasks:craft.ready")} {prepDone} / {prepTotal}
                  </span>
                </h4>
                {checklist("materials")}
                <div className="mt-3.5 space-y-2 border-t border-border/60 pt-3.5">
                  <h4 className="flex items-center gap-2 font-medium">
                    <Target size={16} />
                    {t("tasks:craft.criterion")}
                  </h4>
                  {checklist("qualCriteria")}
                  <h4 className="flex items-center gap-2 pt-2 font-medium">
                    <ChartNoAxesColumn size={16} />
                    {t("tasks:craft.quant")}
                  </h4>
                  <MetricEditor
                    metrics={matter.quantMetrics}
                    change={(quantMetrics) => change({ quantMetrics })}
                    celebrate={celebrate}
                  />
                </div>
              </>
            )}
            {tab === "method" && (
              <div className="space-y-3">
                <h4 className="font-medium">{t("tasks:craft.method")}</h4>{" "}
                {method === undefined ? (
                  <button
                    type="button"
                    className="w-full rounded-lg bg-muted/25 p-3 whitespace-pre-wrap break-words text-left leading-relaxed text-muted-foreground hover:text-foreground"
                    onClick={() => edit(matter.methodology)}
                  >
                    {matter.methodology || t("tasks:craft.addMethod")}
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Textarea
                      rows={3}
                      className="w-full"
                      aria-label={t("tasks:craft.method")}
                      maxLength={4000}
                      value={method}
                      onChange={(e) => edit(e.target.value)}
                    />
                    <VoiceInputButton
                      onTranscript={(text) =>
                        edit((v) => ((v ?? "") + text).slice(0, 4000))
                      }
                    />
                    <Button
                      size="xs"
                      onClick={() => {
                        change({ methodology: method });
                        edit(undefined);
                      }}
                    >
                      <Check />
                      {t("tasks:craft.save")}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => edit(undefined)}
                    >
                      {t("common:actions.cancel")}
                    </Button>
                  </div>
                )}
                <h4 className="font-medium">{t("tasks:craft.history")}</h4>
                {!!matter.discoveries.length && (
                  <ol className="space-y-2 border-l-2 border-border pl-3.5">
                    {matter.discoveries.map((d) => (
                      <li key={d.id}>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          v{d.version} · {d.date}
                        </span>
                        <p className="break-words">{d.text}</p>
                      </li>
                    ))}
                  </ol>
                )}{" "}
                {editable && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => showNote(!note)}
                  >
                    <Plus />
                    {t("tasks:craft.notes")}
                  </Button>
                )}
                {note && (
                  <Composer
                    voice
                    label={t("tasks:craft.notes")}
                    max={1000}
                    disabled={matter.discoveries.length >= 200}
                    onAdd={(text) => {
                      change({
                        discoveries: [
                          ...matter.discoveries,
                          {
                            id: crypto.randomUUID(),
                            text,
                            version: matter.version,
                            date: new Date().toISOString().slice(0, 10),
                          },
                        ],
                      });
                      showNote(false);
                    }}
                  />
                )}
                {matter.discoveries.some((d) => d.version === matter.version) &&
                  editable && (
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={matter.version >= 999}
                      onClick={() => change({ version: matter.version + 1 })}
                    >
                      {t("tasks:craft.next")} v{matter.version + 1}
                    </Button>
                  )}
              </div>
            )}
            {tab === "experience" && (
              <div className="space-y-3">
                {matter.precipitations.map((r) => (
                  <article
                    key={r.id}
                    className="space-y-1 rounded-lg border border-border/70 bg-muted/20 p-3 text-sm"
                  >
                    <span className="text-xs text-muted-foreground">
                      v{r.version} · {r.archivedAt.slice(0, 10)}
                    </span>
                    <p className="whitespace-pre-wrap break-words">
                      {r.methodTakeaway}
                    </p>
                    <p className="break-words text-xs text-muted-foreground">
                      {r.quantSummary}
                    </p>
                  </article>
                ))}
                {editable ? (
                  <form
                    className="flex min-w-0 items-center gap-2 rounded-lg border border-border px-3 py-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const methodTakeaway = String(
                        new FormData(form).get("takeaway"),
                      ).trim();
                      if (!methodTakeaway) return;
                      write(
                        {
                          ...matter,
                          precipitations: [
                            ...matter.precipitations,
                            {
                              id: crypto.randomUUID(),
                              version: matter.version,
                              archivedAt: new Date().toISOString(),
                              methodTakeaway,
                              quantSummary: matter.quantMetrics
                                .map(
                                  (m) =>
                                    `${m.label}: ${m.current}/${m.target} ${m.unit}`,
                                )
                                .join(" · ")
                                .slice(0, 1000),
                            },
                          ],
                        },
                        () => {
                          celebrate(form);
                          form.reset();
                        },
                      );
                    }}
                  >
                    <Input
                      unstyled
                      className="min-w-0 flex-1 text-sm"
                      name="takeaway"
                      required
                      maxLength={2000}
                      placeholder={t("tasks:craft.takeaway")}
                    />
                    <Button
                      type="submit"
                      size="xs"
                      disabled={
                        save.isPending || matter.precipitations.length >= 50
                      }
                    >
                      {t("tasks:craft.snapshot")}
                    </Button>
                  </form>
                ) : (
                  !matter.precipitations.length && t("tasks:craft.noData")
                )}
              </div>
            )}
          </fieldset>
        </section>
      )}
      {description}
      {children}
      {burst}
    </>
  );
}
