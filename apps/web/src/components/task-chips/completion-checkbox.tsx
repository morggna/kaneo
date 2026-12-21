import { motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { playCompleteSound, playUncompleteSound } from "@/lib/completion-sound";
import { stopCardEvents } from "./stop-card-events";

const colors = [
  "#10b981",
  "#f59e0b",
  "#38bdf8",
  "#fb7185",
  "#a78bfa",
  "#facc15",
];
const particles = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 12;
  const radius = 28 + ((i * 13) % 21);
  return {
    angle,
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
    color: colors[i % colors.length],
    ribbon: i % 2 === 1,
    sparkle: i === 4 || i === 10,
  };
});

export function CompletionCheckbox({
  checked,
  disabled,
  label,
  onToggle,
  action = false,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
  action?: boolean;
}) {
  const reduced = useReducedMotion();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sequence = useRef(0);
  const [burst, setBurst] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  useEffect(() => {
    if (!burst) return;
    const timer = window.setTimeout(() => setBurst(null), 720);
    return () => window.clearTimeout(timer);
  }, [burst]);
  const celebrating = checked && burst && !reduced;
  return (
    <button
      ref={buttonRef}
      type="button"
      {...stopCardEvents}
      onMouseDown={stopCardEvents.onPointerDown}
      onKeyDown={stopCardEvents.onPointerDown}
      role={action ? undefined : "checkbox"}
      aria-checked={action ? undefined : checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      className="group/check relative inline-flex size-7 shrink-0 items-center justify-center overflow-visible rounded-full outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring enabled:active:scale-85 disabled:cursor-not-allowed motion-reduce:transition-none"
      onClick={(event) => {
        event.stopPropagation();
        if (!checked && !reduced && buttonRef.current) {
          const rect = buttonRef.current.getBoundingClientRect();
          setBurst({
            id: ++sequence.current,
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          });
        }
        if (checked) playUncompleteSound();
        else playCompleteSound();
        onToggle();
      }}
    >
      <motion.span
        initial={false}
        animate={{ scale: celebrating ? [0.76, 1.18, 1] : 1 }}
        transition={{ duration: 0.28 }}
        className={cn(
          "flex size-5 items-center justify-center rounded-full border transition-colors",
          checked
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-muted-foreground/55 group-enabled/check:group-hover/check:border-emerald-500/80 group-enabled/check:group-hover/check:bg-emerald-500/10 group-disabled/check:opacity-50",
        )}
      >
        {checked && (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3.5"
            fill="none"
          >
            <motion.path
              d="m3 8 3.2 3.2L13 4.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              initial={celebrating ? { pathLength: 0 } : false}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.18 }}
            />
          </svg>
        )}
      </motion.span>
      {burst &&
        !reduced &&
        createPortal(
          <span
            key={burst.id}
            aria-hidden="true"
            data-completion-burst=""
            className="fixed pointer-events-none z-[9999] flex size-5 items-center justify-center overflow-visible"
            style={{ left: burst.x - 10, top: burst.y - 10 }}
          >
            <motion.span
              className="absolute inset-0 rounded-full border-2 border-emerald-500"
              initial={{ scale: 0.8, opacity: 0.6 }}
              animate={{ scale: 2.4, opacity: 0 }}
              transition={{ duration: 0.34 }}
            />
            {particles.map(({ angle, x, y, color, ribbon, sparkle }) => (
              <motion.span
                key={angle}
                className={cn(
                  "absolute",
                  sparkle
                    ? "size-2.5"
                    : ribbon
                      ? "h-[8px] w-[3px] rounded-xs"
                      : "size-[5px] rounded-full",
                )}
                style={{
                  backgroundColor: color,
                  clipPath: sparkle
                    ? "polygon(50% 0, 64% 36%, 100% 50%, 64% 64%, 50% 100%, 36% 64%, 0 50%, 36% 36%)"
                    : undefined,
                }}
                initial={{ x: 0, y: 0, scale: 0.35, opacity: 1 }}
                animate={{
                  x: [0, x * 0.86, x],
                  y: [0, y * 0.86 - 6, y + 6],
                  scale: [0.35, 1.15, 0.85],
                  rotate: [0, angle * 42 + 25, angle * 60 + 60],
                  opacity: [1, 1, 0],
                }}
                transition={{
                  duration: 0.65,
                  times: [0, 0.43, 1],
                  ease: "easeOut",
                }}
              />
            ))}
          </span>,
          document.body,
        )}
    </button>
  );
}
