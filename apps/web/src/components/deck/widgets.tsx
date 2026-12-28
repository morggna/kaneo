import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Plus } from "lucide-react";
import type { Item } from "@/fetchers/craft";
import { ratio, met } from "../craft/model";
import { TaskCheck } from "../craft/task-check";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";
import { Button } from "../ui/button";
import type { Actions } from "./use-matter-actions";
import type { recordsOf } from "./library-pop-card";
import { Widget, Flip, Bar, useArrows } from "./widget";
function progress({ craft: c, subtaskCounts: n }: Item) {
  if (!c) return 0;
  const parts: number[] = [];
  for (const rows of [c.materials, c.qualCriteria])
    if (rows.length)
      parts.push(rows.filter((row) => row.done).length / rows.length);
  if (n.total) parts.push(n.completed / n.total);
  if (c.quantMetrics.length)
    parts.push(
      c.quantMetrics.reduce((s, m) => s + ratio(m), 0) /
        100 /
        c.quantMetrics.length,
    );
  return parts.length
    ? Math.round((100 * parts.reduce((a, b) => a + b, 0)) / parts.length)
    : c.progress;
}
type Props = {
  cards: Item[];
  focus?: Item;
  open: (id?: string) => void;
  actions: Actions;
};
const amber =
  "shrink-0 rounded-full bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-400";
const green =
  "shrink-0 rounded-full bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-400";
const neutral =
  "shrink-0 rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground";
