import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { InlineSubtaskComposer } from "./inline-subtask-composer";
const m = vi.hoisted(() => ({
  create: vi.fn(async ({ title }: { title: string }) => ({ id: title })),
  link: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: m.create }),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutateAsync: m.link }),
}));
vi.mock("@/lib/toast", () => ({ toast: m }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function setup() {
  const close = vi.fn(),
    parent = vi.fn();
  const view = render(
    <div role="group" onKeyDown={parent} onClick={parent}>
      <InlineSubtaskComposer
        parentTaskId="p"
        projectId="project"
        parentStatus="done"
        columns={[{ slug: "done", isFinal: true }, { slug: "todo" }]}
        onClose={close}
      />
    </div>,
  );
  return { input: view.getByRole("textbox"), close, parent };
}
it("queues seven rapid submissions, retaining focus and link order", async () => {
  const { input, parent } = setup();
  const titles = Array.from({ length: 7 }, (_, i) => String(i));
  for (const value of titles) {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
  }
  await waitFor(() => expect(m.link).toHaveBeenCalledTimes(7));
  expect(m.link.mock.calls.map(([rel]) => rel.targetTaskId)).toEqual(titles);
  expect(m.create).toHaveBeenCalledWith(
    expect.objectContaining({ status: "todo" }),
  );
  expect(parent).not.toHaveBeenCalled();
});
it("splits a paste and reports success", async () => {
  const { input } = setup();
  expect(
    fireEvent.paste(input, { clipboardData: { getData: () => "- 甲\n2、乙" } }),
  ).toBe(false);
  await waitFor(() => expect(m.success).toHaveBeenCalledOnce());
  expect(m.create.mock.calls.map(([item]) => item.title)).toEqual(["甲", "乙"]);
});
it("ignores IME Enter and closes on Escape", () => {
  const { input, close } = setup();
  fireEvent.change(input, { target: { value: "输入" } });
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
  expect(input).toHaveValue("输入");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(close).toHaveBeenCalledOnce();
});
it("closes an empty composer on blur", () => {
  const { input, close } = setup();
  fireEvent.blur(input);
  expect(close).toHaveBeenCalledOnce();
});
