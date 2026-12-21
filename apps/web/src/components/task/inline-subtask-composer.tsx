import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import {
  useCreateSubtasks,
  type SubtaskParent,
} from "@/hooks/mutations/task/use-create-subtasks";
import { parseSubtaskLines } from "@/lib/parse-subtask-lines";
import { inlineEvents } from "../task-chips/stop-card-events";

export function InlineSubtaskComposer({
  onClose,
  ...parent
}: SubtaskParent & { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateSubtasks();
  const pending = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  function submit(titles = [value.trim()]) {
    if (!titles[0]) return;
    pending.current++;
    setValue("");
    input.current?.focus();
    void create({ ...parent, titles }).finally(() => {
      pending.current--;
    });
  }
  return (
    <div
      {...inlineEvents}
      className="flex w-full min-w-0 items-center gap-1 py-1 text-xs"
      onBlur={(e) => {
        if (
          !e.currentTarget.contains(e.relatedTarget) &&
          !value.trim() &&
          !pending.current
        )
          onClose();
      }}
    >
      <input
        ref={input}
        autoFocus
        className="min-w-0 flex-1 rounded border bg-background px-2 py-1.5 text-foreground select-text"
        placeholder={t("tasks:subtasks.inputPlaceholder")}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (!text.includes("\n")) return;
          const titles = parseSubtaskLines(text);
          if (titles.length >= 2) {
            e.preventDefault();
            submit(titles);
          }
        }}
      />
      <button
        type="button"
        className="rounded p-1 hover:bg-accent disabled:opacity-40"
        disabled={!value.trim()}
        aria-label={t("tasks:subtasks.addAction")}
        onClick={() => submit()}
      >
        <Plus className="size-4" />
      </button>
      <button
        type="button"
        className="rounded p-1 hover:bg-accent"
        aria-label={t("common:actions.cancel")}
        onClick={onClose}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
