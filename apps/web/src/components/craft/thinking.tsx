import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";

export function Thinking({
  batch,
}: {
  batch?: { active: string; total: number };
}) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div
      className={
        batch
          ? ""
          : "space-y-2 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4"
      }
    >
      <div className="flex items-center gap-2 font-medium tabular-nums">
        <LoaderCircle
          aria-hidden
          className="size-4 text-violet-500 motion-safe:animate-spin"
        />
        {batch
          ? t("tasks:craft.batchThinking", { ...batch, seconds })
          : t("tasks:craft.planThinking", { seconds })}
      </div>
      {!batch && (
        <p role="status" className="text-muted-foreground">
          {seconds < 6
            ? t("tasks:craft.planRead")
            : seconds < 18
              ? t("tasks:craft.planRoute")
              : t("tasks:craft.planCriteria")}
        </p>
      )}
    </div>
  );
}
