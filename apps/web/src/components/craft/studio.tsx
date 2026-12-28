import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Network, ArrowLeft, Copy } from "lucide-react";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { toast } from "@/lib/toast";
import { Button } from "../ui/button";
import { Graph } from "./graph";
import { Archive } from "./archive";
import { QuickCapture } from "./quick-capture";
import { openIdeas } from "./model";
import { AiSynthesizeDialog } from "./ai-synthesize-dialog";
import { TaskCheck } from "./task-check";
import TaskDetailsContent from "../task/task-details-content";
export function Studio({
  workspaceId,
  view = "ideas",
}: {
  workspaceId: string;
  view?: "ideas" | "library" | "map";
}) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useGetWorkspaceCraft(workspaceId, true);
  const { canUpdateTasks } = useWorkspacePermission();
  const editable = canUpdateTasks();
  const save = useSaveCraft(workspaceId);
  const status = useUpdateTaskStatus();
  const [focus, open] = useState("");
  if (isError)
    return (
      <Button variant="ghost" onClick={() => void refetch()}>
        {t("common:error.tryAgain")}
      </Button>
    );
  if (!data) return <p>{t("common:empty.loading")}</p>;
  const ideas = openIdeas(data),
    task = data.items.find((i) => i.id === focus);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        t("tasks:craft.discuss", { workspaceId }),
      );
      toast.success(t("tasks:craft.copiedOther"));
    } catch {
      toast.error(t("tasks:craft.error"));
    }
  };
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-10">
      {task ? (
        <>
          <Button variant="ghost" size="sm" onClick={() => open("")}>
            <ArrowLeft />
            {t("tasks:craft.back")}
          </Button>
          <TaskDetailsContent
            key={task.id}
            taskId={task.id}
            projectId={task.projectId}
            workspaceId={workspaceId}
            variant="page"
          />
        </>
      ) : (
        <>
          <header className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">
              {t(
                view === "ideas"
                  ? "tasks:craft.ideas"
                  : view === "map"
                    ? "tasks:craft.graph"
                    : "tasks:craft.archive",
              )}
            </h1>
            <Link
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              to="/dashboard/workspace/$workspaceId/craft"
              params={{ workspaceId }}
              search={{ view: view === "map" ? "library" : "map" }}
            >
              {view === "map" ? <ArrowLeft size={14} /> : <Network size={14} />}
              {t(
                view === "map" ? "tasks:craft.archive" : "tasks:craft.showMap",
              )}
            </Link>
          </header>
          {view === "map" ? (
            <Graph data={data} open={open} editable={editable} />
          ) : view === "library" ? (
            <Archive
              data={data}
              workspaceId={workspaceId}
              editable={editable}
            />
          ) : (
            <>
              <QuickCapture workspaceId={workspaceId} />
              {!!ideas.length && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
                  <p className="mr-auto text-sm text-muted-foreground">
                    {t("tasks:craft.unsorted", { count: ideas.length })}
                  </p>
                  {editable && (
                    <AiSynthesizeDialog data={data} workspaceId={workspaceId} />
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void copy()}
                  >
                    <Copy />
                    {t("tasks:craft.deepChat")}
                  </Button>
                </div>
              )}
              <div className="space-y-2">
                {ideas.map((i) => (
                  <div
                    key={i.id}
                    className="group flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-foreground/20"
                  >
                    {editable && <TaskCheck item={i} />}
                    <button
                      type="button"
                      className="min-w-28 flex-1 break-words text-left text-sm hover:underline"
                      onClick={() => open(i.id)}
                    >
                      {i.title}
                    </button>
                    {editable && (
                      <div className="flex items-center text-muted-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={save.isPending}
                          onClick={() =>
                            save.mutate(
                              {
                                taskId: i.id,
                                craft: { ...i.craft, kind: "matter" },
                              },
                              {
                                onSuccess: () => open(i.id),
                                onError: () =>
                                  toast.error(t("tasks:craft.error")),
                              },
                            )
                          }
                        >
                          {t("tasks:craft.promote")}
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={!i.doneStatus || status.isPending}
                          onClick={() => {
                            if (i.doneStatus)
                              status.mutate(
                                {
                                  id: i.id,
                                  projectId: i.projectId,
                                  status: i.doneStatus,
                                },
                                {
                                  onError: () =>
                                    toast.error(t("tasks:craft.error")),
                                },
                              );
                          }}
                        >
                          {t("tasks:craft.complete")}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
                {!ideas.length && (
                  <p className="text-sm text-muted-foreground">
                    {t("tasks:craft.noData")}
                  </p>
                )}
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}
