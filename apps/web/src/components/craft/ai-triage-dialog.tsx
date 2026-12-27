import { useState } from "react";
import { useTranslation } from "react-i18next";
import { triageIdeas, type Item, type Overview } from "@/fetchers/craft";
import { Button } from "@/components/ui/button";
import { DraftRows, Preview, ProposalButton, useProposal } from "./proposal";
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
  const {
    data: result,
    failed,
    generate,
  } = useProposal(() =>
    triageIdeas(
      workspaceId,
      original.map((i) => i.id),
      i18n.language,
    ),
  );
  const selected =
    result?.suggestions.filter(
      (s) => changes[s.ideaId] ?? s.action !== "defer_or_drop",
    ) ?? [];
  return (
    <Preview
      title={title}
      close={close}
      disabled={!selected.length}
      confirm={t("tasks:craft.confirm")}
      count={selected.length}
      apply={() => digest(original, selected)}
    >
      {failed ? (
        <>
          <p role="alert">{t("tasks:craft.aiError")}</p>
          <Button type="button" onClick={() => void generate()}>
            {t("tasks:craft.regenerate")}
          </Button>
        </>
      ) : !result ? (
        <p role="status">{t("tasks:craft.triaging")}</p>
      ) : (
        <>
          <p className="rounded-xl bg-violet-500/10 p-3">{result.summary}</p>
          {result.suggestions.map((s) => (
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
              {(s.action === "attach_material" ||
                s.action === "defer_or_drop") && (
                <small>{t("tasks:craft.archiveIdea")}</small>
              )}
            </article>
          ))}
        </>
      )}
    </Preview>
  );
}
