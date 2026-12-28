import { ArrowUpRight, Pause, Play } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { getTaskCraft, type Craft, type Item } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useGetTaskRelations from "@/hooks/queries/task-relation/use-get-task-relations";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { toast } from "@/lib/toast";
import { Button } from "../ui/button";
import { AiPlanDialog } from "../craft/ai-plan-dialog";
import { Composer } from "../craft/composer";
import { ratio } from "../craft/model";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";
import { useToggleTaskCompletion } from "../task/use-toggle-task-completion";
import type { DeckProps } from "./card-deck-app";
import { Stack } from "./stack";
import { DetailPopCard } from "./detail-pop-card";

function progress({ craft: c, subtaskCounts: n }: Item) {
  if (!c) return 0;
  const parts: number[] = [];
  for (const rows of [c.materials, c.qualCriteria])
    if (rows.length)
      parts.push(rows.filter((row) => row.done).length / rows.length);
  if (n.total) parts.push(n.completed / n.total);
  if (c.quantMetrics.length)
    parts.push(
      c.quantMetrics.reduce((s, m) => s + ratio(m), 0) /
        100 /
        c.quantMetrics.length,
    );
  return parts.length
    ? Math.round((100 * parts.reduce((a, b) => a + b, 0)) / parts.length)
    : c.progress;
}
type Props = DeckProps & { cards: Item[] };
export function MatterDeck({
  front,
  add,
  ...props
}: Props & { front: string; add: ReactNode }) {
  const { t } = useTranslation();
  const { cards, show } = props;
  const index = Math.max(
    0,
    cards.findIndex((i) => i.id === front),
  );
  const cur = cards[index];
  if (!cur?.craft)
    return (
      <div className="space-y-4 text-center text-muted-foreground">
        <p>{t("tasks:craft.empty")}</p>
        {add}
      </div>
    );
  return (
    <Stack
      cards={cards.map((i) => ({ id: i.id, title: i.title, pct: progress(i) }))}
      depth={2}
      index={index}
      select={(i) => show(cards[i].id)}
      action={add}
    >
      <Hero {...props} cur={cur} c={cur.craft} />
    </Stack>
  );
}
function Hero({
  cur,
  c,
  workspaceId,
  data,
  editable,
  show,
  cards,
}: Props & { cur: Item; c: Craft }) {
  const { t } = useTranslation();
  const save = useSaveCraft(workspaceId, cur.id);
  const [busy, setBusy] = useState(false);
  const [detail, open] = useState(false);
  const [peek, setPeek] = useState(false);
  const [all, expand] = useState(false);
  const { data: relations = [], isError } = useGetTaskRelations(cur.id);
  const { pending, toggle } = useToggleTaskCompletion();
  const create = useCreateTask();
  const link = useCreateTaskRelation();
  const { canCreateTasks } = useWorkspacePermission();
  const steps = relations.flatMap((r) =>
    r.sourceTaskId === cur.id && r.relationType === "subtask" && r.targetTask
      ? [r.targetTask]
      : [],
  );
  const done = c.materials.filter((m) => m.done).length;
  const prep = done < c.materials.length || peek;
  const pct = progress(cur);
  async function change(
    edit: (fresh: Craft) => Partial<Craft>,
    after?: (next: Craft) => void,
  ) {
    if (!editable || busy) return;
    setBusy(true);
    try {
      const { craft } = await getTaskCraft(cur.id);
      if (craft?.kind !== "matter") throw new Error("Changed plan");
      const next = { ...craft, ...edit(craft) };
      await save.mutateAsync({ taskId: cur.id, craft: next });
      after?.(next);
    } catch {
      toast.error(t("tasks:craft.error"));
    } finally {
      setBusy(false);
    }
  }
  async function addStep(title: string) {
    let created = false;
    try {
      const child = await create.mutateAsync({
        title,
        projectId: cur.projectId,
        status: cur.firstOpenStatus ?? "planned",
        priority: "no-priority",
        description: "",
      });
      created = true;
      await link.mutateAsync({
        sourceTaskId: cur.id,
        targetTaskId: child.id,
        relationType: "subtask",
      });
      expand(true);
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  }
  function whisper() {
    for (const e of data.relations) {
      const out = e.sourceTaskId === cur.id;
      if (!out && e.targetTaskId !== cur.id) continue;
      const peer = cards.find(
        (i) =>
          i.id === (out ? e.targetTaskId : e.sourceTaskId) && i.id !== cur.id,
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
      if (label)
        return (
          <Button
            size="xs"
            variant="ghost"
            className="min-w-0 max-w-full rounded-full bg-muted/70 text-muted-foreground sm:max-w-[46%]"
            onClick={() => show(peer.id)}
          >
            <span className="truncate">
              {t(`tasks:craft.${label}`)}
              {peer.title}
            </span>
            <ArrowUpRight />
          </Button>
        );
    }
    return null;
  }
  return (
    <article className="flex min-h-[380px] flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-7">
      <header className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
        <span className="rounded-md bg-muted px-2 py-1 font-mono">
          v{c.version}
        </span>
        {pct}%
        {c.dormant && (
          <span className="truncate rounded-full bg-amber-500/10 px-2 py-1 text-amber-700 dark:text-amber-400">
            {t("tasks:deck.pause")}
            {c.dormantReason && ` · ${c.dormantReason}`}
          </span>
        )}
        {editable && (
          <Button
            className="ml-auto"
            size="xs"
            variant="ghost"
            disabled={busy}
            onClick={() => void change(() => ({ dormant: !c.dormant }))}
          >
            {c.dormant ? <Play /> : <Pause />}
            {t(c.dormant ? "tasks:deck.resume" : "tasks:deck.pause")}
          </Button>
        )}
      </header>
      <div className="space-y-1.5">
        <h1 className="break-words text-xl font-semibold tracking-tight">
          {cur.title}
        </h1>
        {c.qualCriteria[0] && (
          <p
            className="truncate text-muted-foreground"
            title={c.qualCriteria[0].text}
          >
            {c.qualCriteria[0].text}
          </p>
        )}
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={cur.title}
        aria-valuenow={pct}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${pct === 100 ? "bg-emerald-600" : "bg-foreground"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <section
        key={String(prep)}
        className="flex-1 space-y-2 motion-safe:animate-in motion-safe:fade-in duration-300"
      >
        <h2 className="flex items-center gap-2 text-xs font-medium">
          {prep && <span className="size-1.5 rounded-full bg-amber-500" />}
          {t(prep ? "tasks:craft.pool" : "tasks:craft.steps")}
          <span className="text-muted-foreground">
            {prep
              ? `${done}/${c.materials.length}`
              : `${steps.filter((s) => s.isCompleted).length}/${steps.length}`}
          </span>
          {!!done && done === c.materials.length && (
            <Button
              size="xs"
              variant="ghost"
              className="ml-auto rounded-full text-muted-foreground"
              onClick={() => setPeek(!peek)}
            >
              {peek
                ? t("tasks:craft.steps")
                : t("tasks:deck.prepared", { total: done })}
            </Button>
          )}
        </h2>
        {prep ? (
          <div className="max-h-60 overflow-y-auto">
            {c.materials.map((m) => (
              <div key={m.id} className="flex items-center gap-3 py-2">
                <CompletionCheckbox
                  checked={!!m.done}
                  label={m.text}
                  disabled={!editable || busy}
                  onToggle={() =>
                    void change(
                      (f) => {
                        if (!f.materials.some((r) => r.id === m.id))
                          throw new Error("Removed material");
                        return {
                          materials: f.materials.map((r) =>
                            r.id === m.id ? { ...r, done: !m.done } : r,
                          ),
                        };
                      },
                      (next) => {
                        setPeek(false);
                        if (next.materials.every((r) => r.done))
                          toast.success(t("tasks:deck.ready"));
                      },
                    )
                  }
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
          </div>
        ) : (
          <>
            {isError && <p role="alert">{t("tasks:craft.error")}</p>}
            {steps.slice(0, all ? undefined : 5).map((s) => (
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
            {steps.length > 5 && (
              <Button size="xs" variant="ghost" onClick={() => expand(!all)}>
                {t(all ? "tasks:deck.collapse" : "tasks:deck.expand")}
              </Button>
            )}
            {editable && canCreateTasks() && (
              <Composer
                max={255}
                label={t("tasks:deck.step")}
                disabled={create.isPending || link.isPending}
                onAdd={(title) => void addStep(title)}
              />
            )}
          </>
        )}
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3.5">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="xs" onClick={() => open(true)}>
            {t("tasks:deck.detail")}
          </Button>
          <AiPlanDialog
            deck
            workspaceId={workspaceId}
            task={cur}
            enabled={editable && data.aiEnabled}
          />
        </div>
        {whisper()}
      </footer>
      {detail && (
        <DetailPopCard
          item={cur}
          c={c}
          workspaceId={workspaceId}
          close={() => open(false)}
          disabled={!editable || busy}
          change={change}
        />
      )}
    </article>
  );
}
