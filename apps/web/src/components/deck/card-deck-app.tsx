import { Link } from "@tanstack/react-router";
import { LayoutGrid, Mic, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { getTaskCraft, type Craft, type Overview } from "@/fetchers/craft";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useMatterActions } from "./use-matter-actions";
import { MatterPopCard } from "./matter-pop-card";
import {
  FocusStackWidget,
  IdeasWidget,
  PrepWidget,
  MetricStackWidget,
  LibraryStackWidget,
} from "./widgets";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { ThemeToggleDropdown } from "../theme-toggle-dropdown";
import { Composer } from "../craft/composer";
import { inboxOf, openIdeas } from "../craft/model";

import { IdeasPopCard } from "./ideas-pop-card";
import { LibraryPopCard, recordsOf } from "./library-pop-card";

export type DeckProps = {
  workspaceId: string;
  data: Overview;
  editable: boolean;
  show: (id: string) => void;
};
export type Spawn = (title: string, craft: Partial<Craft>) => Promise<void>;
export function CardDeckApp({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation();
  const { data, isError, refetch } = useGetWorkspaceCraft(workspaceId, true);
  const { data: workspace } = useActiveWorkspace();
  const [front, select] = useState("");
  const [record, setRecord] = useState(0);
  const [dialog, setDialog] = useState<
    "capture" | "new" | "ideas" | "library" | "matter"
  >();
  const [selected, setSelected] = useState("");
  const { canUpdateTasks, canCreateTasks } = useWorkspacePermission();
  const editable = canUpdateTasks();
  const actions = useMatterActions(workspaceId, editable);
  const create = useCreateTask();
  const save = useSaveCraft(workspaceId);
  const inbox = data && inboxOf(data);
  const allowed = editable && canCreateTasks() && !!inbox;
  const busy = create.isPending || save.isPending;
  function show(id: string) {
    setSelected(id);
    setDialog("matter");
  }
  const spawn: Spawn = async (title, craft) => {
    if (!inbox || !allowed || busy) return;
    let created = false;
    const idea = craft.kind === "idea";
    try {
      const task = await create.mutateAsync({
        title,
        description: "",
        priority: "no-priority",
        projectId: inbox.id,
        status: idea ? "planned" : (inbox.firstOpenStatus ?? "planned"),
      });
      created = true;
      const fresh = await getTaskCraft(task.id);
      if (fresh.exists) throw new Error("Already configured");
      await save.mutateAsync({ taskId: task.id, craft });
      setDialog(undefined);
      if (!idea) {
        select(task.id);
        show(task.id);
      }
      toast.success(t(idea ? "tasks:craft.captured" : "tasks:craft.saved"));
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  };
  const cards = (data?.items ?? []).filter(
    (i) =>
      i.craft?.kind === "matter" && !i.isCompleted && i.status !== "archived",
  );
  const ideas = data ? openIdeas(data) : [];
  const records = data ? recordsOf(data) : [];
  const active = cards.filter((i) => !i.craft?.dormant);
  const paused = cards.filter((i) => i.craft?.dormant);
  const stack = active.length ? active : paused;
  const focus = stack.find((i) => i.id === front) ?? stack[0];
  const current = cards.find((i) => i.id === selected);
  const props = { workspaceId, editable, show };
  const open = (id?: string) => (id ? show(id) : allowed && setDialog("new"));
  const now = new Date();
  const zh = i18n.language.startsWith("zh");
  const date = zh
    ? `${now.getMonth() + 1} 月 ${now.getDate()} 日`
    : now.toLocaleDateString(i18n.language, { month: "short", day: "numeric" });
  return (
    <div className="flex min-h-dvh w-full flex-col bg-muted/35 text-sm text-foreground dark:bg-background">
      <main className="mx-auto w-full max-w-4xl flex-1 flex flex-col justify-center gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate font-semibold sm:text-lg">
              {workspace?.name}
            </h1>
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {date} ·{" "}
              {now.toLocaleDateString(i18n.language, { weekday: "short" })}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <Button
              size="sm"
              disabled={!allowed}
              className="rounded-full max-sm:gap-1 max-sm:px-2 max-sm:text-xs"
              onClick={() => setDialog("capture")}
            >
              <Mic />
              {t("tasks:deck.capture")}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              disabled={!allowed}
              onClick={() => setDialog("new")}
            >
              <Plus />
              {t("tasks:deck.new")}
            </Button>
            <Link
              className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
              to="/dashboard/workspace/$workspaceId/projects"
              params={{ workspaceId }}
              title={t("tasks:deck.boards")}
            >
              <LayoutGrid size={16} />
            </Link>
            <ThemeToggleDropdown />
          </div>
        </header>
        {isError ? (
          <Button onClick={() => void refetch()}>
            {t("common:error.tryAgain")}
          </Button>
        ) : !data ? (
          t("common:empty.loading")
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-6 items-stretch">
            <FocusStackWidget
              cards={stack}
              focus={focus}
              select={select}
              open={open}
              actions={actions}
              editable={editable}
              enabled={!dialog}
            />
            <IdeasWidget total={ideas.length} open={() => setDialog("ideas")} />
            <PrepWidget
              cards={active}
              focus={focus}
              open={open}
              actions={actions}
            />
            <MetricStackWidget
              cards={active}
              focus={focus}
              open={open}
              actions={actions}
            />
            <LibraryStackWidget
              records={records}
              paused={paused}
              index={record}
              select={setRecord}
              open={() => setDialog("library")}
            />
          </div>
        )}
        {actions.burst}
      </main>
      <div className="self-end px-5 py-3 font-mono text-[10px] text-muted-foreground/60">
        v{typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : ""}
      </div>
      <Dialog
        open={dialog === "capture" || dialog === "new"}
        onOpenChange={(open) => {
          if (!open) setDialog(undefined);
        }}
      >
        <DialogContent
          bottomStickOnMobile={false}
          className="max-w-sm gap-4 bg-card p-6"
        >
          <DialogTitle>
            {t(dialog === "capture" ? "tasks:deck.capture" : "tasks:deck.new")}
          </DialogTitle>
          <Composer
            voice={dialog === "capture"}
            label={t(
              dialog === "capture" ? "tasks:craft.capture" : "tasks:deck.new",
            )}
            max={255}
            disabled={busy}
            onAdd={(title) =>
              void spawn(title, {
                kind: dialog === "capture" ? "idea" : "matter",
              })
            }
          />
        </DialogContent>
      </Dialog>
      {dialog === "matter" && data && current?.craft && (
        <MatterPopCard
          key={current.id}
          {...props}
          data={data}
          item={current}
          c={current.craft}
          actions={actions}
          close={() => setDialog(undefined)}
        />
      )}
      {(dialog === "ideas" || dialog === "library") && data && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setDialog(undefined);
          }}
        >
          <DialogContent
            bottomStickOnMobile={false}
            initialFocus={false}
            className="max-h-[85dvh] overflow-y-auto bg-card p-6 text-sm shadow-2xl"
          >
            {dialog === "ideas" ? (
              <IdeasPopCard {...props} data={data} ideas={ideas} />
            ) : (
              <LibraryPopCard
                records={records}
                page={record}
                select={setRecord}
                paused={paused}
                actions={actions}
                spawn={spawn}
                disabled={!allowed || busy}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
