import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { VoiceInputButton } from "./voice-input-button";
export function Composer({
  label,
  max,
  onAdd,
  disabled,
  voice,
}: {
  label: string;
  max: number;
  onAdd: (value: string) => void;
  disabled: boolean;
  voice?: boolean;
}) {
  const { t } = useTranslation();
  const [text, set] = useState("");
  function add() {
    if (!disabled && text.trim()) {
      onAdd(text.trim());
      set("");
    }
  }
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Plus className="size-4" />
      <Input
        unstyled
        className="min-w-0 flex-1 py-1 text-sm"
        aria-label={label}
        placeholder={disabled ? t("tasks:craft.limit") : label}
        disabled={disabled}
        maxLength={max}
        value={text}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            add();
          }
        }}
      />
      {voice && !disabled && (
        <VoiceInputButton
          onTranscript={(chunk) =>
            set((value) => (value + chunk).slice(0, max))
          }
        />
      )}
      {text.trim() && (
        <Button
          variant="outline"
          size="xs"
          type="button"

          onClick={add}
          disabled={disabled || !text.trim()}
        >
          <Plus />
          {t("tasks:craft.add")}
        </Button>
      )}
    </div>
  );
}
