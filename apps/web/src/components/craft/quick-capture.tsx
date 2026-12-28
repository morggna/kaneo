import { Lightbulb, ArrowUp } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useGetWorkspaceCraft, useSaveCraft } from "@/hooks/use-craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import { toast } from "@/lib/toast";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { VoiceInputButton } from "./voice-input-button";
import { inboxOf } from "./model";

export function QuickCapture({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const { data } = useGetWorkspaceCraft(workspaceId);
  const { canCreateTasks, canUpdateTasks } = useWorkspacePermission();
  const create = useCreateTask();
  const save = useSaveCraft(workspaceId);
  const [text, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const inbox = data && inboxOf(data);
  const busy = create.isPending || save.isPending;
  if (!inbox || !canCreateTasks() || !canUpdateTasks()) return null;
  const capture = async () => {
    if (!text.trim() || busy) return;
    let created = false;
    try {
      const task = await create.mutateAsync({
        title: text.trim(),
        description: "",
        priority: "no-priority",
        projectId: inbox.id,
        status: "planned",
      });
      created = true;
      set("");
      await save.mutateAsync({ taskId: task.id, craft: { kind: "idea" } });
      toast.success(t("tasks:craft.captured"));
      input.current?.focus();
    } catch {
      toast.error(t(created ? "tasks:craft.partial" : "tasks:craft.error"));
    }
  };
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2 shadow-2xs transition-colors focus-within:border-ring">
      <Lightbulb className="size-4 shrink-0 text-muted-foreground" />
      <Input
        unstyled
        ref={input}
        className="min-w-0 flex-1 py-1 text-sm"
        maxLength={255}
        readOnly={busy}
        placeholder={t("tasks:craft.capture")}
        value={text}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            void capture();
          }
        }}
      />
      {!busy && (
        <VoiceInputButton
          onTranscript={(chunk) => {
            set((v) => (v + chunk).slice(0, 255));
            input.current?.focus();
          }}
        />
      )}
      {!!text.trim() && (
        <Button
          type="button"
          size="icon-xs"
          className="rounded-full"
          aria-label={t("tasks:craft.add")}
          disabled={busy}
          onClick={() => void capture()}
        >
          <ArrowUp />
        </Button>
      )}
    </div>
  );
}
