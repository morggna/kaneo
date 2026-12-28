import { Link } from "@tanstack/react-router";
import { LayoutGrid, Mic, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import type { Craft, Overview } from "@/fetchers/craft";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { ThemeToggleDropdown } from "../theme-toggle-dropdown";
import { Composer } from "../craft/composer";
import { inboxOf, openIdeas } from "../craft/model";
import { MatterDeck } from "./matter-deck";
import { IdeasDeck } from "./ideas-deck";
import { LibraryDeck, recordsOf } from "./library-deck";

export type DeckProps = {
  workspaceId: string;
  data: Overview;
  editable: boolean;
  show: (id: string) => void;
};
export type Spawn = (title: string, craft: Partial<Craft>) => Promise<void>;
export function CardDeckApp({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useGetWorkspaceCraft(workspaceId, true);
  const [tab, setTab] = useState<"cards" | "ideas" | "library">("cards");
  const [front, select] = useState("");
  const [dialog, setDialog] = useState<"capture" | "new">();
  const { canUpdateTasks, canCreateTasks } = useWorkspacePermission();
  const editable = canUpdateTasks();
  const create = useCreateTask();
  const save = useSaveCraft(workspaceId);
  const inbox = data && inboxOf(data);
  const allowed = editable && canCreateTasks() && !!inbox;
  const busy = create.isPending || save.isPending;
  function show(id: string) {
    select(id);
    setTab("cards");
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
      await save.mutateAsync({ taskId: task.id, craft });
      setDialog(undefined);
      if (!idea) show(task.id);
      toast.success(t(idea ? "tasks:craft.captured" : "tasks:craft.saved"));
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  };
  const cards = (data?.items ?? [])
    .filter(
      (i) =>
        i.craft?.kind === "matter" && !i.isCompleted && i.status !== "archived",
    )
    .sort((a, b) => Number(a.craft?.dormant) - Number(b.craft?.dormant));
  const ideas = data ? openIdeas(data) : [];
  const records = data ? recordsOf(data) : [];
  const counts = {
    cards: cards.length,
    ideas: ideas.length,
    library: records.length,
  };
  const add = allowed && (
    <Button size="xs" variant="ghost" onClick={() => setDialog("new")}>
      <Plus />
      {t("tasks:deck.new")}
    </Button>
  );
  const props = { workspaceId, editable, show };
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <div className="inline-flex gap-0.5 rounded-lg bg-muted p-1">
          {(["cards", "ideas", "library"] as const).map((k) => (
            <Button
              key={k}
              variant="ghost"
              size="xs"
              aria-pressed={tab === k}
              className="px-1 text-xs text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs sm:px-3"
              onClick={() => setTab(k)}
            >
              {t(`tasks:deck.${k}`)}
              <span className="text-[11px] tabular-nums opacity-60">
                {counts[k]}
              </span>
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <Button
            size="sm"
            disabled={!allowed}
            className="rounded-full max-sm:gap-1 max-sm:px-2 max-sm:text-xs"
            onClick={() => setDialog("capture")}
          >
            <Mic />
            {t("tasks:deck.capture")}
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
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[500px] text-sm">
          {isError ? (
            <Button onClick={() => void refetch()}>
              {t("common:error.tryAgain")}
            </Button>
          ) : !data ? (
            t("common:empty.loading")
          ) : tab === "cards" ? (
            <MatterDeck
              {...props}
              data={data}
              cards={cards}
              front={front}
              add={add}
            />
          ) : tab === "ideas" ? (
            <IdeasDeck {...props} data={data} ideas={ideas} />
          ) : (
            <LibraryDeck
              records={records}
              spawn={spawn}
              disabled={!allowed || busy}
            />
          )}
        </div>
      </main>
      <div className="self-end px-5 py-3 font-mono text-[10px] text-muted-foreground/60">
        v{typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : ""}
      </div>
      <Dialog
        open={!!dialog}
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
    </div>
  );
}
