import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getTaskCraft, type Craft } from "@/fetchers/craft";
import { useSaveCraft } from "@/hooks/use-craft";
import { toast } from "@/lib/toast";
import { met } from "../craft/model";
import { useCelebration } from "../craft/use-celebration";
export function useMatterActions(workspaceId: string, editable: boolean) {
  const { t } = useTranslation();
  const save = useSaveCraft(workspaceId);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { burst, celebrate } = useCelebration();
  async function change(
    taskId: string,
    edit: (fresh: Craft) => Partial<Craft>,
    after?: (next: Craft) => void,
  ) {
    if (!editable || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const { craft } = await getTaskCraft(taskId);
      if (craft?.kind !== "matter") throw new Error("Changed plan");
      const next = { ...craft, ...edit(craft) };
      await save.mutateAsync({ taskId, craft: next });
      after?.(next);
    } catch {
      toast.error(t("tasks:craft.error"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function nudge(taskId: string, id: string, sign: number, node: HTMLElement) {
    let reached = false;
    void change(
      taskId,
      (f) => ({
        quantMetrics: f.quantMetrics.map((m) => {
          if (m.id !== id) return m;
          const next = {
            ...m,
            current: Number((m.current + sign * m.step).toPrecision(14)),
          };
          if (!Number.isFinite(next.current))
            throw new Error("Invalid progress");
          reached = !met(m) && met(next);
          return next;
        }),
      }),
      () => {
        if (reached) celebrate(node);
      },
    );
  }

  function check(taskId: string, m: Craft["materials"][number]) {
    void change(taskId, (f) => {
      if (!f.materials.some((r) => r.id === m.id))
        throw new Error("Removed material");
      return {
        materials: f.materials.map((r) =>
          r.id === m.id ? { ...r, done: !m.done } : r,
        ),
      };
    });
  }
  return {
    disabled: !editable || busy,
    change,
    nudge,
    check,
    burst,
    celebrate,
  };
}
export type Actions = ReturnType<typeof useMatterActions>;
