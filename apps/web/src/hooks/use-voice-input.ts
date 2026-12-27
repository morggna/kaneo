import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onend: () => void;
  onerror: (event: { error: string }) => void;
  onresult: (event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void;
};
type Engine = new () => Recognition;
export function useVoiceInput(onTranscript: (text: string) => void) {
  const { t, i18n } = useTranslation();
  const browser =
    typeof window === "undefined"
      ? undefined
      : (window as Window & {
          SpeechRecognition?: Engine;
          webkitSpeechRecognition?: Engine;
        });
  const Engine = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
  const [listening, setListening] = useState(false);
  const [interimText, setInterim] = useState("");
  const active = useRef<Recognition | null>(null);
  const callback = useRef(onTranscript);
  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);
  useEffect(
    () => () => {
      const current = active.current;
      active.current = null;
      current?.abort();
    },
    [],
  );
  function start() {
    if (!Engine || active.current) return;
    const end = () => {
      active.current = null;
      setListening(false);
      setInterim("");
    };
    try {
      const recognition = new Engine();
      active.current = recognition;
      const language = i18n.language || "en-US";
      recognition.lang = language.toLowerCase().startsWith("zh")
        ? "zh-CN"
        : language;
      recognition.continuous = true;
      recognition.interimResults = true;
      const sent = new Set<number>();
      recognition.onresult = ({ resultIndex, results }) => {
        if (active.current !== recognition) return;
        let pending = "";
        const final: string[] = [];
        for (let i = 0; i < results.length; i++) {
          const row = results[i];
          if (!row) continue;
          if (!row.isFinal) pending += row[0].transcript;
          else if (i >= resultIndex && !sent.has(i)) {
            sent.add(i);
            final.push(row[0].transcript);
          }
        }
        setInterim(pending);
        const chunk = final.join("");
        if (chunk.trim()) callback.current(chunk);
      };
      recognition.onend = () => {
        if (active.current === recognition) end();
      };
      recognition.onerror = ({ error }) => {
        if (active.current !== recognition) return;
        end();
        if (error !== "aborted")
          toast.error(
            t(
              error === "not-allowed" || error === "service-not-allowed"
                ? "tasks:craft.voiceDenied"
                : error === "network"
                  ? "tasks:craft.voiceNetwork"
                  : error === "no-speech"
                    ? "tasks:craft.voiceSilent"
                    : "tasks:craft.voiceDevice",
            ),
          );
      };
      setListening(true);
      recognition.start();
    } catch {
      end();
      toast.error(t("tasks:craft.voiceDevice"));
    }
  }
  function stop() {
    active.current?.stop();
  }
  return {
    supported: !!Engine,
    listening,
    interimText,
    start,
    stop,
    toggle: () => (active.current ? stop() : start()),
  };
}
