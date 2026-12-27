import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Item, Overview } from "@/fetchers/craft";
import { Button } from "@/components/ui/button";
import { DraftRows, Preview, ProposalButton } from "./proposal";
import { Thinking } from "./thinking";
import { useTriage } from "./use-triage";
import { useApplyProposal } from "./use-apply-proposal";
type Props = { workspaceId: string; ideas: Item[]; data: Overview };
export function AiTriageDialog(props: Props) {
  const { t } = useTranslation();
  const title = t("tasks:craft.triage");
  return (
    <ProposalButton
      title={title}
      enabled={props.data.aiEnabled && props.ideas.length > 0}
    >
      {(close) => <TriagePreview {...props} title={title} close={close} />}
    </ProposalButton>
  );
}
function TriagePreview({
  workspaceId,
  ideas,
  data,
  title,
  close,
}: Props & { title: string; close: () => void }) {
  const { t, i18n } = useTranslation();
  const { digest } = useApplyProposal(workspaceId);
  const [original] = useState(ideas);
  const [changes, set] = useState<Record<string, boolean>>({});
  const { completed, failed, active, total, running, stop, retry } = useTriage(
    workspaceId,
    original,
    i18n.language,
  );
  const suggestions = completed.flatMap((b) => b.suggestions);
  const done = completed.reduce((sum, b) => sum + b.ids.length, 0);
  const progress = t("tasks:craft.batchProgress", {
    done,
    total: original.length,
  });
  const selected = suggestions.filter(
    (s) => changes[s.ideaId] ?? s.action !== "defer_or_drop",
  );
  return (
    <Preview
      title={title}
      close={close}
      disabled={!selected.length}
      confirm={t("tasks:craft.confirm")}
      count={selected.length}
      apply={() => {
        stop();
        return digest(original, selected);
      }}
    >
      <section className="space-y-3 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="tabular-nums">{progress}</strong>
          {running && (
            <Button type="button" variant="outline" size="xs" onClick={stop}>
              {t("tasks:craft.batchStop")}
            </Button>
          )}
        </div>
        <div
          role="progressbar"
          aria-label={progress}
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={original.length}
          className="h-1.5 overflow-hidden rounded-full bg-violet-500/15"
        >
          <div
            className="h-full rounded-full bg-violet-500 motion-safe:transition-[width] motion-safe:duration-500"
            style={{ width: `${(100 * done) / original.length}%` }}
          />
        </div>
        {running ? (
          <Thinking batch={{ active: active.join(" + ") || "…", total }} />
        ) : (
          completed.length + failed.length < total && (
            <p>{t("tasks:craft.batchStopped")}</p>
          )
        )}
        <div
          role="log"
          className="max-h-28 space-y-1 overflow-auto text-xs text-muted-foreground"
        >
          {[...completed].reverse().map((b) => (
            <p key={b.number}>
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                ✓{" "}
                {t("tasks:craft.batchDone", {
                  batch: b.number,
                  size: b.ids.length,
                })}
              </span>
              <span>{b.summary}</span>
            </p>
          ))}
        </div>
        {[...new Set(failed.map((b) => b.error))].map((error) => (
          <p role="alert" key={error}>
            {t(error)}
          </p>
        ))}
        {failed.length > 0 && !running && (
          <Button type="button" variant="outline" onClick={retry}>
            {t("tasks:craft.batchRetry", {
              size: failed.reduce((sum, b) => sum + b.ids.length, 0),
            })}
          </Button>
        )}
      </section>
      {suggestions.map((s) => (
        <article key={s.ideaId} className="space-y-2 rounded-xl border p-3">
          <label className="flex flex-wrap items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={selected.includes(s)}
              onChange={(e) =>
                set({ ...changes, [s.ideaId]: e.target.checked })
              }
            />
            {original.find((i) => i.id === s.ideaId)?.title}
            <span
              className={`rounded-full px-2 py-1 text-xs ${{ attach_material: "bg-sky-500/15", promote_matter: "bg-emerald-500/15", keep_todo: "bg-muted", defer_or_drop: "bg-amber-500/15" }[s.action]}`}
            >
              {t(`tasks:craft.${s.action}`)}
            </span>
          </label>
          <p className="text-muted-foreground">{s.reason}</p>
          {s.action === "attach_material" && (
            <p>
              {data.items.find((i) => i.id === s.targetTaskId)?.title} ←{" "}
              {s.materialText}
            </p>
          )}
          {s.action === "promote_matter" && (
            <>
              <p>{s.methodology}</p>
              <DraftRows draft={s} items={data.items} />
            </>
          )}
          {(s.action === "attach_material" || s.action === "defer_or_drop") && (
            <small>{t("tasks:craft.archiveIdea")}</small>
          )}
        </article>
      ))}
    </Preview>
  );
}
