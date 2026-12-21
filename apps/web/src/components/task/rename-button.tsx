import { Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { inlineEvents } from "../task-chips/stop-card-events";
import { cn } from "@/lib/cn";

export function RenameButton({
  onRename,
  className,
}: {
  onRename: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      {...inlineEvents}
      title={t("tasks:inline.rename")}
      aria-label={t("tasks:inline.rename")}
      className={cn(
        "shrink-0 rounded p-1 text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100",
        className,
      )}
      onClick={(e) => {
        e.stopPropagation();
        onRename();
      }}
    >
      <Pencil className="size-3.5" />
    </button>
  );
}
