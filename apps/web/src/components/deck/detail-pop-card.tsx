import { Link } from "@tanstack/react-router";
import { Plus, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Craft, Item } from "@/fetchers/craft";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { MetricEditor } from "../craft/metric-editor";
import { met } from "../craft/model";
import { Composer } from "../craft/composer";
import { VoiceInputButton } from "../craft/voice-input-button";
import { useCelebration } from "../craft/use-celebration";
import { CompletionCheckbox } from "../task-chips/completion-checkbox";

type Props = {
  item: Item;
  c: Craft;
  workspaceId: string;
  disabled: boolean;
  close: () => void;
  change: (
    edit: (fresh: Craft) => Partial<Craft>,
    after?: (next: Craft) => void,
  ) => Promise<void>;
};
export function DetailPopCard({
  item,
  c,
  workspaceId,
  disabled,
  close,
  change,
}: Props) {
  const { t } = useTranslation();
  const [draft, set] = useState<string>();
  const [note, write] = useState(false);
  const { burst, celebrate } = useCelebration();
  function nudge(id: string, sign: number, node: HTMLElement) {
    let reached = false;
    void change(
      (f) => ({
        quantMetrics: f.quantMetrics.map((m) => {
          if (m.id !== id) return m;
          const next = {
            ...m,
            current: Number((m.current + sign * m.step).toPrecision(14)),
          };
          if (!Number.isFinite(next.current))
            throw new Error("Invalid progress");
          reached = !met(m) && met(next);
          return next;
        }),
      }),
      () => {
        if (reached) celebrate(node);
      },
    );
  }
  function metrics(rows: Craft["quantMetrics"]) {
    const added = rows.filter(
      (r) => !c.quantMetrics.some((m) => m.id === r.id),
    );
    const removed = c.quantMetrics.find(
      (m) => !rows.some((r) => m.id === r.id),
    );
    void change((f) => ({
      quantMetrics: [
        ...f.quantMetrics.filter((m) => m.id !== removed?.id),
        ...added,
      ],
    }));
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        bottomStickOnMobile={false}
        initialFocus={false}
        className="w-full max-w-md gap-5 overflow-y-auto rounded-2xl border border-border bg-card p-6 text-sm shadow-2xl"
      >
        <DialogTitle className="truncate pr-6">{item.title}</DialogTitle>
        <fieldset
          disabled={disabled}
          className="min-w-0 space-y-5 [&_h3]:mb-2 [&_h3]:font-medium"
        >
          <section>
            <h3>{t("tasks:deck.quant")}</h3>
            <MetricEditor
              metrics={c.quantMetrics}
              change={metrics}
              celebrate={celebrate}
              onNudge={nudge}
            />
          </section>
          <section>
            <h3>
              {t("tasks:deck.method")}{" "}
              <span className="font-mono text-xs text-muted-foreground">
                v{c.version}
              </span>
            </h3>
            {draft === undefined ? (
              <button
                type="button"
                className="w-full whitespace-pre-wrap break-words text-left leading-relaxed text-muted-foreground hover:text-foreground"
                onClick={() => set(c.methodology)}
              >
                {c.methodology || t("tasks:craft.addMethod")}
              </button>
            ) : (
              <div className="space-y-2">
                <Textarea
                  value={draft}
                  maxLength={4000}
                  onChange={(e) => set(e.target.value)}
                />
                <div className="flex items-center gap-2">
                  <VoiceInputButton
                    onTranscript={(chunk) =>
                      set((v) => ((v ?? "") + chunk).slice(0, 4000))
                    }
                  />
                  <Button
                    size="xs"
                    onClick={() =>
                      void change(
                        () => ({ methodology: draft.trim() }),
                        () => set(undefined),
                      )
                    }
                  >
                    {t("tasks:craft.save")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => set(undefined)}
                  >
                    {t("common:actions.cancel")}
                  </Button>
                </div>
              </div>
            )}
            {c.discoveries.at(-1) && (
              <p className="mt-2 break-words text-xs text-muted-foreground">
                {c.discoveries.at(-1)?.text}
              </p>
            )}
            {note ? (
              <Composer
                voice
                max={1000}
                label={t("tasks:craft.notes")}
                disabled={disabled}
                onAdd={(text) =>
                  void change(
                    (f) => ({
                      version: f.version + 1,
                      discoveries: [
                        ...f.discoveries,
                        {
                          id: crypto.randomUUID(),
                          text,
                          version: f.version,
                          date: new Date().toISOString().slice(0, 10),
                        },
                      ],
                    }),
                    () => write(false),
                  )
                }
              />
            ) : (
              <Button
                size="xs"
                variant="ghost"
                className="mt-2 text-muted-foreground"
                disabled={c.version >= 999 || c.discoveries.length >= 200}
                onClick={() => write(true)}
              >
                <Plus />
                {t("tasks:deck.upgrade", { version: c.version + 1 })}
              </Button>
            )}
          </section>
          <section>
            <h3>{t("tasks:deck.criteria")}</h3>
            {c.qualCriteria.map((q) => (
              <div key={q.id} className="flex items-center gap-2 py-1">
                <CompletionCheckbox
                  label={q.text}
                  checked={!!q.done}
                  disabled={disabled}
                  onToggle={() =>
                    void change((f) => ({
                      qualCriteria: f.qualCriteria.map((r) =>
                        r.id === q.id ? { ...r, done: !q.done } : r,
                      ),
                    }))
                  }
                />
                <Input
                  unstyled
                  className="min-w-0 flex-1"
                  key={q.text}
                  defaultValue={q.text}
                  aria-label={q.text}
                  maxLength={300}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing)
                      e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const text = e.target.value.trim();
                    if (!text) e.target.value = q.text;
                    else if (text !== q.text)
                      void change((f) => ({
                        qualCriteria: f.qualCriteria.map((r) =>
                          r.id === q.id ? { ...r, text } : r,
                        ),
                      }));
                  }}
                />
              </div>
            ))}
            <Composer
              label={t("tasks:craft.addGoal")}
              max={300}
              disabled={c.qualCriteria.length >= 30}
              onAdd={(text) =>
                void change((f) => ({
                  qualCriteria: [
                    ...f.qualCriteria,
                    { id: crypto.randomUUID(), text, done: false },
                  ],
                }))
              }
            />
          </section>
          <section>
            <h3>{t("tasks:deck.save")}</h3>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const methodTakeaway = String(
                  new FormData(form).get("takeaway"),
                ).trim();
                if (!methodTakeaway) return;
                void change(
                  (f) => ({
                    precipitations: [
                      ...f.precipitations,
                      {
                        id: crypto.randomUUID(),
                        version: f.version,
                        archivedAt: new Date().toISOString(),
                        methodTakeaway,
                        quantSummary: f.quantMetrics
                          .map(
                            (m) =>
                              `${m.label}: ${m.current}/${m.target} ${m.unit}`,
                          )
                          .join(" · ")
                          .slice(0, 1000),
                      },
                    ],
                  }),
                  () => {
                    celebrate(form);
                    form.reset();
                  },
                );
              }}
            >
              <Input
                name="takeaway"
                required
                maxLength={1000}
                placeholder={t("tasks:craft.takeaway")}
              />
              <Button
                disabled={c.precipitations.length >= 50}
                type="submit"
                size="sm"
              >
                {t("tasks:craft.save")}
              </Button>
            </form>
          </section>
        </fieldset>
        <Link
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          to="/dashboard/workspace/$workspaceId/project/$projectId/task/$taskId"
          params={{ workspaceId, projectId: item.projectId, taskId: item.id }}
        >
          {t("tasks:deck.full")}
          <ArrowUpRight size={14} />
        </Link>
        {burst}
      </DialogContent>
    </Dialog>
  );
}
