import { Button } from "@/components/ui/button";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Overview } from "@/fetchers/craft";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import useDeleteTaskRelation from "@/hooks/mutations/task-relation/use-delete-task-relation";
import { RelationTag } from "../task/sections/relation-tag";
import { Bar, Picker } from "./controls";
import { Link2, Trash2, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
const styles = {
  boosts: ["var(--muted-foreground)", ""],
  hinders: ["var(--muted-foreground)", "8 5"],
  reuses: ["var(--muted-foreground)", "2 4"],
  blocks: ["var(--muted-foreground)", ""],
  related: ["var(--muted-foreground)", ""],
} as const;
const kinds = Object.keys(styles) as (keyof typeof styles)[];
export function Graph({
  data,
  open,
  editable,
}: {
  data: Overview;
  open: (id: string) => void;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const prefix = useId();
  const [hover, setHover] = useState("");
  const [ideas, setIdeas] = useState(true);
  const [selection, select] = useState("");
  const [source, setFrom] = useState("");
  const [target, setTo] = useState("");
  const [kind, setKind] = useState<keyof typeof styles>("boosts");
  const create = useCreateTaskRelation();
  const tasks = new Map(data.items.map((i) => [i.id, i]));
  const edges = data.relations.filter(
    (e) =>
      e.relationType !== "subtask" &&
      (ideas ||
        (tasks.get(e.sourceTaskId)?.craft?.kind !== "idea" &&
          tasks.get(e.targetTaskId)?.craft?.kind !== "idea")) &&
      tasks.has(e.sourceTaskId) &&
      tasks.has(e.targetTaskId),
  );
  const ids = new Set(
    data.items
      .filter((i) => i.craft?.kind === "matter" || (ideas && i.craft))
      .map((i) => i.id),
  );
  for (const e of edges) {
    ids.add(e.sourceTaskId);
    ids.add(e.targetTaskId);
  }
  // The query can change while the inspector or builder is open.
  const selected = ids.has(selection) ? selection : "";
  const from = ids.has(source) ? source : "";
  const to = ids.has(target) ? target : "";
  const remove = useDeleteTaskRelation(selected);
  const canLink =
    !!from &&
    !!to &&
    from !== to &&
    !create.isPending &&
    !edges.some(
      (e) =>
        e.sourceTaskId === from &&
        e.targetTaskId === to &&
        e.relationType === kind,
    );
  const incoming = new Set(edges.map((e) => e.targetTaskId)),
    outgoing = new Set(edges.map((e) => e.sourceTaskId));
  const columns: string[][] = [[], [], []];
  for (const id of [...ids].sort()) {
    const task = tasks.get(id);
    const col = task?.craft?.dormant
      ? 2
      : task?.craft?.kind !== "matter" ||
          task.status === "archived" ||
          !incoming.has(id)
        ? 0
        : outgoing.has(id)
          ? 1
          : 2;
    columns[col].push(id);
  }
  const height = Math.max(
    410,
    Math.max(...columns.map((c) => c.length)) * 140 + 48,
  );
  const points = new Map<string, { x: number; y: number; col: number }>();
  columns.forEach((rows, col) =>
    rows.forEach((id, i) =>
      points.set(id, {
        col,
        x: 158 + col * 330,
        y: 24 + ((i + 0.5) * (height - 48)) / rows.length,
      }),
    ),
  );
  const highlight = hover || selected;
  const current = tasks.get(selected);
  const connected = edges.filter(
    (e) => e.sourceTaskId === selected || e.targetTaskId === selected,
  );
  const title = (id: string) => tasks.get(id)?.title;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {kinds.map((k) => (
          <span key={k} className="flex items-center gap-1">
            <svg width="25" height="6" aria-hidden="true">
              <path
                d="M0 3H25"
                stroke={styles[k][0]}
                strokeWidth="2"
                strokeDasharray={styles[k][1]}
              />
            </svg>
            {t(`tasks:relations.${k}`)}
          </span>
        ))}
        <label className="ml-auto flex items-center gap-2">
          <Switch checked={ideas} onCheckedChange={setIdeas} />
          {t("tasks:craft.include")}
        </label>
      </div>
      <div className="max-h-[540px] overflow-auto rounded-xl border bg-muted/20">
        <div
          className="relative mx-auto"
          style={{
            width: 976,
            height,
          }}
        >
          <svg
            width="100%"
            height="100%"
            className="absolute inset-0"
            aria-label={t("tasks:craft.graph")}
          >
            <defs>
              {kinds.map((k) => (
                <marker
                  key={k}
                  id={`${prefix}-${k}`}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0 0L6 3L0 6Z" fill={styles[k][0]} />
                </marker>
              ))}
            </defs>
            {edges.map((e) => {
              const a = points.get(e.sourceTaskId),
                b = points.get(e.targetTaskId),
                k = e.relationType;
              if (!a || !b || k === "subtask") return null;
              const same = a.col === b.col;
              const sign = same ? (a.col === 0 ? -1 : 1) : Math.sign(b.x - a.x);
              const offset = (kinds.indexOf(k) - 2) * 10;
              const x1 = a.x + sign * 104,
                x2 = b.x + (same ? sign : -sign) * 104;
              const y1 = a.y + offset,
                y2 = b.y + offset;
              const bend = sign * (same ? 48 + offset : 62);
              const active =
                highlight === e.sourceTaskId || highlight === e.targetTaskId;
              const long = Math.abs(a.col - b.col) === 2;
              const d = long
                ? `M${x1} ${y1} C${x1 + bend} ${y1} ${x1 + bend} 24 488 24 S${x2 - bend} ${y2} ${x2} ${y2}`
                : `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 + (same ? bend : -bend)} ${y2} ${x2} ${y2}`;
              return (
                <g key={e.id} opacity={!highlight || active ? 1 : 0.16}>
                  <path
                    data-edge={k}
                    d={d}
                    stroke={styles[k][0]}
                    fill="none"
                    strokeDasharray={styles[k][1]}
                    strokeWidth={active ? 2.5 : 1.6}
                    markerEnd={`url(#${prefix}-${k})`}
                  />
                  {active && (
                    <text
                      x={same ? x1 + 0.75 * bend : (x1 + x2) / 2}
                      y={long ? 20 : (y1 + y2) / 2 - 4}
                      textAnchor="middle"
                      className="text-[11px] font-medium"
                      fill={styles[k][0]}
                      stroke="var(--card)"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {t(`tasks:relations.${k}`)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {[...points].map(([id, p]) => {
            const task = tasks.get(id);
            if (!task) return null;
            const c = task.craft;
            return (
              <Button
                key={id}
                variant="outline"
                data-layer={p.col}
                aria-label={task.title}
                title={task.title}
                aria-pressed={selected === id}
                style={{ left: p.x - 104, top: p.y - 43 }}
                className="absolute grid h-[86px] w-[208px] grid-cols-1 gap-1 rounded-xl border-border bg-card px-3.5 py-2.5 text-left shadow-xs transition-all hover:bg-card hover:shadow-sm aria-pressed:ring-2 aria-pressed:ring-ring sm:h-[86px] dark:bg-card"
                onMouseEnter={() => setHover(id)}
                onMouseLeave={() => setHover("")}
                onClick={() => {
                  select(selected === id ? "" : id);
                  setFrom(id);
                }}
              >
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${c?.dormant ? "bg-amber-500" : c?.kind === "matter" ? "bg-emerald-500" : "bg-slate-400"}`}
                  />
                  <Badge variant="secondary" className="max-w-20 shrink">
                    <span className="truncate">{task.projectName}</span>
                  </Badge>
                  <span className="ml-auto tabular-nums">
                    {c?.dormant
                      ? t("tasks:craft.dormant")
                      : c?.kind === "matter"
                        ? `v${c.version} · ${c.progress}%`
                        : t(c ? "tasks:craft.idea" : "tasks:craft.task")}
                  </span>
                </span>
                <span className="truncate text-[13px] font-medium">
                  {task.title}
                </span>
                <Bar
                  value={c?.progress ?? 0}
                  muted={c?.dormant}
                  className="h-[3px]"
                />
              </Button>
            );
          })}
        </div>
      </div>
      {selected && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-3">
            <strong>{title(selected)}</strong>
            {current?.craft?.kind === "matter" && (
              <span>
                {t(`tasks:craft.${current.craft.stage}`)} ·{" "}
                {current.craft.progress}%
              </span>
            )}
            <Button
              variant="ghost"
              size="xs"
              type="button"

              onClick={() => open(selected)}
            >
              <ArrowUpRight />
              {t("tasks:craft.open")}
            </Button>
          </div>
          {connected.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              {title(e.sourceTaskId)} →{" "}
              {e.relationType !== "subtask" &&
                tasks.has(e.sourceTaskId) &&
                tasks.has(e.targetTaskId) && (
                  <RelationTag kind={e.relationType} />
                )}{" "}
              {title(e.targetTaskId)}
              {editable && (
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"

                  disabled={remove.isPending}
                  onClick={() => remove.mutate(e.id)}
                >
                  <Trash2 />
                  {t("common:actions.delete")}
                </Button>
              )}
            </div>
          ))}
        </section>
      )}
      {editable && (
        <div className="grid gap-2 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_8rem_1fr_auto]">
          {(["from", "kind", "to"] as const).map((key) =>
            key === "kind" ? (
              <Picker
                key={key}
                label={t("tasks:craft.link")}
                value={kind}
                change={(v) => setKind(v as keyof typeof styles)}
                options={kinds.map((value) => ({
                  value,
                  label: t(`tasks:relations.${value}`),
                }))}
              />
            ) : (
              <Picker
                key={key}
                label={t(`tasks:craft.${key}`)}
                value={key === "from" ? from : to}
                change={key === "from" ? setFrom : setTo}
                options={[...ids].map((value) => ({
                  value,
                  label: title(value) ?? value,
                }))}
              />
            ),
          )}
          <Button
            size="sm"
            disabled={!canLink}
            onClick={() => {
              if (!canLink) return;
              create.mutate(
                { sourceTaskId: from, targetTaskId: to, relationType: kind },
                { onSuccess: () => select(from) },
              );
            }}
          >
            <Link2 />
            {t("tasks:craft.link")}
          </Button>
        </div>
      )}
      {(create.isError || remove.isError) && (
        <p role="alert">{t("tasks:craft.error")}</p>
      )}
    </div>
  );
}
