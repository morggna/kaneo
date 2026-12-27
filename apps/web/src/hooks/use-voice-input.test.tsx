import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { VoiceInputButton } from "@/components/craft/voice-input-button";
import { useVoiceInput } from "./use-voice-input";
const error = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: { error } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "zh-Hant" },
    t: (key: string) => key,
  }),
}));
class Fake {
  static current: Fake;
  constructor() {
    Fake.current = this;
  }
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  onresult = vi.fn();
  onerror = vi.fn();
  onend = vi.fn();
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("hides unsupported controls", () => {
  render(<VoiceInputButton onTranscript={vi.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
});
it("uses continuous Chinese dictation, ignores repeated finals and aborts on unmount", () => {
  vi.stubGlobal("webkitSpeechRecognition", Fake);
  const cb = vi.fn();
  const { result, unmount } = renderHook(() => useVoiceInput(cb));
  act(() => result.current.start());
  const engine = Fake.current;
  expect(engine).toMatchObject({
    lang: "zh-CN",
    continuous: true,
    interimResults: true,
  });
  const results = [
    { 0: { transcript: "你好" }, isFinal: true },
    { 0: { transcript: "世界" }, isFinal: false },
  ];
  act(() => {
    engine.onresult({ resultIndex: 0, results });
    engine.onresult({ resultIndex: 0, results });
  });
  expect(cb).toHaveBeenCalledTimes(1);
  expect(result.current.interimText).toBe("世界");
  act(() =>
    engine.onresult({
      resultIndex: 1,
      results: results.map((r) => ({ ...r, isFinal: true })),
    }),
  );
  expect(cb).toHaveBeenLastCalledWith("世界");
  unmount();
  expect(engine.abort).toHaveBeenCalledOnce();
});
it.each([
  ["not-allowed", "voiceDenied"],
  ["network", "voiceNetwork"],
  ["audio-capture", "voiceDevice"],
  ["no-speech", "voiceSilent"],
])("localizes %s", (code, key) => {
  vi.stubGlobal("SpeechRecognition", Fake);
  const { result } = renderHook(() => useVoiceInput(vi.fn()));
  act(() => result.current.start());
  act(() => Fake.current.onerror({ error: code }));
  expect(result.current.listening).toBe(false);
  expect(error).toHaveBeenCalledWith(`tasks:craft.${key}`);
});
it("toggles without submitting or bubbling", () => {
  vi.stubGlobal("SpeechRecognition", Fake);
  const submit = vi.fn();
  render(
    <form onSubmit={submit} onClick={submit} onKeyDown={submit}>
      <VoiceInputButton onTranscript={vi.fn()} />
    </form>,
  );
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getByRole("status")).toBeTruthy();
  fireEvent.click(screen.getByRole("button"));
  expect(Fake.current.stop).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
});
