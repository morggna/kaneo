import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { planTask } from "@/fetchers/craft";
import { useGetWorkspaceCraft } from "@/hooks/use-craft";
import { VoiceInputButton } from "./voice-input-button";
import { Thinking } from "./thinking";
import { DraftRows, Preview, ProposalButton, useProposal } from "./proposal";
import { useApplyProposal, type Subject } from "./use-apply-proposal";

type Props = {
  deck?: boolean;
  workspaceId: string;
  task: Subject;
  enabled: boolean;
};
export function AiPlanDialog(props: Props) {
  const { t } = useTranslation();
  const title = t(
    props.task.craft?.kind === "matter"
      ? "tasks:craft.aiIterate"
      : "tasks:craft.aiPlan",
  );
  return (
    <ProposalButton
      ghost={props.deck}
      title={props.deck ? t("tasks:deck.ai") : title}
      enabled={props.enabled}
    >
      {(close) => <PlanPreview {...props} title={title} close={close} />}
    </ProposalButton>
  );
}
function PlanPreview({
  workspaceId,
  task: initialTask,
  title,
  close,
}: Props & { title: string; close: () => void }) {
  const { t, i18n } = useTranslation();
  const [task] = useState(initialTask);
  const { data } = useGetWorkspaceCraft(workspaceId);
  const { apply } = useApplyProposal(workspaceId);
  const [focus, setFocus] = useState("");
  const [method, setMethod] = useState<string>();
  const [excluded, set] = useState(new Set<string>());
  const {
    data: p,
    failed,
    generate,
  } = useProposal(() =>
    planTask(
      task.id,
      task.craft?.kind === "matter" ? "iterate" : "plan",
      i18n.language,
      focus,
    ),
  );
  function toggle(key: string) {
    const next = new Set(excluded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    set(next);
  }
  const check = (key: string, label: string) => (
    <label className="flex items-center gap-2 font-medium">
      <input
        type="checkbox"
        checked={!excluded.has(key)}
        onChange={() => toggle(key)}
      />
      {label}
    </label>
  );
  const keep = (key: string) => (_: unknown, index: number) =>
    !excluded.has(key + index);
  const draft = p && {
    ...p,
    methodology: excluded.has("method") ? "" : (method ?? p.methodology).trim(),
    discoveryNote: excluded.has("note") ? undefined : p.discoveryNote,
    materials: p.materials.filter(keep("materials")),
    routeSteps: p.routeSteps.filter(keep("routeSteps")),
    quantMetrics: p.quantMetrics.filter(keep("quantMetrics")),
    qualCriteria: p.qualCriteria.filter(keep("qualCriteria")),
    relations: p.relations.filter(keep("relations")),
  };
  const selected =
    draft &&
    (!excluded.has("stage") ||
      draft.methodology ||
      draft.discoveryNote ||
      draft.materials.length ||
      draft.routeSteps.length ||
      draft.quantMetrics.length ||
      draft.qualCriteria.length ||
      draft.relations.length);
  return (
    <Preview
      title={title}
      close={close}
      count={1}
      disabled={!selected}
      confirm={t("tasks:craft.write")}
      apply={async () => {
        if (draft) await apply(task, draft, !excluded.has("stage"));
      }}
    >
      <div className="flex items-center gap-2">
        <Input
          maxLength={500}
          placeholder={t("tasks:craft.focus")}
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
        />
        <VoiceInputButton
          onTranscript={(text) => setFocus((old) => (old + text).slice(0, 500))}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!p && !failed}
          onClick={() => {
            setMethod(undefined);
            set(new Set());
            void generate();
          }}
        >
          {t("tasks:craft.regenerate")}
        </Button>
      </div>
      {p ? (
        <>
          <p className="rounded-xl bg-violet-500/10 p-3 leading-relaxed">
            {p.summary}
          </p>
          {check("stage", t(`tasks:craft.${p.stage}`))}
          {check("method", t("tasks:craft.appendMethod"))}
          <Textarea
            rows={4}
            aria-label={t("tasks:craft.method")}
            value={method ?? p.methodology}
            maxLength={2000}
            onChange={(e) => setMethod(e.target.value)}
          />
          <DraftRows
            draft={p}
            items={data?.items ?? []}
            excluded={excluded}
            toggle={toggle}
          />
          {p.discoveryNote &&
            check("note", `${t("tasks:craft.notes")} · ${p.discoveryNote}`)}
        </>
      ) : failed ? (
        <p role="alert">{t(failed)}</p>
      ) : (
        <Thinking />
      )}
    </Preview>
  );
}
