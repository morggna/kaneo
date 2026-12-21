import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { InlineTitleEditor } from "./inline-title-editor";
afterEach(cleanup);
function setup() {
  const save = vi.fn(),
    cancel = vi.fn(),
    parent = vi.fn();
  const view = render(
    <div
      role="group"
      onPointerDown={parent}
      onTouchStart={parent}
      onMouseDown={parent}
      onContextMenu={parent}
      onClick={parent}
      onKeyDown={parent}
    >
      <InlineTitleEditor initialTitle="old" onSave={save} onCancel={cancel} />
    </div>,
  );
  const input = view.getByRole("textbox") as HTMLInputElement;
  expect(input).toHaveFocus();
  expect(input.selectionEnd).toBe(3);
  return { input, save, cancel, parent };
}
it("isolates gestures and commits only once after IME confirmation", () => {
  const { input, save, parent } = setup();
  fireEvent.change(input, { target: { value: " 中文 " } });
  fireEvent.pointerDown(input);
  fireEvent.mouseDown(input);
  fireEvent.touchStart(input);
  fireEvent.contextMenu(input);
  fireEvent.click(input);
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
  expect(save).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
  expect(parent).not.toHaveBeenCalled();
  expect(save).toHaveBeenCalledExactlyOnceWith("中文");
});
it.each(["old", "  ", "changed"])("cancels %s safely through blur", (value) => {
  const { input, cancel, save } = setup();
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: value === "changed" ? "Escape" : "Enter" });
  fireEvent.blur(input);
  expect(cancel).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
});
it("commits on blur", () => {
  const { input, save } = setup();
  fireEvent.change(input, { target: { value: "new" } });
  fireEvent.blur(input);
  expect(save).toHaveBeenCalledWith("new");
});
