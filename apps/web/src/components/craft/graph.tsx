import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Overview } from "@/fetchers/craft";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import useDeleteTaskRelation from "@/hooks/mutations/task-relation/use-delete-task-relation";
import { RelationTag } from "../task/sections/relation-tag";
import { action, field, primary } from "./model";
const styles = {
  boosts: ["#10b981", ""],
  hinders: ["#d97706", "8 5"],
  reuses: ["#3b82f6", "2 4"],
  blocks: ["#f43f5e", ""],
  related: ["#94a3b8", ""],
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
  const [ideas, setIdeas] = useState(false);
  const [selection, select] = useState("");
  const [source, setFrom] = useState("");
  const [target, setTo] = useState("");
  const [kind, setKind] = useState<keyof typeof styles>("boosts");
  const create = useCreateTaskRelation();
  const tasks = new Map(data.items.map((i) => [i.id, i]));
  const edges = data.relations.filter(
    (e) =>
      e.relationType !== "subtask" &&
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
  const canLink = !!from && !!to && from !== to && !create.isPending;
  const columns = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(ids.size))));
  const points = new Map(
    [...ids]
      .sort()
      .map((id, i) => [
        id,
        { x: 116 + (i % columns) * 236, y: 64 + Math.floor(i / columns) * 118 },
      ]),
  );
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
        <label className="ml-auto">
          <input
            type="checkbox"
            checked={ideas}
            onChange={(e) => setIdeas(e.target.checked)}
          />{" "}
          {t("tasks:craft.include")}
        </label>
      </div>
      <div className="h-[420px] overflow-auto rounded-2xl border bg-muted/20">
        <div
          className="relative mx-auto"
          style={{
            width: columns * 236,
            height: Math.max(410, Math.ceil(ids.size / columns) * 118),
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
              const y = a.y === b.y ? -1 : Math.sign(b.y - a.y);
              const end = b.y + (a.y === b.y ? -24 : -24 * y);
              const mid = a.y === b.y ? a.y - 66 : (a.y + b.y) / 2;
              const offset = (kinds.indexOf(k) - 2) * 7;
              return (
                <path
                  key={e.id}
                  data-edge={k}
                  d={`M${a.x + offset} ${a.y + y * 23} C${a.x + offset} ${mid + offset} ${b.x + offset} ${mid + offset} ${b.x + offset} ${end}`}
                  fill="none"
                  stroke={styles[k][0]}
                  strokeDasharray={styles[k][1]}
                  strokeWidth={selected && connected.includes(e) ? 3 : 2}
                  opacity={!selected || connected.includes(e) ? 1 : 0.13}
                  markerEnd={`url(#${prefix}-${k})`}
                />
              );
            })}
          </svg>
          {[...points].map(([id, p]) => (
            <button
              key={id}
              type="button"
              style={{ left: p.x - 88, top: p.y - 23 }}
              className="absolute h-[46px] w-44 truncate rounded-xl border bg-background px-3 text-sm shadow-sm aria-pressed:ring-2 aria-pressed:ring-emerald-500"
              title={title(id)}
              aria-pressed={selected === id}
              onClick={() => {
                select(selected === id ? "" : id);
                setFrom(id);
              }}
            >
              {title(id)}
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <section className="space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <strong>{title(selected)}</strong>
            {current?.craft && (
              <span>
                {t(`tasks:craft.${current.craft.stage}`)} ·{" "}
                {current.craft.progress}%
              </span>
            )}
            <button
              type="button"
              className={action}
              onClick={() => open(selected)}
            >
              {t("tasks:craft.open")}
            </button>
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
                <button
                  type="button"
                  className={action}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(e.id)}
                >
                  {t("common:actions.delete")}
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          {(["from", "kind", "to"] as const).map((key) =>
            key === "kind" ? (
              <select
                key={key}
                className={field}
                aria-label={t("tasks:craft.link")}
                value={kind}
                onChange={(e) => setKind(e.target.value as keyof typeof styles)}
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {t(`tasks:relations.${k}`)}
                  </option>
                ))}
              </select>
            ) : (
              <select
                key={key}
                className={`${field} max-w-56 flex-1`}
                aria-label={t(`tasks:craft.${key}`)}
                value={key === "from" ? from : to}
                onChange={(e) =>
                  (key === "from" ? setFrom : setTo)(e.target.value)
                }
              >
                <option value="">{t(`tasks:craft.${key}`)}</option>
                {[...ids].map((id) => (
                  <option key={id} value={id}>
                    {title(id)}
                  </option>
                ))}
              </select>
            ),
          )}
          <button
            type="button"
            className={primary}
            disabled={!canLink}
            onClick={() => {
              if (!canLink) return;
              create.mutate(
                { sourceTaskId: from, targetTaskId: to, relationType: kind },
                { onSuccess: () => select(from) },
              );
            }}
          >
            {t("tasks:craft.link")}
          </button>
        </div>
      )}
      {(create.isError || remove.isError) && (
        <p role="alert">{t("tasks:craft.error")}</p>
      )}
    </div>
  );
}