export function FocusStackWidget({
  cards,
  focus,
  select,
  open,
  actions,
  editable,
  enabled,
}: Props & {
  select: (id: string) => void;
  editable: boolean;
  enabled: boolean;
}) {
  const { t } = useTranslation();
  const index = focus ? cards.indexOf(focus) : 0;
  const flip = (i: number) => select(cards[i].id);
  useArrows(enabled, cards.length, index, flip);
  const c = focus?.craft;
  const prep = c?.materials.find((m) => !m.done);
  const step = focus?.nextStep;
  const pct = focus ? progress(focus) : 0;
  return (
    <Widget
      stack
      span="col-span-2 sm:col-span-4"
      open={() => open(focus?.id)}
      label={
        t("tasks:deck.focus") +
        (c ? ` · ${index + 1}/${cards.length} · v${c.version}` : "")
      }
      controls={
        <div className="relative flex max-w-[45%] items-center gap-1">
          <div className="flex overflow-x-auto">
            {cards.map((item, i) => (
              <button
                key={item.id}
                type="button"
                title={item.title}
                aria-current={index === i}
                className="p-1 py-2"
                onClick={(e) => {
                  e.stopPropagation();
                  flip(i);
                }}
              >
                <span
                  className={`block h-1.5 rounded-full ${i === index ? "w-4 bg-foreground" : "w-1.5 bg-muted-foreground/30"}`}
                />
              </button>
            ))}
          </div>
          <Flip total={cards.length} index={index} select={flip} />
        </div>
      }
    >
      {focus && c ? (
        <>
          <div className="space-y-1">
            <h2 className="truncate text-base font-semibold sm:text-lg">
              {focus.title}
            </h2>
            <p className="truncate text-muted-foreground">
              {c.qualCriteria[0]?.text}
            </p>
          </div>
          <div className="mt-auto flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
            <Bar value={pct} label={focus.title} />
            {pct}%
          </div>
          <div className="flex min-h-10 items-center gap-2 rounded-xl bg-muted/40 px-2 py-1 text-sm">
            {prep ? (
              <>
                <span className={amber}>{t("tasks:craft.pool")}</span>
                <CompletionCheckbox
                  checked={false}
                  label={prep.text}
                  disabled={actions.disabled}
                  onToggle={() => actions.check(focus.id, prep)}
                />
                <span className="truncate">{prep.text}</span>
              </>
            ) : step ? (
              <>
                <span className={neutral}>{t("tasks:craft.nextStep")}</span>
                {editable && <TaskCheck key={step.id} item={step} />}
                <span className="truncate">{step.title}</span>
              </>
            ) : (
              <>
                <span className={green}>{t("tasks:deck.through")}</span>
                <span className="truncate text-muted-foreground">
                  {t("tasks:deck.reflect")}
                </span>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">{t("tasks:craft.empty")}</p>
      )}
    </Widget>
  );
}
export function IdeasWidget({
  total,
  open,
}: {
  total: number;
  open: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Widget
      span="col-span-1 sm:col-span-2"
      open={open}
      label={t("tasks:deck.ideas")}
      controls={<span className={neutral}>{t("tasks:deck.sort")}</span>}
    >
      <div className="my-auto">
        <p className="text-3xl font-bold tabular-nums">{total}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("tasks:deck.waiting")}
        </p>
      </div>
      <p className="flex items-center gap-1 text-xs">
        {t("tasks:deck.combine")}
        <ArrowUpRight size={14} />
      </p>
    </Widget>
  );
}
export function PrepWidget({ cards, focus, open, actions }: Props) {
  const { t } = useTranslation();
  const rows = cards
    .flatMap((item) => item.craft?.materials.map((m) => ({ item, m })) ?? [])
    .sort((a, b) => Number(!!a.m.done) - Number(!!b.m.done));
  const total = rows.filter((r) => !r.m.done).length;
  return (
    <Widget
      span="col-span-2 sm:col-span-2"
      open={() => open(total ? rows[0].item.id : focus?.id)}
      label={t("tasks:craft.pool")}
      controls={
        <span className={total ? amber : green}>
          {total ? t("tasks:deck.remaining", { total }) : t("tasks:deck.ready")}
        </span>
      }
    >
      <div className="space-y-1">
        {rows.slice(0, 3).map(({ item, m }) => (
          <div className="flex items-center gap-1.5" key={`${item.id}:${m.id}`}>
            <CompletionCheckbox
              checked={!!m.done}
              disabled={actions.disabled}
              label={m.text}
              onToggle={() => actions.check(item.id, m)}
            />
            <span
              className={`truncate ${m.done ? "text-muted-foreground line-through" : ""}`}
            >
              {m.text}
            </span>
          </div>
        ))}
        {!rows.length && (
          <p className="text-muted-foreground">{t("tasks:deck.addPrep")}</p>
        )}
      </div>
    </Widget>
  );
}
export function MetricStackWidget({ cards, focus, open, actions }: Props) {
  const { t } = useTranslation();
  const [page, select] = useState(0);
  const rows = cards.flatMap(
    (item) => item.craft?.quantMetrics.map((m) => ({ item, m })) ?? [],
  );
  const index = page % (rows.length || 1);
  const row = rows[index];
  const m = row?.m;
  return (
    <Widget
      stack
      span="col-span-1 max-sm:col-start-2 max-sm:row-start-2 sm:col-span-2"
      open={() => open(row?.item.id ?? focus?.id)}
      label={t("tasks:deck.quant")}
      controls={<Flip total={rows.length} index={index} select={select} />}
    >
      {m ? (
        <>
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-xs tabular-nums text-muted-foreground">
              <strong className="text-2xl text-foreground sm:text-3xl">
                {m.current}
              </strong>{" "}
              / {m.target} {m.unit}
            </span>
            <Button
              className="h-7 w-7"
              size="icon-xs"
              variant="outline"
              aria-label={`${m.label} +`}
              disabled={actions.disabled}
              onClick={(e) => {
                e.stopPropagation();
                actions.nudge(row.item.id, m.id, 1, e.currentTarget);
              }}
            >
              <Plus />
            </Button>
          </div>
          <Bar value={ratio(m)} label={m.label} done={met(m)} />
          <p className="mt-auto truncate text-xs">
            {m.label}{" "}
            <span className="text-muted-foreground">· {row.item.title}</span>
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">{t("tasks:deck.setMetric")}</p>
      )}
    </Widget>
  );
}
export function LibraryStackWidget({
  records,
  paused,
  index,
  select,
  open,
}: {
  records: ReturnType<typeof recordsOf>;
  paused: Item[];
  index: number;
  select: (i: number) => void;
  open: () => void;
}) {
  const { t } = useTranslation();
  const page = Math.min(index, records.length - 1);
  const entry = records[page];
  return (
    <Widget
      stack
      span="col-span-2 sm:col-span-2"
      open={open}
      label={
        entry
          ? `${t("tasks:deck.experience")} · ${page + 1}/${records.length}`
          : t("tasks:deck.paused", { total: paused.length })
      }
      controls={<Flip total={records.length} index={page} select={select} />}
    >
      <div className="space-y-1">
        <h2 className="truncate font-semibold">
          {entry?.title ?? paused[0]?.title ?? t("tasks:deck.library")}
        </h2>
        <p className="line-clamp-2 break-words text-xs leading-relaxed text-muted-foreground">
          {entry?.record.methodTakeaway ??
            paused[0]?.craft?.methodology ??
            t("tasks:craft.noData")}
        </p>
      </div>
      <p className="mt-auto flex items-center gap-1 text-xs text-muted-foreground">
        <span className="truncate">
          {entry &&
            `${t("tasks:deck.prep", { total: entry.item.craft?.materials.length })} · `}
          {t("tasks:deck.held", { total: paused.length })}
        </span>
        <ArrowUpRight size={14} />
      </p>
    </Widget>
  );
}
