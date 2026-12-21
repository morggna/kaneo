import { afterEach, expect, it, vi } from "vite-plus/test";
import { playCompleteSound, playUncompleteSound } from "./completion-sound";

afterEach(() => vi.unstubAllGlobals());

it("safely skips absent or blocked audio", () => {
  vi.stubGlobal("AudioContext", undefined);
  playCompleteSound();
  playUncompleteSound();
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        throw new Error("blocked");
      }
    },
  );
  playCompleteSound();
});

it("resumes one prefixed context and schedules the two notes, transient and soft tap", async () => {
  const resume = vi.fn().mockResolvedValue(undefined);
  const start = vi.fn();
  const stop = vi.fn();
  const frequency = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  const connect = vi.fn();
  const created = vi.fn();
  vi.stubGlobal("AudioContext", undefined);
  vi.stubGlobal(
    "webkitAudioContext",
    class {
      constructor() {
        created();
      }
      state = "suspended";
      currentTime = 0;
      resume = resume;
      createGain = () => ({
        connect,
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      });
      createBiquadFilter = () => ({ connect, frequency: { value: 0 } });
      createOscillator = () => ({ connect, frequency, start, stop });
    },
  );
  playCompleteSound();
  playUncompleteSound();
  expect(start).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(created).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalled();
  expect(start).toHaveBeenCalledTimes(6);
  expect(stop).toHaveBeenCalledWith(0.01);
  expect(frequency.setValueAtTime).toHaveBeenCalledWith(880, 0);
  expect(frequency.setValueAtTime).toHaveBeenCalledWith(1318.5, 0.052);
  expect(frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
    270,
    0.045,
  );
});
