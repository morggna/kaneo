import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { TaskActivity } from "./task-activity";
const m = vi.hoisted(() => ({ copy: vi.fn(), success: vi.fn(), empty: false }));
vi.mock("@/lib/toast", () => ({ toast: m }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => (key === "tasks:inline.notes" ? "Notes" : key),
  }),
}));
vi.mock("@/components/activity", () => ({
  default: ({ activity }: { activity: { content: string } }) => (
    <div>{activity.content}</div>
  ),
}));
vi.mock("@/components/activity/comment-input", () => ({ default: () => null }));
vi.mock("@/components/providers/auth-provider/hooks/use-auth", () => ({
  default: () => ({}),
}));
vi.mock("@/hooks/queries/task/use-get-task", () => ({
  default: () => ({ data: { title: "Title", description: "**body**" } }),
}));
vi.mock("@/hooks/queries/activity/use-get-activities-by-task-id", () => ({
  default: () => ({
    data: m.empty
      ? []
      : ["last", "system", "first\nline"].map((content, i) => ({
          id: i,
          type: i === 1 ? "status" : "comment",
          content,
          createdAt: `2026-12-21T12:0${3 - i}:00`,
        })),
  }),
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  m.empty = false;
});
function setup() {
  return render(<TaskActivity taskId="t" projectId="p" />);
}
it("defaults to notes and persists all", () => {
  const view = setup();
  expect(screen.queryByText("system")).toBeNull();
  expect(screen.getByText("last")).toBeInTheDocument();
  fireEvent.click(screen.getByText("tasks:inline.all"));
  expect(localStorage.getItem("kaneo:task-activity:filter")).toBe("all");
  view.unmount();
  setup();
  expect(screen.getByText("system")).toBeInTheDocument();
});
it("copies Markdown with chronological notes and indented continuation lines", async () => {
  vi.stubGlobal("navigator", { clipboard: { writeText: m.copy } });
  setup();
  fireEvent.click(screen.getByText("tasks:inline.copy"));
  await waitFor(() => expect(m.success).toHaveBeenCalledOnce());
  expect(m.copy).toHaveBeenCalledWith(
    "# Title\n\n**body**\n\n## Notes\n\n- **2026-12-21 12:01**\n  first\n  line\n- **2026-12-21 12:03**\n  last",
  );
});
it("prompts for the first note", () => {
  m.empty = true;
  setup();
  expect(screen.getByText("tasks:inline.empty")).toBeInTheDocument();
});
