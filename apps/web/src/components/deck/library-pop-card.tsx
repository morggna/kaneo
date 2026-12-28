import type { Item } from "@/fetchers/craft";
import type { Actions } from "./use-matter-actions";
import { DialogTitle } from "../ui/dialog";
import { Flip } from "./widget";
import { useTranslation } from "react-i18next";
import type { Overview } from "@/fetchers/craft";
import { Button } from "../ui/button";
import type { Spawn } from "./card-deck-app";

export function recordsOf(data: Overview) {
  return data.items
    .flatMap((item) =>
      item.craft?.kind === "matter"
        ? item.craft.precipitations.map((record) => ({
            item,
            record,
            title: item.title,
            id: `${item.id}:${record.id}`,
          }))
        : [],
    )
    .sort((a, b) => b.record.archivedAt.localeCompare(a.record.archivedAt));
}
export function LibraryPopCard({
  page,
  select,
  paused,
  actions,
  records,
  spawn,
  disabled,
}: {
  page: number;
  select: (index: number) => void;
  paused: Item[];
  actions: Actions;
  records: ReturnType<typeof recordsOf>;
  spawn: Spawn;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const index = Math.min(page, records.length - 1);
  const entry = records[index];
  const materials = entry?.item.craft?.materials ?? [];
  return (
    <div className="space-y-5">
      <DialogTitle>{t("tasks:deck.library")}</DialogTitle>
      {entry && (
        <article className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-muted-foreground">
              {index + 1}/{records.length} · v{entry.record.version}
            </span>
            <Flip total={records.length} index={index} select={select} />
          </div>
          <h2 className="break-words text-xl font-semibold">
            {entry.item.title}
          </h2>
          <blockquote className="whitespace-pre-wrap break-words leading-relaxed">
            {entry.record.methodTakeaway}
          </blockquote>
          {!!materials.length && (
            <details className="text-xs text-muted-foreground">
              <summary>
                {t("tasks:deck.prep", { total: materials.length })}
              </summary>
              {materials.map((m) => (
                <p className="mt-2 break-words" key={m.id}>
                  {m.text}
                </p>
              ))}
            </details>
          )}
          <Button
            className="mt-auto"
            disabled={disabled || !entry.record.methodTakeaway.trim()}
            onClick={() =>
              void spawn(entry.item.title, {
                kind: "matter",
                methodology: entry.record.methodTakeaway,
                materials: materials.map(({ text, sourceTaskId }) => ({
                  id: crypto.randomUUID(),
                  text,
                  sourceTaskId,
                  done: false,
                })),
              })
            }
          >
            {t("tasks:deck.spawn")}
          </Button>
        </article>
      )}
      <h3 className="font-medium">{t("tasks:deck.later")}</h3>
      {paused.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-2">
          <span className="truncate">{i.title}</span>
          <Button
            size="xs"
            variant="outline"
            disabled={actions.disabled}
            onClick={() =>
              void actions.change(i.id, () => ({ dormant: false }))
            }
          >
            {t("tasks:deck.resume")}
          </Button>
        </div>
      ))}
      {!paused.length && (
        <p className="text-muted-foreground">{t("tasks:craft.noData")}</p>
      )}
    </div>
  );
}
