import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Overview } from "@/fetchers/craft";
import { Button } from "../ui/button";
import type { Spawn } from "./card-deck-app";
import { Stack } from "./stack";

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
export function LibraryDeck({
  records,
  spawn,
  disabled,
}: {
  records: ReturnType<typeof recordsOf>;
  spawn: Spawn;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [page, select] = useState(0);
  const index = Math.min(page, records.length - 1);
  if (index < 0)
    return (
      <p className="text-center text-muted-foreground">
        {t("tasks:craft.noData")}
      </p>
    );
  const { item, record } = records[index];
  const materials = item.craft?.materials ?? [];
  return (
    <Stack cards={records} index={index} select={select}>
      <article className="flex min-h-[340px] flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-7">
        <span className="font-mono text-xs text-muted-foreground">
          v{record.version}
        </span>
        <h2 className="break-words text-xl font-semibold">{item.title}</h2>
        <blockquote className="whitespace-pre-wrap break-words leading-relaxed">
          {record.methodTakeaway}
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
          disabled={disabled || !record.methodTakeaway.trim()}
          onClick={() =>
            void spawn(item.title, {
              kind: "matter",
              methodology: record.methodTakeaway,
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
    </Stack>
  );
}
