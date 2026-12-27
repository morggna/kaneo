import { Button } from "@/components/ui/button";
import { Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Bar } from "./controls";
import { useTranslation } from "react-i18next";
import type { Item, Overview } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import { AiAction } from "./ai-action";
import { TaskCheck } from "./task-check";
import { met, ratio, stages } from "./model";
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
    <article
      className={`group relative min-w-0 space-y-4 rounded-xl border border-border/70 p-5 transition-all hover:border-border hover:shadow-sm ${c.dormant ? "border-dashed bg-muted/30" : "bg-card"}`}
    >
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <span className="max-w-40 truncate rounded-full bg-muted px-2 py-1">
          {item.projectName}
        </span>
        <Badge
          variant={c.dormant ? "warning" : "success"}
          className="rounded-full px-2"
        >
          {c.dormant
            ? t("tasks:craft.dormant")
            : `0${index + 1} ${t(`tasks:craft.${c.stage}`)}`}{" "}
          · v{c.version}
        </Badge>
        {editable && (
          <Button
            variant="ghost"
            size="icon-xs"
            type="button"
            aria-label={t(
              c.dormant ? "tasks:craft.resume" : "tasks:craft.pause",
            )}
            title={t(c.dormant ? "tasks:craft.resume" : "tasks:craft.pause")}
            className="ml-auto text-muted-foreground transition-opacity pointer-fine:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                taskId: item.id,
                craft: { ...c, dormant: !c.dormant },
              })
            }
          >
            {c.dormant ? <Play /> : <Pause />}
          </Button>
        )}
      </header>
      <div className="flex items-center gap-2">
        {editable && (
          <span className="relative z-10">
            <TaskCheck item={item} />
          </span>
        )}
        <Button
          variant="ghost"
          size="xs"
          type="button"
          className="h-auto min-w-0 shrink whitespace-normal break-words px-0 text-left text-[15px] font-semibold leading-snug text-foreground hover:bg-transparent hover:underline sm:text-[15px]"
          onClick={() => open(item.id)}
        >
          {item.title}
        </Button>
      </div>
      <div className="flex gap-1.5">
        {stages.map((s, i) => (
          <span
            key={s}
            title={`0${i + 1} ${t(`tasks:craft.${s}`)}`}
            className={`h-1 flex-1 rounded-full ${i <= index ? "bg-emerald-500" : "bg-muted"}`}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs tabular-nums">
        <span>{t("tasks:craft.progress")}</span>
        <Bar value={c.progress} muted={c.dormant} className="flex-1" />
        {c.progress}%
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["quant", c.quantMetrics.filter(met).length, c.quantMetrics.length],
            [
              "qual",
              c.qualCriteria.filter((q) => q.done).length,
              c.qualCriteria.length,
            ],
            ["route", completed, total],
          ] as const
        ).map(([key, n, max]) => (
          <span
            key={key}
            className={`rounded-lg px-2.5 py-1.5 text-xs tabular-nums ${max && n === max ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted/50 text-muted-foreground"}`}
          >
            {t(`tasks:craft.${key}`)} {n}/{max}
          </span>
        ))}
      </div>
      {!!c.quantMetrics.length && (
        <div className="grid gap-2">
          {c.quantMetrics.slice(0, 2).map((m) => (
            <div className="flex items-center gap-2 text-xs" key={m.id}>
              <span className="w-1/3 truncate">{m.label}</span>
              <Bar value={ratio(m)} className="h-1 flex-1" muted={!met(m)} />
              <span
                className={
                  met(m)
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-muted-foreground"
                }
              >
                {m.current}/{m.target} {m.unit}
              </span>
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
            <Button
              variant="ghost"
              size="xs"
              key={e.id}
              className={`max-w-full rounded-full px-2 hover:brightness-90 ${{ boosts: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", hinders: "bg-amber-500/10 text-amber-700 dark:text-amber-300", reuses: "bg-blue-500/10 text-blue-700 dark:text-blue-300", blocks: "bg-rose-500/10 text-rose-700 dark:text-rose-300", related: "bg-muted" }[k]}`}
              onClick={() => open(other)}
            >
              <span className="truncate">
                {out ? "↗" : "↙"} {t(`tasks:relations.${k}`)} ·{" "}
                {data.items.find((i) => i.id === other)?.title ?? other}
              </span>
            </Button>
          );
        })}
        <span className="relative z-10 ml-auto">
          <AiAction
            task={item}
            enabled={editable && data.aiEnabled}
            workspaceId={workspaceId}
          />
        </span>
      </div>
      {save.isError && <p role="alert">{t("tasks:craft.error")}</p>}
    </article>
  );
}
