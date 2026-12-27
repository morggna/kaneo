import { useTranslation } from "react-i18next";
import type { Craft } from "@/fetchers/craft";
import { action, field, met, ratio } from "./model";
type Metrics = Craft["quantMetrics"];
export function MetricEditor({
  metrics,
  change,
  celebrate,
}: {
  metrics: Metrics;
  change: (metrics: Metrics) => void;
  celebrate: (target: HTMLElement) => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-2">
      <h4>
        {t("tasks:craft.quant")} · {metrics.filter(met).length}/{metrics.length}
      </h4>
      {metrics.map((m, index) => (
        <div key={m.id}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto break-all">
              {m.label} · {m.current} / {m.direction === "at_least" ? "≥" : "≤"}
              {m.target} {m.unit}
            </span>
            {[-1, 1].map((sign) => (
              <button
                type="button"
                key={sign}
                className={action}
                onClick={(e) => {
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
                {sign === 1 ? "+" : "−"}
              </button>
            ))}
            <button
              type="button"
              aria-label={t("common:actions.remove")}
              onClick={() => change(metrics.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
          <progress
            value={ratio(m)}
            max={100}
            className="h-1.5 w-full accent-emerald-500"
          />
        </div>
      ))}
      <details>
        <summary className="cursor-pointer text-xs">
          + {t("tasks:craft.metric")}
        </summary>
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
                direction:
                  data.get("direction") === "at_most" ? "at_most" : "at_least",
                unit: String(data.get("unit")),
              },
            ]);
            form.reset();
          }}
        >
          {(["label", "current", "target", "step", "unit"] as const).map(
            (name) => (
              <label className="text-xs" key={name}>
                {t(`tasks:craft.${name}`)}
                <input
                  className={`${field} w-full`}
                  name={name}
                  required={name !== "unit"}
                  type={name === "label" || name === "unit" ? "text" : "number"}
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
          <select
            className={field}
            name="direction"
            aria-label={t("tasks:craft.target")}
          >
            <option value="at_least">{t("tasks:craft.at_least")}</option>
            <option value="at_most">{t("tasks:craft.at_most")}</option>
          </select>
          <button
            className={action}
            disabled={metrics.length >= 30}
            type="submit"
          >
            {t("tasks:craft.metric")}
          </button>
        </form>
      </details>
    </section>
  );
}
