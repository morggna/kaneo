import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Picker } from "./controls";
import { Badge } from "@/components/ui/badge";
import { Minus, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Craft } from "@/fetchers/craft";
import { met } from "./model";
type Metrics = Craft["quantMetrics"];
export function MetricEditor({
  onIncrement,
  metrics,
  change,
  celebrate,
}: {
  metrics: Metrics;
} & (
  | {
      onIncrement: (id: string, node: HTMLElement) => void;
      change?: never;
      celebrate?: never;
    }
  | {
      onIncrement?: never;
      change: (metrics: Metrics) => void;
      celebrate: (target: HTMLElement) => void;
    }
)) {
  const compact = !!onIncrement;
  const [adding, setAdding] = useState(false);
  const [direction, setDirection] = useState("at_least");
  const { t } = useTranslation();
  return (
    <section className="flex flex-wrap items-center gap-2">
      {metrics.map((m, index) => (
        <div
          className={`rounded-full border px-2 text-xs ${met(m) ? "border-emerald-600/30 text-emerald-600" : "border-border/70"}`}
          key={m.id}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto break-words tabular-nums">
              {m.label} · {m.current} / {m.direction === "at_least" ? "≥" : "≤"}
              {m.target} {m.unit}
            </span>
            {met(m) && (
              <Badge variant="success">
                <CheckCircle2 />
                {t("tasks:craft.met")}
              </Badge>
            )}
            {(compact ? [1] : [-1, 1]).map((sign) => (
              <Button
                variant="ghost"
                size="icon-xs"
                type="button"
                key={sign}
                aria-label={`${m.label} ${sign === 1 ? "+" : "−"}`}
                onClick={(e) => {
                  if (onIncrement) return onIncrement(m.id, e.currentTarget);
                  const next = {
                    ...m,
                    current: Number(
                      (m.current + sign * m.step).toPrecision(14),
                    ),
                  };
                  if (!Number.isFinite(next.current)) return;
                  if (!met(m) && met(next)) celebrate(e.currentTarget);
                  change(metrics.map((row, i) => (i === index ? next : row)));
                }}
              >
                {sign === 1 ? <Plus /> : <Minus />}
              </Button>
            ))}
            {!compact && (
              <Button
                variant="ghost"
                size="icon-xs"
                type="button"
                aria-label={t("common:actions.remove")}
                onClick={() => change(metrics.filter((_, i) => i !== index))}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
      ))}
      {!compact && (
        <>
          <Button
            variant="ghost"
            size="xs"
            type="button"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            <Plus />
            {t("tasks:craft.metric")}
          </Button>
          <div hidden={!adding}>
            <form
              className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                const label = String(data.get("label")).trim();
                if (!label) return;
                change([
                  ...metrics,
                  {
                    id: crypto.randomUUID(),
                    label,
                    target: Number(data.get("target")),
                    current: Number(data.get("current")),
                    step: Number(data.get("step")),
                    direction: direction === "at_most" ? "at_most" : "at_least",
                    unit: String(data.get("unit")),
                  },
                ]);
                form.reset();
                setAdding(false);
                setDirection("at_least");
              }}
            >
              {(["label", "current", "target", "step", "unit"] as const).map(
                (name) => (
                  <label className="text-xs" key={name}>
                    {t(`tasks:craft.${name}`)}
                    <Input
                      className="mt-1"
                      name={name}
                      required={name !== "unit"}
                      type={
                        name === "label" || name === "unit" ? "text" : "number"
                      }
                      maxLength={name === "label" ? 200 : 32}
                      min={
                        name === "step" || name === "target"
                          ? Number.MIN_VALUE
                          : undefined
                      }
                      step="any"
                      defaultValue={
                        name === "step" ? 1 : name === "current" ? 0 : undefined
                      }
                    />
                  </label>
                ),
              )}
              <label className="text-xs">
                {t("tasks:craft.direction")}
                <Picker
                  className="mt-1"
                  label={t("tasks:craft.direction")}
                  value={direction}
                  change={setDirection}
                  options={(["at_least", "at_most"] as const).map((value) => ({
                    value,
                    label: t(`tasks:craft.${value}`),
                  }))}
                />
              </label>
              <Button size="sm" disabled={metrics.length >= 30} type="submit">
                {t("tasks:craft.metric")}
              </Button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
