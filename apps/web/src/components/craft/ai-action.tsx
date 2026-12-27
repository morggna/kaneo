import { Button } from "@/components/ui/button";
import { AiPlanDialog } from "./ai-plan-dialog";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { craftAiPrompt, type PromptTask } from "@/lib/craft-ai-prompt";
import { toast } from "@/lib/toast";
export function AiAction({
  task,
  workspaceId,
  enabled,
}: {
  task: PromptTask & { projectId: string; status: string };
  enabled: boolean;
  workspaceId: string;
}) {
  const { t } = useTranslation();
  const matter = task.craft?.kind === "matter";
  async function copy(mode: "plan" | "review" | "note") {
    try {
      await navigator.clipboard.writeText(
        craftAiPrompt(task, workspaceId, mode),
      );
      toast.success(
        t(mode === "plan" ? "tasks:craft.copied" : "tasks:craft.copiedOther"),
      );
    } catch {
      toast.error(t("tasks:craft.error"));
    }
  }
  const style = "text-muted-foreground";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <AiPlanDialog
        key={task.id}
        task={task}
        workspaceId={workspaceId}
        enabled={enabled}
      />
      {matter && (
        <Button
          variant="ghost"
          size="xs"
          type="button"
          className={style}
          onClick={() => void copy(matter ? "review" : "plan")}
        >
          <Copy />
          {t("tasks:craft.deepChat")}
        </Button>
      )}
    </span>
  );
}
