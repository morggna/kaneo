import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { craftAiPrompt, type PromptTask } from "@/lib/craft-ai-prompt";
import { toast } from "@/lib/toast";
export function AiAction({
  task,
  workspaceId,
}: {
  task: PromptTask;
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
  const style = "text-violet-700 dark:text-violet-300 hover:bg-violet-500/10";
  return matter ? (
    <Select
      value={null}
      onValueChange={(v: string | null) => {
        if (v === "review" || v === "note") void copy(v);
      }}
    >
      <SelectTrigger
        size="sm"
        className={`w-auto min-w-0 border-transparent bg-transparent shadow-none sm:text-xs ${style}`}
        aria-label={t("tasks:craft.ai")}
      >
        <Sparkles />
        {t("tasks:craft.ai")}
      </SelectTrigger>
      <SelectContent>
        {(["review", "note"] as const).map((k) => (
          <SelectItem key={k} value={k}>
            {t(`tasks:craft.${k}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : (
    <Button
      variant="ghost"
      size="xs"
      className={style}
      onClick={() => void copy("plan")}
    >
      <Sparkles />
      {t("tasks:craft.plan")}
    </Button>
  );
}
