import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";

export function Stack({
  cards,
  index,
  select,
  action,
  children,
  proposal = false,
  enabled = true,
  depth = 1,
}: {
  cards: { id: string; title: string; pct?: number }[];
  index: number;
  select: (i: number) => void;
  action?: ReactNode;
  children: ReactNode;
  proposal?: boolean;
  enabled?: boolean;
  depth?: number;
}) {
  const { t } = useTranslation();
  const total = cards.length;
  const start = useRef<{ clientX: number; clientY: number } | null>(null);
  const offset = (by: number) => (index + by + total) % total;
  useEffect(() => {
    if (!enabled || total < 2) return;
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing ||
        document.querySelector(
          '[role="dialog"],[role="menu"],[role="listbox"]',
        ) ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        select((index + total + (e.key === "ArrowRight" ? 1 : -1)) % total);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index, total, select, enabled]);
  if (!enabled || !total) return children;
  const layers = Math.min(total - 1, depth);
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
            {t(proposal ? "tasks:deck.proposal" : "tasks:deck.position", {
              index: index + 1,
              total,
            })}
          </span>
        </div>
        {action}
      </div>
      <div
        className="relative isolate w-full"
        style={{ paddingTop: layers * 28 }}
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
        {Array.from({ length: layers }, (_, i) => layers - i).map((n) => {
          const card = cards[offset(n)];
          return (
            <button
              type="button"
              key={card.id}
              onClick={() => select(offset(n))}
              className={`absolute inset-x-0 bottom-0 flex origin-top justify-between gap-3 rounded-2xl border border-border bg-card px-5 pt-1.5 text-xs text-muted-foreground shadow-sm transition-all hover:text-foreground hover:opacity-100 ${n === 2 ? "-translate-y-6 scale-[0.92] opacity-55" : "-translate-y-3 scale-[0.96] opacity-85"}`}
              style={{ top: layers * 28 - n * 16 }}
            >
              <span className="truncate">{card.title}</span>
              {card.pct !== undefined && <span>{card.pct}%</span>}
            </button>
          );
        })}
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
