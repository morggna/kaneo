import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Compass,
  Lightbulb,
  Network,
  Archive as ArchiveIcon,
  ArrowLeft,
  Plus,
  ChevronDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Picker } from "./controls";
import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useGetTask from "@/hooks/queries/task/use-get-task";
import type { Item } from "@/fetchers/craft";
import { toast } from "@/lib/toast";
import TaskDetailsContent from "../task/task-details-content";
import { active } from "./model";
import { MatterCard } from "./matter-card";
import { TaskCheck } from "./task-check";
import { Graph } from "./graph";
import { Archive } from "./archive";
import { AiAction } from "./ai-action";
import { VoiceInputButton } from "./voice-input-button";
import { AiTriageDialog } from "./ai-triage-dialog";
const tabs = ["matters", "ideas", "graph", "archive"] as const;
export function Studio({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<(typeof tabs)[number]>("matters");
  const [focus, open] = useState("");
  const detail = useGetTask(focus);
  const { data, isError, refetch } = useGetWorkspaceCraft(workspaceId, true);
  const { canUpdateTasks, canCreateTasks } = useWorkspacePermission();
  const editable = canUpdateTasks();
  const create = useCreateTask();
  const save = useSaveCraft(workspaceId);
  const status = useUpdateTaskStatus();
  const [showRest, setShowRest] = useState(true);
  const [adding, setAdding] = useState(false);
  const [projectId, setProject] = useState("");
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focus && (tab === "ideas" || adding)) input.current?.focus();
  }, [adding, tab, focus]);
  if (isError)
    return (
      <Button
        variant="ghost"
        size="xs"
        type="button"
        onClick={() => void refetch()}
      >
        {t("common:error.tryAgain")}
      </Button>
    );
  if (!data) return <p>{t("common:empty.loading")}</p>;
  const { items, projects } = data;
  const inbox = projects.find(
    (p) => p.name.toLowerCase() === "inbox" || p.slug.toLowerCase() === "inb",
  );
  const project =
    projects.find((p) => p.id === projectId) ?? inbox ?? projects[0];
  const matters = items.filter(
    (i) => i.craft?.kind === "matter" && i.status !== "archived",
  );
  const pending = matters.filter(active);
  const resting = matters.filter((i) => i.craft?.dormant && !i.isCompleted);
  const completed = matters.filter((i) => i.isCompleted);
  const ideas = items.filter(
    (i) =>
      i.status !== "archived" &&
      (i.craft?.kind === "idea" ||
        (!i.craft && i.status === "planned" && i.projectId === inbox?.id)),
  );
  const candidates = items.filter((i) => !i.isCompleted && !i.craft);
  const assets = items
    .filter((i) => i.craft?.kind === "matter")
    .reduce((n, i) => n + (i.craft?.precipitations.length ?? 0), 0);
  const busy = create.isPending || save.isPending;
  async function capture() {
    if (!project || !text.trim() || busy) return;
    const idea = tab === "ideas";
    let created = false;
    try {
      const task = await create.mutateAsync({
        title: text.trim(),
        description: "",
        status: idea ? "planned" : (project.firstOpenStatus ?? "planned"),
        projectId: project.id,
        priority: "no-priority",
      });
      created = true;
      setText("");
      await save.mutateAsync({
        taskId: task.id,
        craft: { kind: idea ? "idea" : "matter" },
      });
      if (!idea) {
        setAdding(false);
        open(task.id);
      } else input.current?.focus();
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
      void refetch();
    }
  }
  const promote = (i: Item) => (
    <Button
      variant="ghost"
      size="xs"
      type="button"

      disabled={busy}
      onClick={() =>
        save.mutate(
          { taskId: i.id, craft: { ...i.craft, kind: "matter" } },
          {
            onSuccess: () => open(i.id),
            onError: () => toast.error(t("tasks:craft.error")),
          },
        )
      }
    >
      <Compass />
      {t("tasks:craft.promote")}
    </Button>
  );
  const cards = (rows: Item[]) => (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((item) => (
        <MatterCard
          key={item.id}
          item={item}
          editable={editable}
          workspaceId={workspaceId}
          data={data}
          open={open}
        />
      ))}
    </div>
  );
  const form = editable && canCreateTasks() && (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
      <Lightbulb className="ml-2 size-4 text-amber-500" />
      <Input
        unstyled
        ref={input}
        className="min-w-40 flex-1 text-sm"
        disabled={!project}
        readOnly={busy}
        value={text}
        maxLength={255}
        placeholder={t(
          tab === "ideas" ? "tasks:craft.capture" : "tasks:craft.new",
        )}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            void capture();
          }
        }}
      />
      {project && !busy && (
        <VoiceInputButton
          key={tab}
          onTranscript={(chunk) => {
            setText((value) => (value + chunk).slice(0, 255));
            input.current?.focus();
          }}
        />
      )}
      <kbd className="hidden text-xs text-muted-foreground sm:block">
        ↵ Enter
      </kbd>
      <Picker
        className="w-36"
        label={t("tasks:craft.project")}
        value={project?.id ?? ""}
        change={setProject}
        options={projects.map((p) => ({ value: p.id, label: p.name }))}
      />
      <Button
        size="sm"
        type="button"
        disabled={!project || !text.trim() || busy}
        onClick={() => void capture()}
      >
        <Plus />
        {t("tasks:craft.add")}
      </Button>
    </div>
  );
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {!focus && (
        <>
          <header className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">
                {t("tasks:craft.title")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("tasks:craft.subtitle")}
              </p>
            </div>
            {tab === "matters" && editable && canCreateTasks() && (
              <Button
                size="sm"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                <Plus />
                {t("tasks:craft.new")}
              </Button>
            )}
          </header>
          <nav className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/40 p-1 sm:grid-cols-4">
            {tabs.map((k) => {
              const Icon = {
                matters: Compass,
                ideas: Lightbulb,
                graph: Network,
                archive: ArchiveIcon,
              }[k];
              const count = {
                matters: pending.length,
                ideas: ideas.length,
                graph: null,
                archive: assets,
              }[k];
              return (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t(`tasks:craft.${k}`)}
                  aria-pressed={tab === k}
                  className="flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                  key={k}
                  onClick={() => {
                    setTab(k);
                    open("");
                    setText("");
                    setAdding(false);
                  }}
                >
                  <Icon />
                  {t(`tasks:craft.${k}`)}
                  {count !== null && (
                    <Badge
                      variant="secondary"
                      className="rounded-full tabular-nums"
                    >
                      {count}
                    </Badge>
                  )}
                </Button>
              );
            })}
          </nav>
        </>
      )}
      {focus ? (
        <section className="mx-auto max-w-3xl space-y-4">
          <div className="border-b pb-3">
            <Button variant="ghost" size="sm" onClick={() => open("")}>
              <ArrowLeft />
              {t("tasks:craft.back")}
            </Button>
          </div>
          {detail.data ? (
            <TaskDetailsContent
              key={focus}
              taskId={focus}
              projectId={detail.data.projectId}
              workspaceId={workspaceId}
              variant="page"
            />
          ) : (
            <p>
              {t(detail.isError ? "tasks:craft.error" : "common:empty.loading")}
            </p>
          )}
        </section>
      ) : tab === "graph" ? (
        <Graph data={data} open={open} editable={editable} />
      ) : tab === "archive" ? (
        <Archive data={data} editable={editable} workspaceId={workspaceId} />
      ) : tab === "ideas" ? (
        <>
          {form}
          {ideas.length > 0 && editable && (
            <AiTriageDialog
              workspaceId={workspaceId}
              data={data}
              ideas={ideas.filter((i) => !i.isCompleted).slice(0, 15)}
            />
          )}
          <div className="divide-y divide-border/60 rounded-xl border bg-card [&>p]:p-5">
            {ideas.map((i) => (
              <div
                key={i.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                {editable && <TaskCheck item={i} />}
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  className="h-auto min-w-32 flex-1 shrink justify-start whitespace-normal break-words text-left sm:text-sm"
                  onClick={() => open(i.id)}
                >
                  {i.title}
                </Button>
                <small className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">
                  {i.projectName} ·{" "}
                  {t(i.craft ? "tasks:craft.idea" : "tasks:craft.candidate")}
                </small>
                <AiAction
                  task={i}
                  enabled={editable && data.aiEnabled}
                  workspaceId={workspaceId}
                />
                {editable && (
                  <>
                    {promote(i)}
                    <Button
                      variant="ghost"
                      size="xs"
                      type="button"

                      disabled={status.isPending}
                      onClick={() =>
                        status.mutate(
                          {
                            id: i.id,
                            projectId: i.projectId,
                            status: "archived",
                          },
                          {
                            onError: () => toast.error(t("tasks:craft.error")),
                          },
                        )
                      }
                    >
                      <ArchiveIcon />
                      {t("tasks:craft.archiveTask")}
                    </Button>
                  </>
                )}
              </div>
            ))}
            {!ideas.length && <p>{t("tasks:craft.noData")}</p>}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["matters", pending.length],
                ["dormant", resting.length],
                ["ideas", ideas.filter((i) => !i.isCompleted).length],
                ["assets", assets],
              ] as const
            ).map(([k, n]) => (
              <div
                key={k}
                className="rounded-xl border border-border/60 bg-card/60 px-4 py-3"
              >
                <span className="block text-xs text-muted-foreground">
                  {t(`tasks:craft.${k}`)}
                </span>
                <strong className="text-2xl font-medium tabular-nums">
                  {n}
                </strong>
              </div>
            ))}
          </div>
          {adding && form}
          {!matters.length && (
            <section className="space-y-3 rounded-xl border border-dashed p-5">
              <p>{t("tasks:craft.empty")}</p>
              {candidates.map((i) => (
                <div
                  className="flex items-center justify-between gap-2"
                  key={i.id}
                >
                  <span>
                    {i.projectSlug}-{i.number} {i.title}
                  </span>
                  {editable && promote(i)}
                </div>
              ))}
            </section>
          )}
          {cards(pending)}
          {!!resting.length && (
            <section>
              <Button
                variant="ghost"
                size="sm"
                className="mb-3 text-muted-foreground"
                aria-expanded={showRest}
                onClick={() => setShowRest(!showRest)}
              >
                <ChevronDown className={showRest ? "" : "-rotate-90"} />
                {t("tasks:craft.dormant")} · {resting.length}
              </Button>
              {showRest && cards(resting)}
            </section>
          )}
          {cards(completed)}
        </>
      )}
    </main>
  );
}
