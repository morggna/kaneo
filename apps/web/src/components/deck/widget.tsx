import { RotateCw } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
export function Widget({
  label,
  open,
  children,
  controls,
  stack = false,
  span,
}: {
  label: string;
  open: () => void;
  children: ReactNode;
  controls?: ReactNode;
  stack?: boolean;
  span: string;
}) {
  return (
    <article aria-label={label} className={`relative isolate min-w-0 ${span}`}>
      {stack && (
        <>
          <div className="absolute inset-x-4 inset-y-0 -z-10 translate-y-2 rounded-2xl border border-border bg-card/90 shadow-xs" />
          <div className="absolute inset-x-2 inset-y-0 -z-10 translate-y-1 rounded-2xl border border-border bg-card/90 shadow-xs" />
        </>
      )}
      <div className="flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition-shadow hover:shadow-sm sm:p-5 [&_button:not(.opener)]:relative">
        <header className="flex min-h-6 items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <button
            type="button"
            onClick={open}
            className="opener truncate text-left tabular-nums after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {label}
          </button>
          {controls}
        </header>
        {children}
      </div>
    </article>
  );
}
export function Flip({
  total,
  index,
  select,
}: {
  total: number;
  index: number;
  select: (n: number) => void;
}) {
  const { t } = useTranslation();
  return total > 1 ? (
    <Button
      aria-label={t("tasks:deck.next")}
      size="icon-xs"
      variant="ghost"
      onClick={(e) => {
        e.stopPropagation();
        select((index + 1) % total);
      }}
    >
      <RotateCw />
    </Button>
  ) : null;
}
export function Bar({
  value,
  label,
  done = value === 100,
}: {
  value: number;
  label: string;
  done?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      className="h-1 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={`h-full rounded-full transition-[width] ${done ? "bg-emerald-600" : "bg-foreground"}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
export function useArrows(
  enabled: boolean,
  total: number,
  index: number,
  select: (n: number) => void,
) {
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
  }, [enabled, total, index, select]);
}
