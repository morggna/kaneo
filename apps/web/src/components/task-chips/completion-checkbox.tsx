import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { playCompleteSound, playUncompleteSound } from "@/lib/completion-sound";
import { stopCardEvents } from "./stop-card-events";

const colors = ["#10b981", "#f59e0b", "#38bdf8", "#fb7185", "#a78bfa"];
const particles = Array.from({ length: 9 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 9;
  const radius = 18 + ((i * 5) % 9);
  return {
    angle,
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
    color: colors[i % colors.length],
    ribbon: i % 2 === 1,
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
  const [burst, setBurst] = useState(false);
  const celebrating = checked && burst && !reduced;
  return (
    <button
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
        setBurst(!checked && !reduced);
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
      {burst && !reduced && (
        <motion.span
          aria-hidden="true"
          data-completion-burst=""
          className="pointer-events-none absolute z-20 flex size-5 items-center justify-center overflow-visible"
          initial={{ opacity: 1 }}
          animate={{ opacity: [1, 1, 0] }}
          transition={{ duration: 0.46, times: [0, 0.75, 1] }}
          onAnimationComplete={() => setBurst(false)}
        >
          <motion.span
            className="absolute inset-0 rounded-full border border-emerald-500"
            initial={{ scale: 0.85, opacity: 0.5 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
          {particles.map(({ angle, x, y, color, ribbon }) => (
            <motion.span
              key={angle}
              className={cn(
                "absolute",
                ribbon
                  ? "h-[5px] w-[2px] rounded-sm"
                  : "size-[3.5px] rounded-full",
              )}
              style={{ backgroundColor: color }}
              animate={{
                x: [0, x * 0.8, x],
                y: [0, y * 0.8 - 4, y + 3],
                rotate: [0, angle * 50],
                opacity: [1, 0.9, 0],
              }}
              transition={{ duration: 0.46, ease: "easeOut" }}
            />
          ))}
        </motion.span>
      )}
    </button>
  );
}
