import { Link } from "@tanstack/react-router";
import { Plus, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Craft, Item } from "@/fetchers/craft";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { MetricEditor } from "../craft/metric-editor";

import { Composer } from "../craft/composer";
import { VoiceInputButton } from "../craft/voice-input-button";

import { CompletionCheckbox } from "../task-chips/completion-checkbox";

import { Pause, Play } from "lucide-react";
import type { DeckProps } from "./card-deck-app";
import type { Actions } from "./use-matter-actions";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useGetTaskRelations from "@/hooks/queries/task-relation/use-get-task-relations";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { toast } from "@/lib/toast";
import { AiPlanDialog } from "../craft/ai-plan-dialog";
import { useToggleTaskCompletion } from "../task/use-toggle-task-completion";
export function MatterPopCard({
  item,
  c,
  workspaceId,
  data,
  editable,
  show,
  actions,
  close,
}: DeckProps & { item: Item; c: Craft; actions: Actions; close: () => void }) {
  const { t } = useTranslation();
  const { disabled, celebrate } = actions;
  function change(
    edit: (fresh: Craft) => Partial<Craft>,
    after?: (next: Craft) => void,
  ) {
    return actions.change(item.id, edit, after);
  }
  const { data: relations = [], isError } = useGetTaskRelations(item.id);
  const { pending, toggle } = useToggleTaskCompletion();
  const create = useCreateTask();
  const link = useCreateTaskRelation();
  const { canCreateTasks } = useWorkspacePermission();
  const steps = relations.flatMap((r) =>
    r.sourceTaskId === item.id && r.relationType === "subtask" && r.targetTask
      ? [r.targetTask]
      : [],
  );
  async function addStep(title: string) {
    let created = false;
    try {
      const child = await create.mutateAsync({
        title,
        projectId: item.projectId,
        status: item.firstOpenStatus ?? "planned",
        priority: "no-priority",
        description: "",
      });
      created = true;
      await link.mutateAsync({
        sourceTaskId: item.id,
        targetTaskId: child.id,
        relationType: "subtask",
      });
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  }
  function links() {
    const buttons = [];
    for (const e of data.relations) {
      const out = e.sourceTaskId === item.id;
      if (!out && e.targetTaskId !== item.id) continue;
      const peer = data.items.find(
        (i) =>
          i.id === (out ? e.targetTaskId : e.sourceTaskId) &&
          i.id !== item.id &&
          i.craft?.kind === "matter" &&
          !i.isCompleted &&
          i.status !== "archived",
      );
      if (!peer) continue;
      const label =
        e.relationType === "boosts"
          ? out
            ? "boost"
            : "support"
          : e.relationType === "hinders"
            ? "conflict"
            : e.relationType === "reuses"
              ? out
                ? "uses"
                : "usedBy"
              : e.relationType === "blocks"
                ? out
                  ? "blocks"
                  : "before"
                : null;
      if (label || e.relationType === "related")
        buttons.push(
          <Button
            key={e.id}
            size="xs"
            variant="ghost"
            className="min-w-0 max-w-full rounded-full bg-muted/70 text-muted-foreground "
            onClick={() => show(peer.id)}
          >
            <span className="truncate">
              {t("tasks:deck.linked")}{" "}
              {label
                ? t(`tasks:craft.${label}`).replace(/[:：]$/, "")
                : t("tasks:relations.related")}{" "}
              → {peer.title}
            </span>
            <ArrowUpRight />
          </Button>,
        );
    }
    return buttons;
  }
  const [draft, set] = useState<string>();
  const [note, write] = useState(false);
  function metrics(rows: Craft["quantMetrics"]) {
    const added = rows.filter(
      (r) => !c.quantMetrics.some((m) => m.id === r.id),
    );
    const removed = c.quantMetrics.find(
      (m) => !rows.some((r) => m.id === r.id),
    );
    void change((f) => ({
      quantMetrics: [
        ...f.quantMetrics.filter((m) => m.id !== removed?.id),
        ...added,
      ],
    }));
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        bottomStickOnMobile={false}
        initialFocus={false}
        className="w-full max-w-lg max-h-[85dvh] space-y-4 overflow-y-auto rounded-2xl border border-border bg-card p-6 text-sm shadow-2xl"
      >
        <header className="space-y-2">
          <div className="flex items-center gap-2 pr-6">
            <DialogTitle className="truncate leading-tight">
              {item.title}
            </DialogTitle>
            <span className="rounded bg-muted px-2 py-1 font-mono text-xs">
              v{c.version}
            </span>
          </div>
          <p className="truncate text-muted-foreground">
            {t("tasks:deck.outcome")} ·{" "}
            {c.qualCriteria[0]?.text || t("tasks:craft.addGoal")}
          </p>
          <div className="flex items-center gap-1">
            <AiPlanDialog
              deck
              workspaceId={workspaceId}
              task={item}
              enabled={editable && data.aiEnabled && !disabled}
            />
            {editable && (
              <Button
                size="xs"
                variant="ghost"
                disabled={disabled}
                onClick={() => void change(() => ({ dormant: !c.dormant }))}
              >
                {c.dormant ? <Play /> : <Pause />}
                {t(c.dormant ? "tasks:deck.resume" : "tasks:deck.pause")}
              </Button>
            )}
          </div>
        </header>
        <section className="space-y-2.5 rounded-xl border border-border/70 bg-muted/30 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="font-medium">
              {t("tasks:deck.method")}{" "}
              <span className="text-xs text-muted-foreground">
                · v{c.version}
              </span>
            </h3>
            {editable && !note && (
              <Button
                size="xs"
                variant="ghost"
                className="text-muted-foreground"
                disabled={
                  disabled || c.version >= 999 || c.discoveries.length >= 200
                }
                onClick={() => write(true)}
              >
                <Plus />
                {t("tasks:deck.upgrade", { version: c.version + 1 })}
              </Button>
            )}
          </div>
          {note && (
            <Composer
              voice
              max={1000}
              label={t("tasks:craft.notes")}
              disabled={disabled}
              onAdd={(text) =>
                void change(
                  (f) => ({
                    version: f.version + 1,
                    discoveries: [
                      ...f.discoveries,
                      {
                        id: crypto.randomUUID(),
                        text,
                        version: f.version,
                        date: new Date().toISOString().slice(0, 10),
                      },
                    ],
                  }),
                  () => write(false),
                )
              }
            />
          )}
          {draft === undefined ? (
            <button
              type="button"
              className="w-full whitespace-pre-wrap break-words text-left leading-relaxed text-muted-foreground hover:text-foreground"
              disabled={disabled}
              onClick={() => set(c.methodology)}
            >
              {c.methodology || t("tasks:craft.addMethod")}
            </button>
          ) : (
            <div className="space-y-2">
              <Textarea
                value={draft}
                maxLength={4000}
                onChange={(e) => set(e.target.value)}
              />
              <div className="flex items-center gap-2">
                <VoiceInputButton
                  onTranscript={(chunk) =>
                    set((v) => ((v ?? "") + chunk).slice(0, 4000))
                  }
                />
                <Button
                  size="xs"
                  disabled={disabled}
                  onClick={() =>
                    void change(
                      () => ({ methodology: draft.trim() }),
                      () => set(undefined),
                    )
                  }
                >
                  {t("tasks:craft.save")}
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => set(undefined)}
                >
                  {t("common:actions.cancel")}
                </Button>
              </div>
            </div>
          )}
          {c.discoveries.at(-1) && (
            <p className="mt-2 break-words text-xs text-muted-foreground">
              {c.discoveries.at(-1)?.text}
            </p>
          )}
          {links()}
        </section>
        <section className="space-y-1 rounded-xl border border-border/70 p-3.5">
          <h3 className="mb-2 font-medium">{t("tasks:craft.pool")}</h3>
          {c.materials.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              <CompletionCheckbox
                checked={!!m.done}
                label={m.text}
                disabled={disabled}
                onToggle={() => actions.check(item.id, m)}
              />
              <span
                className={
                  m.done
                    ? "break-words text-muted-foreground line-through"
                    : "break-words"
                }
              >
                {m.text}
              </span>
            </div>
          ))}
          {editable && (
            <Composer
              max={500}
              label={t("tasks:deck.addPrep")}
              disabled={disabled || c.materials.length >= 100}
              onAdd={(text) =>
                void change((f) => ({
                  materials: [
                    ...f.materials,
                    { id: crypto.randomUUID(), text, done: false },
                  ],
                }))
              }
            />
          )}
        </section>
        <section className="space-y-1 rounded-xl border border-border/70 p-3.5">
          <h3 className="mb-2 font-medium">{t("tasks:craft.steps")}</h3>
          {isError && <p role="alert">{t("tasks:craft.error")}</p>}
          {steps.map((s) => (
            <div key={s.id} className="flex items-center gap-3 py-1">
              <CompletionCheckbox
                label={s.title}
                checked={pending.get(s.id) ?? s.isCompleted}
                disabled={
                  !editable || pending.has(s.id) || s.status === "archived"
                }
                onToggle={() => void toggle(s, s.isCompleted)}
              />
              <span
                className={
                  s.isCompleted
                    ? "break-words text-muted-foreground line-through"
                    : "break-words"
                }
              >
                {s.title}
              </span>
            </div>
          ))}
          {editable && canCreateTasks() && (
            <Composer
              max={255}
              label={t("tasks:deck.step")}
              disabled={create.isPending || link.isPending}
              onAdd={(title) => void addStep(title)}
            />
          )}
        </section>
        <fieldset
          disabled={disabled}
          className="min-w-0 space-y-4 [&_h3]:mb-2 [&_h3]:font-medium"
        >
          {" "}
          <section>
            <h3>{t("tasks:deck.quant")}</h3>
            <MetricEditor
              metrics={c.quantMetrics}
              change={metrics}
              celebrate={celebrate}
              onNudge={(id, sign, node) =>
                actions.nudge(item.id, id, sign, node)
              }
            />
          </section>
          <section>
            <h3>{t("tasks:deck.criteria")}</h3>
            {c.qualCriteria.map((q) => (
              <div key={q.id} className="flex items-center gap-2 py-1">
                <CompletionCheckbox
                  label={q.text}
                  checked={!!q.done}
                  disabled={disabled}
                  onToggle={() =>
                    void change((f) => ({
                      qualCriteria: f.qualCriteria.map((r) =>
                        r.id === q.id ? { ...r, done: !q.done } : r,
                      ),
                    }))
                  }
                />
                <Input
                  unstyled
                  className="min-w-0 flex-1"
                  key={q.text}
                  defaultValue={q.text}
                  aria-label={q.text}
                  maxLength={300}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing)
                      e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const text = e.target.value.trim();
                    if (!text) e.target.value = q.text;
                    else if (text !== q.text)
                      void change((f) => ({
                        qualCriteria: f.qualCriteria.map((r) =>
                          r.id === q.id ? { ...r, text } : r,
                        ),
                      }));
                  }}
                />
              </div>
            ))}
            <Composer
              label={t("tasks:craft.addGoal")}
              max={300}
              disabled={c.qualCriteria.length >= 30}
              onAdd={(text) =>
                void change((f) => ({
                  qualCriteria: [
                    ...f.qualCriteria,
                    { id: crypto.randomUUID(), text, done: false },
                  ],
                }))
              }
            />
          </section>
          <section>
            <h3>{t("tasks:deck.save")}</h3>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const methodTakeaway = String(
                  new FormData(form).get("takeaway"),
                ).trim();
                if (!methodTakeaway) return;
                void change(
                  (f) => ({
                    precipitations: [
                      ...f.precipitations,
                      {
                        id: crypto.randomUUID(),
                        version: f.version,
                        archivedAt: new Date().toISOString(),
                        methodTakeaway,
                        quantSummary: f.quantMetrics
                          .map(
                            (m) =>
                              `${m.label}: ${m.current}/${m.target} ${m.unit}`,
                          )
                          .join(" · ")
                          .slice(0, 1000),
                      },
                    ],
                  }),
                  () => {
                    celebrate(form);
                    form.reset();
                  },
                );
              }}
            >
              <Input
                name="takeaway"
                required
                maxLength={1000}
                placeholder={t("tasks:craft.takeaway")}
              />
              <Button
                disabled={c.precipitations.length >= 50}
                type="submit"
                size="sm"
              >
                {t("tasks:craft.save")}
              </Button>
            </form>
          </section>
        </fieldset>
        <Link
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
          params={{ workspaceId, projectId: item.projectId, taskId: item.id }}
        >
          {t("tasks:deck.full")}
          <ArrowUpRight size={14} />
        </Link>
      </DialogContent>
    </Dialog>
  );
}
