import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Plus, Trash2, Pause, Play, Check } from "lucide-react";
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
  const [snapshot, showSnapshot] = useState<boolean>();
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
  const completed = overview?.items.find((i) => i.id === task.id)?.isCompleted;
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
            <div key={row.id} className="group flex items-center gap-1">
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
        <fieldset
          disabled={!editable || save.isPending}
          className="mb-4 min-w-0 space-y-2 text-sm"
        >
          <header className="flex flex-wrap items-center gap-2">
            <h4 className="mr-auto font-medium">
              {t("tasks:craft.criterion")}
            </h4>
            <span className="rounded border px-1 font-mono text-xs text-muted-foreground">
              v{matter.version}
            </span>
            {editable && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => change({ dormant: !matter.dormant })}
              >
                {matter.dormant ? <Play /> : <Pause />}
                {t(matter.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
              </Button>
            )}
            {ai}
          </header>
          {matter.dormant && (
            <Input
              key={matter.dormantReason}
              unstyled
              className="w-full text-xs"
              maxLength={300}
              placeholder={t("tasks:craft.reason")}
              defaultValue={matter.dormantReason}
              onBlur={(e) => {
                if (e.target.value !== matter.dormantReason)
                  change({ dormantReason: e.target.value });
              }}
            />
          )}
          {checklist("qualCriteria")}
          <MetricEditor
            metrics={matter.quantMetrics}
            change={(quantMetrics) => change({ quantMetrics })}
            celebrate={celebrate}
          />
          <details open className="space-y-2 border-t border-border/60 pt-3">
            <summary className="cursor-pointer font-medium">
              {t("tasks:craft.method")}{" "}
              <span className="font-mono text-xs text-muted-foreground">
                v{matter.version}
              </span>
            </summary>
            {method === undefined ? (
              <button
                type="button"
                className="w-full whitespace-pre-wrap break-words text-left leading-relaxed text-muted-foreground hover:text-foreground"
                onClick={() => edit(matter.methodology)}
              >
                {matter.methodology || t("tasks:craft.addMethod")}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Textarea
                  rows={3}
                  className="flex-1"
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
              </div>
            )}
            {editable && (
              <Button size="xs" variant="ghost" onClick={() => showNote(!note)}>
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
            {!!matter.discoveries.length && (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">
                  {t("tasks:craft.history")} ({matter.discoveries.length})
                </summary>
                {matter.discoveries.map((d) => (
                  <p key={d.id} className="py-1">
                    v{d.version} · {d.date} · {d.text}
                  </p>
                ))}
              </details>
            )}
          </details>
        </fieldset>
      )}
      {description}
      {matter && (
        <fieldset
          disabled={!editable || save.isPending}
          className="mt-5 min-w-0 space-y-2 border-t border-border/60 pt-4 text-sm"
        >
          <h4 className="font-medium">
            {t("tasks:craft.pool")}{" "}
            {!!matter.materials.length && (
              <span
                className={`ml-2 text-xs ${missing ? "text-muted-foreground" : "text-emerald-600"}`}
              >
                {t("tasks:craft.ready")} {matter.materials.length - missing} /{" "}
                {matter.materials.length}
              </span>
            )}
          </h4>
          {checklist("materials")}
          {missing > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("tasks:craft.missing", { count: missing })}
            </p>
          )}
        </fieldset>
      )}
      {children}
      {matter && editable && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <Button
            size="xs"
            variant="ghost"
            onClick={() => showSnapshot(!(snapshot ?? completed))}
          >
            <BookOpen />
            {t("tasks:craft.snapshot")}
          </Button>
          {(snapshot ?? completed) && (
            <form
              className="flex min-w-0 flex-1 items-center gap-2"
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
                    showSnapshot(false);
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
                disabled={save.isPending || matter.precipitations.length >= 50}
              >
                {t("tasks:craft.save")}
              </Button>
            </form>
          )}
        </div>
      )}
      {burst}
    </>
  );
}
