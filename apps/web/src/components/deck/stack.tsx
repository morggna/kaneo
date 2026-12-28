import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useArrows } from "./widget";
import { Button } from "../ui/button";

export function Stack({
  cards,
  index,
  select,
  children,
  enabled = true,
}: {
  cards: { id: string; title: string }[];
  index: number;
  select: (i: number) => void;
  children: ReactNode;
  enabled?: boolean;
}) {
  const { t } = useTranslation();
  const total = cards.length;
  const start = useRef<{ clientX: number; clientY: number } | null>(null);
  const offset = (by: number) => (index + by + total) % total;
  useArrows(enabled, total, index, select);
  if (!enabled || !total) return children;
  const next = total > 1 ? cards[offset(1)] : undefined;
  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex overflow-x-auto">
            {cards.map((card, i) => (
              <button
                type="button"
                key={card.id}
                title={card.title}
                aria-label={card.title}
                aria-current={i === index}
                onClick={() => select(i)}
                className="p-1 py-2"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${i === index ? "w-5 bg-foreground" : "w-1.5 bg-muted-foreground/30 hover:bg-foreground/70"}`}
                />
              </button>
            ))}
          </div>
          <span aria-live="polite" className="shrink-0 tabular-nums">
            {t("tasks:deck.proposal", {
              index: index + 1,
              total,
            })}
          </span>
        </div>
      </div>
      <div
        className="relative isolate w-full"
        style={{ paddingTop: next ? 28 : 0 }}
        onTouchStart={(e) => {
          start.current = e.touches.length === 1 ? e.touches[0] : null;
        }}
        onTouchEnd={(e) => {
          const a = start.current;
          start.current = null;
          if (!a || total < 2) return;
          const b = e.changedTouches[0];
          const dx = b.clientX - a.clientX;
          if (
            Math.abs(dx) >= 48 &&
            Math.abs(dx) > Math.abs(b.clientY - a.clientY)
          )
            select(offset(dx < 0 ? 1 : -1));
        }}
      >
        {next && (
          <button
            type="button"
            onClick={() => select(offset(1))}
            className="absolute inset-x-0 top-3 bottom-0 flex origin-top rounded-2xl border border-border bg-card px-5 pt-1.5 text-xs text-muted-foreground shadow-sm transition-all hover:text-foreground hover:opacity-100 -translate-y-3 scale-[0.96] opacity-85"
          >
            <span className="truncate">{next.title}</span>
          </button>
        )}
        <div
          key={cards[index].id}
          className="relative motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 duration-300"
        >
          {children}
        </div>
      </div>
      {total > 1 && (
        <div className="flex justify-center gap-4">
          {([-1, 1] as const).map((n) => (
            <Button
              type="button"
              key={n}
              variant="outline"
              size="icon"
              className="size-10 rounded-full"
              aria-label={t(n < 0 ? "tasks:deck.prev" : "tasks:deck.next")}
              onClick={() => select(offset(n))}
            >
              {n < 0 ? <ArrowLeft /> : <ArrowRight />}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
