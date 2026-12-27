import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { CompletionBurst } from "../task-chips/completion-checkbox";
import { playCompleteSound } from "@/lib/completion-sound";
export function useCelebration() {
  const reduced = useReducedMotion();
  const [burst, setBurst] = useState<{ id: number; x: number; y: number }>();
  useEffect(() => {
    if (!burst) return;
    const id = window.setTimeout(() => setBurst(undefined), 720);
    return () => window.clearTimeout(id);
  }, [burst]);
  function celebrate(node: HTMLElement) {
    playCompleteSound();
    if (!reduced) {
      const r = node.getBoundingClientRect();
      setBurst({
        id: Date.now(),
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      });
    }
  }
  return { celebrate, burst: burst && <CompletionBurst burst={burst} /> };
}
