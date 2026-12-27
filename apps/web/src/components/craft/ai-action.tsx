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
  return (
    <span className="inline-flex items-center gap-1 text-xs text-violet-600 dark:text-violet-300">
      <Sparkles size={14} />
      {matter ? (
        <select
          className="max-w-24 bg-transparent"
          aria-label={t("tasks:craft.ai")}
          value=""
          onChange={(e) =>
            void copy(e.target.value === "review" ? "review" : "note")
          }
        >
          <option disabled value="">
            {t("tasks:craft.ai")}
          </option>
          <option value="review">{t("tasks:craft.review")}</option>
          <option value="note">{t("tasks:craft.note")}</option>
        </select>
      ) : (
        <button type="button" onClick={() => void copy("plan")}>
          {t("tasks:craft.plan")}
        </button>
      )}
    </span>
  );
}
