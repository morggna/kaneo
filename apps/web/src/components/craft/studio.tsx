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
import { action, active, field, primary } from "./model";
import { MatterCard } from "./matter-card";
import { TaskCheck } from "./task-check";
import { Graph } from "./graph";
import { Archive } from "./archive";
import { AiAction } from "./ai-action";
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
  const [adding, setAdding] = useState(false);
  const [projectId, setProject] = useState("");
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focus && (tab === "ideas" || adding)) input.current?.focus();
  }, [adding, tab, focus]);
  if (isError)
    return (
      <button type="button" onClick={() => void refetch()}>
        {t("common:error.tryAgain")}
      </button>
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
  const assets = items.reduce(
    (n, i) => n + (i.craft?.precipitations.length ?? 0),
    0,
  );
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
    <button
      type="button"
      className={action}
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
      {t("tasks:craft.promote")}
    </button>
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
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        className={`${field} min-w-48 flex-1`}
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
      <select
        className={`${field} max-w-44`}
        aria-label={t("tasks:craft.project")}
        value={project?.id ?? ""}
        onChange={(e) => setProject(e.target.value)}
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={primary}
        disabled={!project || !text.trim() || busy}
        onClick={() => void capture()}
      >
        + {t("tasks:craft.add")}
      </button>
    </div>
  );
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <nav className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1">
        {tabs.map((k) => (
          <button
            type="button"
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
            {t(`tasks:craft.${k}`)}
          </button>
        ))}
      </nav>
      {focus ? (
        <section className="mx-auto max-w-3xl space-y-4">
          <button type="button" className={action} onClick={() => open("")}>
            ← {t(`tasks:craft.${tab}`)}
          </button>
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
          <div className="divide-y">
            {ideas.map((i) => (
              <div
                key={i.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                {editable && <TaskCheck item={i} />}
                <button
                  type="button"
                  className="min-w-32 flex-1 break-all text-left"
                  onClick={() => open(i.id)}
                >
                  {i.title}
                </button>
                <small className="text-muted-foreground">
                  {i.projectName} ·{" "}
                  {t(i.craft ? "tasks:craft.idea" : "tasks:craft.candidate")}
                </small>
                <AiAction task={i} workspaceId={workspaceId} />
                {editable && (
                  <>
                    {promote(i)}
                    <button
                      type="button"
                      className={action}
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
                      {t("tasks:craft.archiveTask")}
                    </button>
                  </>
                )}
              </div>
            ))}
            {!ideas.length && <p>{t("tasks:craft.noData")}</p>}
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-6">
            {(
              [
                ["matters", pending.length],
                ["dormant", resting.length],
                ["ideas", ideas.filter((i) => !i.isCompleted).length],
                ["assets", assets],
              ] as const
            ).map(([k, n]) => (
              <div key={k}>
                <span className="block text-xs text-muted-foreground">
                  {t(`tasks:craft.${k}`)}
                </span>
                <strong className="text-2xl font-medium tabular-nums">
                  {n}
                </strong>
              </div>
            ))}
            {editable && canCreateTasks() && (
              <button
                type="button"
                className={`${primary} ml-auto`}
                onClick={() => setAdding(!adding)}
              >
                + {t("tasks:craft.new")}
              </button>
            )}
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
            <details>
              <summary className="mb-3 cursor-pointer text-muted-foreground">
                {t("tasks:craft.dormant")} · {resting.length}
              </summary>
              {cards(resting)}
            </details>
          )}
          {cards(completed)}
        </>
      )}
    </main>
  );
}
