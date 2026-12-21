import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { inlineEvents } from "../task-chips/stop-card-events";

export function InlineTitleEditor({
  initialTitle,
  onSave,
  onCancel,
}: {
  initialTitle: string;
  onSave: (title: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const finished = useRef(false);
  function finish(value: string) {
    if (finished.current) return;
    finished.current = true;
    const title = value.trim();
    if (title && title !== initialTitle) onSave(title);
    else onCancel();
  }
  return (
    <input
      {...inlineEvents}
      autoFocus
      aria-label={t("tasks:inline.rename")}
      defaultValue={initialTitle}
      className="min-w-0 w-full flex-1 rounded bg-background px-1 text-foreground outline-1 outline-ring select-text"
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => finish(e.currentTarget.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          finish(e.key === "Escape" ? "" : e.currentTarget.value);
        }
      }}
    />
  );
}
