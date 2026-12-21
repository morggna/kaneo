import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { playCompleteSound, playUncompleteSound } from "@/lib/completion-sound";
import { CompletionCheckbox } from "./completion-checkbox";

const reduced = vi.hoisted(() => vi.fn(() => false));
vi.mock("motion/react", async (original) => ({
  ...(await original<typeof import("motion/react")>()),
  useReducedMotion: reduced,
}));
vi.mock("@/lib/completion-sound", () => ({
  playCompleteSound: vi.fn(),
  playUncompleteSound: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("celebrates only a user check and isolates card events", () => {
  const toggle = vi.fn();
  const card = vi.fn();
  const row = (checked: boolean) => (
    <div
      role="presentation"
      onClick={card}
      onMouseDown={card}
      onPointerDown={card}
      onKeyDown={card}
    >
      <CompletionCheckbox checked={checked} label="Child" onToggle={toggle} />
    </div>
  );
  const view = render(row(true));
  const burst = () => view.container.querySelector("[data-completion-burst]");
  view.rerender(row(false));
  view.rerender(row(true));
  expect(burst()).toBeNull();
  expect(playCompleteSound).not.toHaveBeenCalled();
  const box = view.getByRole("checkbox");
  fireEvent.click(box);
  expect(playUncompleteSound).toHaveBeenCalledOnce();
  expect(burst()).toBeNull();
  view.rerender(row(false));
  fireEvent.mouseDown(box);
  fireEvent.pointerDown(box);
  fireEvent.keyDown(box, { key: " " });
  fireEvent.click(box);
  view.rerender(row(true));
  expect(playCompleteSound).toHaveBeenCalledOnce();
  expect(burst()?.children).toHaveLength(10);
  expect(toggle).toHaveBeenCalledTimes(2);
  expect(card).not.toHaveBeenCalled();
});

it("ignores disabled clicks and suppresses particles for reduced motion", () => {
  reduced.mockReturnValue(true);
  const props = { checked: false, label: "Child", onToggle: vi.fn() };
  const view = render(<CompletionCheckbox {...props} disabled />);
  fireEvent.click(view.getByRole("checkbox"));
  expect(props.onToggle).not.toHaveBeenCalled();
  view.rerender(<CompletionCheckbox {...props} />);
  fireEvent.click(view.getByRole("checkbox"));
  expect(playCompleteSound).toHaveBeenCalledOnce();
  expect(view.container.querySelector("[data-completion-burst]")).toBeNull();
});
