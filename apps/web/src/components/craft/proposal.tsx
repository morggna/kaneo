import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogPanel,
  DialogFooter,
} from "@/components/ui/dialog";
import { CompletionBurst } from "@/components/task-chips/completion-checkbox";
import { playCompleteSound } from "@/lib/completion-sound";
import { toast } from "@/lib/toast";
import type { Item, Plan, Promotion } from "@/fetchers/craft";

export function ProposalButton({
  ghost,
  enabled,
  title,
  children,
}: {
  ghost?: boolean;
  enabled: boolean;
  title: string;
  children: (close: () => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const [open, set] = useState(false);
  return (
    <>
      <span title={!enabled ? t("tasks:craft.aiDisabled") : undefined}>
        <Button
          type="button"
          size="xs"
          variant={ghost ? "ghost" : "outline"}
          className="text-foreground"
          disabled={!enabled}
          onClick={() => set(true)}
        >
          <Sparkles />
          {title}
        </Button>
      </span>
      {open && children(() => set(false))}
    </>
  );
}
export function proposalError(error: unknown) {
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  if (status === 504) return "tasks:craft.aiTimeout" as const;
  if (status === 429) return "tasks:craft.aiRateLimit" as const;
  return "tasks:craft.aiError" as const;
}
export function useProposal<T>(request: () => Promise<T>) {
  const [data, set] = useState<T>();
  const [failed, fail] = useState<
    "tasks:craft.aiTimeout" | "tasks:craft.aiRateLimit" | "tasks:craft.aiError"
  >();
  const started = useRef(false);
  async function generate() {
    fail(undefined);
    set(undefined);
    try {
      set(await request());
    } catch (error) {
      fail(proposalError(error));
    }
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void generate();
    }
  });
  return { data, failed, generate };
}
export function Preview({
  success,
  title,
  close,
  children,
  confirm,
  disabled,
  apply,
  count,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  confirm: string;
  disabled: boolean;
  apply: () => Promise<void>;
  count: number;
  success?: string;
}) {
  const { t } = useTranslation();
  const [busy, set] = useState(false);
  const reduced = useReducedMotion();
  async function submit(node: HTMLElement) {
    const rect = node.getBoundingClientRect();
    set(true);
    try {
      await apply();
      playCompleteSound();
      toast.success(success ?? t("tasks:craft.applied", { count }));
      if (!reduced) {
        // Applying can remove the last idea (and its dialog) before the mutation resolves.
        const root = createRoot(document.createDocumentFragment());
        root.render(
          <CompletionBurst
            burst={{
              id: Date.now(),
              x: rect.left + rect.width / 2,
              y: rect.top,
            }}
          />,
        );
        window.setTimeout(() => root.unmount(), 720);
      }
      close();
    } catch {
      toast.error(t("tasks:craft.applyError"));
      close();
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) close();
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <fieldset
            disabled={busy}
            className="min-w-0 space-y-4 break-words text-sm"
          >
            {children}
          </fieldset>
        </DialogPanel>
        <DialogFooter>
          <Button
            type="button"
            disabled={busy || disabled}
            onClick={(e) => void submit(e.currentTarget)}
          >
            {busy ? t("tasks:craft.saving") : confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function DraftRows({
  draft,
  items,
  excluded,
  toggle,
}: {
  draft: Promotion | Plan;
  items: Item[];
  excluded?: Set<string>;
  toggle?: (key: string) => void;
}) {
  const { t } = useTranslation();
  const groups: [string, string, ReactNode[]][] = [
    ["materials", t("tasks:craft.pool"), draft.materials],
    ["routeSteps", t("tasks:craft.route"), draft.routeSteps],
    [
      "quantMetrics",
      t("tasks:craft.metrics"),
      draft.quantMetrics.map(
        (m) =>
          `${m.label} · ${m.current} → ${t(`tasks:craft.${m.direction}`)} ${m.target} ${m.unit} · ${t("tasks:craft.step")} ${m.step}`,
      ),
    ],
    ["qualCriteria", t("tasks:craft.criterion"), draft.qualCriteria],
    [
      "relations",
      t("tasks:craft.link"),
      draft.relations.map((r) => (
        <span key={r.targetTaskId}>
          <span
            className={`rounded px-1.5 py-0.5 ${{ boosts: "bg-emerald-500/15", hinders: "bg-amber-500/15", reuses: "bg-sky-500/15", related: "bg-muted", blocks: "bg-red-500/15" }[r.relationType]}`}
          >
            {t(`tasks:relations.${r.relationType}`)}
          </span>{" "}
          {items.find((i) => i.id === r.targetTaskId)?.title ?? r.targetTaskId}{" "}
          {"reason" in r && String(r.reason)}
        </span>
      )),
    ],
  ];
  return (
    <>
      {groups.map(
        ([name, label, rows]) =>
          rows.length > 0 && (
            <section key={name} className="space-y-1.5">
              <h4 className="font-medium">{label}</h4>
              {rows.map((value, i) => {
                const key = name + i;
                return (
                  <label
                    key={key}
                    className="flex items-start gap-2 leading-relaxed"
                  >
                    {toggle && (
                      <input
                        className="mt-1"
                        type="checkbox"
                        checked={!excluded?.has(key)}
                        onChange={() => toggle(key)}
                      />
                    )}
                    {value}
                  </label>
                );
              })}
            </section>
          ),
      )}
    </>
  );
}
