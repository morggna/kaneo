import { DialogTitle } from "../ui/dialog";
import { ArrowUpRight, Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getTaskCraft, type Item } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import { Button } from "../ui/button";
import { TaskCheck } from "../craft/task-check";
import { Review } from "../craft/ai-synthesize-dialog";
import type { DeckProps } from "./card-deck-app";

export function IdeasPopCard({
  data,
  workspaceId,
  ideas,
  editable,
  show,
}: DeckProps & { ideas: Item[] }) {
  const { t } = useTranslation();
  const [review, open] = useState(false);
  const save = useSaveCraft(workspaceId);
  const { canCreateTasks } = useWorkspacePermission();
  async function promote(taskId: string) {
    try {
      const { craft } = await getTaskCraft(taskId);
      if (craft && craft.kind !== "idea") throw new Error("Changed idea");
      await save.mutateAsync({ taskId, craft: { ...craft, kind: "matter" } });
      show(taskId);
    } catch {
      toast.error(t("tasks:craft.error"));
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        t("tasks:craft.discuss", { workspaceId }),
      );
      toast.success(t("tasks:craft.copiedOther"));
    } catch {
      toast.error(t("tasks:craft.error"));
    }
  }
  return (
    <article className="w-full space-y-5">
      <header className="flex flex-wrap items-center gap-2">
        <DialogTitle className="mr-auto w-full pr-6">
          {t("tasks:deck.count", { total: ideas.length })}
        </DialogTitle>
        <Button
          size="sm"
          disabled={
            !ideas.length || !data.aiEnabled || !editable || !canCreateTasks()
          }
          onClick={() => open(true)}
        >
          {t("tasks:deck.merge")}
        </Button>
        <Button size="xs" variant="ghost" onClick={() => void copy()}>
          <Copy />
          {t("tasks:deck.copy")}
        </Button>
      </header>
      {review && (
        <Review
          deck
          workspaceId={workspaceId}
          data={data}
          close={() => open(false)}
        />
      )}
      <ul className="max-h-[55dvh] divide-y divide-border/60 overflow-y-auto">
        {ideas.map((item) => (
          <li key={item.id} className="group flex items-center gap-3 py-3">
            {editable && <TaskCheck item={item} />}
            <span className="min-w-0 flex-1 break-words">{item.title}</span>
            {editable && (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t("tasks:craft.promote")}
                disabled={save.isPending}
                className="sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                onClick={() => void promote(item.id)}
              >
                <ArrowUpRight />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!ideas.length && (
        <p className="text-muted-foreground">{t("tasks:craft.subtitle")}</p>
      )}
    </article>
  );
}
