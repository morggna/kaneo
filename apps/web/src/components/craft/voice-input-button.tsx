import { Mic, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useVoiceInput } from "@/hooks/use-voice-input";
export function VoiceInputButton({
  onTranscript,
}: {
  onTranscript: (text: string) => void;
}) {
  const { t } = useTranslation();
  const { supported, listening, interimText, toggle } =
    useVoiceInput(onTranscript);
  if (!supported) return null;
  const label = t(
    listening ? "tasks:craft.voiceStop" : "tasks:craft.voiceStart",
  );
  return (
    <span className="relative inline-flex shrink-0">
      <Button
        type="button"
        size="icon-xs"
        variant={listening ? "destructive" : "ghost"}
        aria-pressed={listening}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.stopPropagation();
          toggle();
        }}
      >
        {listening ? (
          <>
            <Square />
            <span className="absolute -right-1 -top-1 size-2 rounded-full bg-red-500 motion-safe:animate-pulse" />
          </>
        ) : (
          <Mic />
        )}
      </Button>
      {listening && (
        <span
          role="status"
          className="pointer-events-none absolute bottom-full right-0 z-50 mb-1 max-w-48 truncate rounded-lg border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm"
        >
          {t("tasks:craft.listening")} {interimText}
        </span>
      )}
    </span>
  );
}
