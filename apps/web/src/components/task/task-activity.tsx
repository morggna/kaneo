import { useTranslation } from "react-i18next";
import Activity from "@/components/activity";
import CommentInput from "@/components/activity/comment-input";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import { Timeline } from "@/components/ui/timeline";
import useGetActivitiesByTaskId from "@/hooks/queries/activity/use-get-activities-by-task-id";
import { cn } from "@/lib/cn";
import { useState } from "react";
import { Copy } from "lucide-react";
import { format } from "date-fns";
import useGetTask from "@/hooks/queries/task/use-get-task";
import { isCommentActivity } from "@/components/activity/utils";
import { toast } from "@/lib/toast";

const preference = "kaneo:task-activity:filter";
type Filter = "comments" | "all";

type TaskActivityProps = {
  taskId: string;
  projectId: string;
  className?: string;
};

export function TaskActivity({
  taskId,
  projectId,
  className,
}: TaskActivityProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: task } = useGetTask(taskId);
  const { data: newestFirst } = useGetActivitiesByTaskId(taskId);
  const [filter, setFilter] = useState<Filter>(() => {
    try {
      return localStorage.getItem(preference) === "all" ? "all" : "comments";
    } catch {
      return "comments";
    }
  });
  const all = [...(newestFirst ?? [])].reverse();
  const comments = all.filter(isCommentActivity);
  const activities = filter === "comments" ? comments : all;
  async function copy() {
    if (!task || !newestFirst) return;
    try {
      const notes = comments
        .map(
          (note) =>
            `- **${format(new Date(note.createdAt), "yyyy-MM-dd HH:mm")}**\n  ${note.content?.trim().replace(/\r?\n/g, "\n  ")}`,
        )
        .join("\n");
      const markdown = [
        `# ${task.title}`,
        task.description?.trim(),
        `## ${t("tasks:inline.notes")}`,
        notes,
      ]
        .filter(Boolean)
        .join("\n\n");
      await navigator.clipboard.writeText(markdown);
      toast.success(t("tasks:inline.copied"));
    } catch {
      toast.error(t("tasks:inline.copyError"));
    }
  }

  return (
    <section
      aria-label={t("tasks:detail.activity")}
      className={cn("flex flex-col gap-1", className)}
    >
      <h2 className="sr-only">{t("tasks:detail.activity")}</h2>
      <div className="flex flex-wrap items-center justify-between gap-1 pb-1 text-xs">
        <div className="flex rounded-md bg-muted p-0.5">
          {(["comments", "all"] as const).map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={filter === option}
              className="rounded px-2 py-1 text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
              onClick={() => {
                setFilter(option);
                try {
                  localStorage.setItem(preference, option);
                } catch {
                  /* Storage may be disabled. */
                }
              }}
            >
              {option === "comments"
                ? t("tasks:inline.comments")
                : t("tasks:inline.all")}{" "}
              <span className="rounded-full bg-muted px-1 tabular-nums">
                {option === "comments" ? comments.length : all.length}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!task || !newestFirst}
          className="flex items-center gap-1 rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-50"
          onClick={copy}
        >
          <Copy className="size-3.5" />
          {t("tasks:inline.copy")}
        </button>
      </div>

      {activities.length > 0 ? (
        <Timeline>
          {activities.map((activity, index) => (
            <Activity key={activity.id} activity={activity} step={index + 1} />
          ))}
        </Timeline>
      ) : (
        <p className="px-2 py-1 text-muted-foreground text-xs">
          {filter === "comments"
            ? t("tasks:inline.empty")
            : t("tasks:detail.noActivity")}
        </p>
      )}

      {user?.id && (
        <div className="pt-2">
          <CommentInput taskId={taskId} projectId={projectId} />
        </div>
      )}
    </section>
  );
}
