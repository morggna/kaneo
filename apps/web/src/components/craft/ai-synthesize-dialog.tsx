import { Stack } from "../deck/stack";
import { useEffect, useEffectEvent, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, Sparkles } from "lucide-react";
import {
  fetchCraftSynthesize,
  type Synthesis,
  type Overview,
} from "@/fetchers/craft";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Preview, proposalError } from "./proposal";
import { openIdeas } from "./model";
import { VoiceInputButton } from "./voice-input-button";
import { useApplySynthesis } from "./use-apply-synthesis";
type Props = { workspaceId: string; data: Overview };
export function AiSynthesizeDialog(props: Props) {
  const { t } = useTranslation();
  const [open, set] = useState(false);
  return (
    <>
      <Button
        size="sm"
        disabled={!props.data.aiEnabled}
        onClick={() => set(true)}
      >
        <Sparkles />
        {t("tasks:craft.synthesize")}
      </Button>
      {open && <Review {...props} close={() => set(false)} />}
    </>
  );
}
function Loading({ count }: { count: number }) {
  const { t } = useTranslation();
  const [seconds, set] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => set((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="space-y-2 py-4 text-muted-foreground">
      <p role="status">{t("tasks:craft.overview", { count, seconds })}</p>
      <div
        role="progressbar"
        aria-label={t("tasks:craft.synthesize")}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full w-2/5 rounded-full bg-foreground/70 motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
export function Review({
  workspaceId,
  data,
  close,
  deck = false,
}: Props & { close: () => void; deck?: boolean }) {
  const [page, flip] = useState(0);
  const { t, i18n } = useTranslation();
  const [preview] = useState(data);
  const apply = useApplySynthesis(workspaceId);
  const [plan, setPlan] = useState<Synthesis>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [instruction, set] = useState("");
  const [moving, move] = useState("");
  const request = useRef<AbortController | null>(null);
  async function generate() {
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    move("");
    try {
      const next = await fetchCraftSynthesize(
        workspaceId,
        {
          locale: i18n.language,
          ...(plan
            ? {
                instruction,
                currentClusters: plan.clusters.map(
                  ({ id, title, bucket, why, itemIds, existingMatterId }) => ({
                    id,
                    title,
                    bucket,
                    why,
                    itemIds,
                    existingMatterId,
                  }),
                ),
              }
            : {}),
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setPlan(next);
        flip(0);
        set("");
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(t(proposalError(err)));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  const initialRequest = useEffectEvent(generate);
  useEffect(() => {
    const timer = window.setTimeout(() => void initialRequest(), 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
  }, []);
  const clusters = plan?.clusters ?? [];
  const index = Math.min(page, Math.max(0, clusters.length - 1));
  const focus = clusters.filter((c) => c.bucket === "focus").length,
    later = clusters.filter((c) => c.bucket === "later").length;
  const titleOf = (id: string) =>
    preview.items.find((i) => i.id === id)?.title ?? id;
  function update(next: Synthesis["clusters"]) {
    if (plan) setPlan({ ...plan, clusters: next });
  }
  function transfer(id: string, target: string) {
    update(
      clusters
        .map((c) =>
          c.id === target
            ? { ...c, itemIds: [...c.itemIds, id] }
            : {
                ...c,
                itemIds: c.itemIds.filter((i) => i !== id),
                duplicateIds: c.duplicateIds.filter((i) => i !== id),
              },
        )
        .filter((c) => c.itemIds.length || c.existingMatterId),
    );
    move("");
  }
  return (
    <Preview
      title={t("tasks:craft.synthesize")}
      confirm={t(deck ? "tasks:deck.confirm" : "tasks:craft.applyPlan")}
      disabled={loading || !plan || (!focus && !later)}
      close={close}
      count={focus + later}
      success={t("tasks:craft.donePlan", { focus, later })}
      apply={async () => {
        if (plan) await apply(plan, preview);
      }}
    >
      {error && (
        <p role="alert">
          {error}{" "}
          <Button size="xs" variant="ghost" onClick={() => void generate()}>
            {t("common:error.tryAgain")}
          </Button>
        </p>
      )}
      {loading ? (
        <Loading count={Math.min(60, openIdeas(preview).length)} />
      ) : (
        plan && (
          <>
            <p>{plan.summary}</p>
            <p className="text-xs text-muted-foreground">
              {t("tasks:craft.groups", { focus, later })}{" "}
              {focus > 3 && t("tasks:craft.tight")}
            </p>
            <Stack
              enabled={deck}
              cards={clusters}
              index={index}
              select={flip}
              proposal
            >
              {(deck ? clusters.slice(index, index + 1) : clusters).map((c) => (
                <article
                  className="space-y-2 rounded-xl border border-border/70 bg-card p-4"
                  key={c.id}
                >
                  <header className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 font-medium">
                      <span
                        aria-hidden
                        className={`size-2 shrink-0 rounded-full ${c.bucket === "focus" ? "bg-emerald-500" : c.bucket === "later" ? "bg-amber-500" : "bg-muted-foreground"}`}
                      />
                      {c.title}
                    </h3>
                    <div className="flex rounded-lg bg-muted/60 p-0.5">
                      {(["focus", "later", "drop"] as const).map((bucket) => (
                        <Button
                          variant="ghost"
                          size="xs"
                          key={bucket}
                          aria-pressed={c.bucket === bucket}
                          className="aria-pressed:bg-card aria-pressed:shadow-xs"
                          onClick={() =>
                            update(
                              clusters.map((row) =>
                                row === c ? { ...row, bucket } : row,
                              ),
                            )
                          }
                        >
                          {t(
                            bucket === "focus"
                              ? deck
                                ? "tasks:deck.front"
                                : "tasks:craft.now"
                              : bucket === "later"
                                ? deck
                                  ? "tasks:deck.pause"
                                  : "tasks:craft.pause"
                                : "tasks:craft.skip",
                          )}
                        </Button>
                      ))}
                    </div>
                  </header>
                  <p className="text-sm text-muted-foreground">
                    {c.why} {c.bucket === "later" && c.triggerCondition}
                  </p>
                  {c.existingMatterId && (
                    <p className="text-xs">
                      {t("tasks:craft.mergeInto")} {titleOf(c.existingMatterId)}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {c.itemIds.map((id) => (
                      <span
                        key={id}
                        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs"
                      >
                        {titleOf(id)}
                        {c.duplicateIds.includes(id) && (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              update(
                                clusters.map((r) =>
                                  r === c
                                    ? {
                                        ...r,
                                        duplicateIds: r.duplicateIds.filter(
                                          (i) => i !== id,
                                        ),
                                      }
                                    : r,
                                ),
                              )
                            }
                          >
                            {t("tasks:craft.duplicate")}
                          </Button>
                        )}
                        {clusters.length > 1 && (
                          <Button
                            aria-label={`${t("tasks:craft.move")} ${titleOf(id)}`}
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => move(moving === id ? "" : id)}
                          >
                            <ArrowLeftRight />
                          </Button>
                        )}
                        {moving === id &&
                          clusters
                            .filter((r) => r !== c && r.itemIds.length < 40)
                            .map((r) => (
                              <Button
                                key={r.id}
                                variant="outline"
                                size="xs"
                                onClick={() => transfer(id, r.id)}
                              >
                                {r.title}
                              </Button>
                            ))}
                      </span>
                    ))}
                  </div>
                  <div className="space-y-2 border-t border-border/60 pt-2 text-xs leading-relaxed">
                    {c.approach && <p>{c.approach}</p>}
                    {c.qualGoal && (
                      <p>
                        {t("tasks:craft.qual")} · {c.qualGoal}
                      </p>
                    )}
                    {!!c.prepItems?.length && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">
                          {t("tasks:craft.pool")}
                        </span>
                        {Array.from(new Set(c.prepItems)).map((text) => (
                          <span
                            key={text}
                            className="rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-1"
                          >
                            {text}
                          </span>
                        ))}
                      </div>
                    )}
                    {!!c.steps?.length && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">
                          {t("tasks:craft.steps")}
                        </span>
                        {Array.from(new Set(c.steps)).map((text) => (
                          <span
                            key={text}
                            className="rounded-md bg-primary/10 text-primary px-2 py-1"
                          >
                            {text}
                          </span>
                        ))}
                      </div>
                    )}
                    {c.quantMetric && (
                      <p>
                        {t("tasks:craft.quant")} · {c.quantMetric.label}{" "}
                        {t(`tasks:craft.${c.quantMetric.direction}`)}{" "}
                        {c.quantMetric.target} {c.quantMetric.unit}
                      </p>
                    )}
                    {plan.relations
                      .filter(
                        (e) =>
                          e.fromClusterId === c.id &&
                          clusters.some(
                            (r) =>
                              r.id === e.toClusterId && r.bucket !== "drop",
                          ),
                      )
                      .map((e) => (
                        <p key={e.toClusterId + e.relationType}>
                          {t(`tasks:relations.${e.relationType}`)} ·{" "}
                          {clusters.find((r) => r.id === e.toClusterId)?.title}{" "}
                          · {e.reason}
                        </p>
                      ))}
                  </div>
                </article>
              ))}
            </Stack>
            <div className="flex items-center gap-2 border-t pt-3">
              <Input
                unstyled
                className="min-w-0 flex-1"
                placeholder={t("tasks:craft.adjust")}
                maxLength={500}
                value={instruction}
                onChange={(e) => set(e.target.value)}
              />
              <VoiceInputButton
                onTranscript={(text) => set((v) => (v + text).slice(0, 500))}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => void generate()}
              >
                {t("tasks:craft.refine")}
              </Button>
            </div>
          </>
        )
      )}
    </Preview>
  );
}
