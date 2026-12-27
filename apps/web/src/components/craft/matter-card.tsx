import { useTranslation } from "react-i18next";
import type { Item, Overview } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import { AiAction } from "./ai-action";
import { TaskCheck } from "./task-check";
import { action, met, ratio, stages } from "./model";
export function MatterCard({
  item,
  data,
  workspaceId,
  open,
  editable,
}: {
  item: Item;
  data: Overview;
  workspaceId: string;
  open: (id: string) => void;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const save = useSaveCraft(workspaceId, item.id);
  const c = item.craft;
  if (!c) return null;
  const index = stages.indexOf(c.stage);
  const { completed, total } = item.subtaskCounts;
  return (
    <article className="relative space-y-4 rounded-2xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md bg-muted px-2 py-1">
          {item.projectName}
        </span>
        <span className="text-emerald-600 dark:text-emerald-400">
          0{index + 1} {t(`tasks:craft.${c.stage}`)} · v{c.version}
        </span>
        {editable && (
          <button
            type="button"
            className={`${action} relative z-10 ml-auto`}
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                taskId: item.id,
                craft: { ...c, dormant: !c.dormant },
              })
            }
          >
            {t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
          </button>
        )}
      </header>
      <div className="flex items-center gap-2">
        {editable && (
          <span className="relative z-10">
            <TaskCheck item={item} />
          </span>
        )}
        <button
          type="button"
          className="break-all text-left text-lg font-semibold after:absolute after:inset-0"
          onClick={() => open(item.id)}
        >
          {item.title}
        </button>
      </div>
      <div className="flex gap-1">
        {stages.map((s, i) => (
          <span
            key={s}
            className={`h-1 flex-1 rounded-full ${i <= index ? "bg-emerald-500" : "bg-muted"}`}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs tabular-nums">
        <span>{t("tasks:craft.progress")}</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-linear-to-r from-teal-400 to-emerald-600 transition-all duration-500"
            style={{ width: `${c.progress}%` }}
          />
        </div>
        {c.progress}%
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span>
          {t("tasks:craft.quant")} {c.quantMetrics.filter(met).length}/
          {c.quantMetrics.length}
        </span>
        <span>
          {t("tasks:craft.qual")} {c.qualCriteria.filter((q) => q.done).length}/
          {c.qualCriteria.length}
        </span>
        <span>
          {t("tasks:craft.route")} {completed}/{total}
        </span>
      </div>
      {!!c.quantMetrics.length && (
        <div className="grid gap-1">
          {c.quantMetrics.map((m) => (
            <div className="flex items-center gap-2 text-xs" key={m.id}>
              <span className="w-1/3 truncate">{m.label}</span>
              <progress
                className="h-1 flex-1 accent-teal-500"
                value={ratio(m)}
                max={100}
              />
              {m.current}/{m.target} {m.unit}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {data.relations.map((e) => {
          const k = e.relationType;
          if (
            k === "subtask" ||
            (e.sourceTaskId !== item.id && e.targetTaskId !== item.id)
          )
            return null;
          const out = e.sourceTaskId === item.id;
          const other = out ? e.targetTaskId : e.sourceTaskId;
          return (
            <span className="rounded-full bg-muted px-2 py-1" key={e.id}>
              {out ? "↗" : "↙"} {t(`tasks:relations.${k}`)}:{" "}
              {data.items.find((i) => i.id === other)?.title ?? other}
            </span>
          );
        })}
        <span className="relative z-10 ml-auto">
          <AiAction task={item} workspaceId={workspaceId} />
        </span>
      </div>
      {save.isError && <p role="alert">{t("tasks:craft.error")}</p>}
    </article>
  );
}
