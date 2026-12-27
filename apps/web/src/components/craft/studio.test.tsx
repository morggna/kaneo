import { Graph } from "./graph";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { Studio } from "./studio";
import { TaskCraftPanel } from "./task-craft-panel";
import type { Craft, Item } from "@/fetchers/craft";
const m = vi.hoisted(() => ({
  save: vi.fn(),
  link: vi.fn(),
  create: vi.fn(),
  sound: vi.fn(),
  remove: vi.fn(),
}));
const craft: Craft = {
  kind: "matter",
  version: 1,
  stage: "iterate",
  progress: 42,
  dormant: false,
  dormantReason: "",
  methodology: "",
  materials: [],
  qualCriteria: [],
  quantMetrics: [
    {
      id: "q",
      label: "distance",
      current: 1,
      target: 2,
      direction: "at_least",
      unit: "km",
      step: 1,
    },
  ],
  discoveries: [],
  precipitations: [
    {
      id: "v",
      version: 1,
      archivedAt: "2026-12-27",
      methodTakeaway: "repeat",
      quantSummary: "1/2",
    },
  ],
};
const task: Item = {
  id: "a",
  title: "Walk",
  number: 1,
  projectId: "p",
  projectSlug: "INB",
  projectName: "Inbox",
  status: "todo",
  firstOpenStatus: "todo",
  doneStatus: "done",
  isCompleted: false,
  craft,
  craftUpdatedAt: null,
  dueDate: null,
  subtaskCounts: { completed: 1, total: 2 },
};
const data = {
  items: [
    task,
    { ...task, id: "b", title: "Run", craft: { ...craft, precipitations: [] } },
    { ...task, id: "c", title: "Read", craft: { ...craft, kind: "idea" } },
  ],
  projects: [{ id: "p", name: "Inbox", slug: "INB" }],
  relations: [
    { id: "r", relationType: "boosts", sourceTaskId: "a", targetTaskId: "b" },
  ],
};
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/use-craft", () => ({
  useGetWorkspaceCraft: () => ({ data }),
  useTaskCraft: () => ({ data: { craft } }),
  useSaveCraft: () => ({ mutate: m.save, mutateAsync: m.save }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canCreateTasks: () => true,
  }),
}));
vi.mock("@/hooks/queries/project/use-get-project", () => ({
  default: () => ({ data: { slug: "INB" } }),
}));
vi.mock("@/hooks/queries/task/use-get-task", () => ({ default: () => ({}) }));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: m.create }),
}));
vi.mock("@/hooks/mutations/task/use-update-task-status", () => ({
  useUpdateTaskStatus: () => ({}),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutate: m.link, mutateAsync: m.link }),
}));
vi.mock("@/hooks/mutations/task-relation/use-delete-task-relation", () => ({
  default: () => ({ mutate: m.remove }),
}));
vi.mock("@/lib/completion-sound", () => ({ playCompleteSound: m.sound }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../task/task-details-content", () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("edits stages and celebrates only a newly met metric", () => {
  render(<TaskCraftPanel task={task} workspaceId="w" />);
  fireEvent.click(screen.getByText(/01 tasks:craft.principle/));
  expect(m.save).toHaveBeenCalledWith(
    expect.objectContaining({
      craft: expect.objectContaining({ stage: "principle" }),
    }),
    expect.anything(),
  );
  fireEvent.click(screen.getByText("+"));
  fireEvent.click(screen.getByText("+"));
  expect(m.sound).toHaveBeenCalledTimes(1);
  expect(
    document.body.querySelector(":scope > [data-completion-burst]"),
  ).toBeTruthy();
});
it("captures an Inbox idea only after IME commits", async () => {
  m.create.mockResolvedValue({ id: "new" });
  render(<Studio workspaceId="w" />);
  expect(screen.getByText("Walk")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "tasks:craft.ideas" }));
  const input = screen.getByPlaceholderText("tasks:craft.capture");
  fireEvent.change(input, { target: { value: "午餐" } });
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(m.create).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(m.create).toHaveBeenCalledWith(
    expect.objectContaining({
      status: "planned",
      title: "午餐",
      projectId: "p",
    }),
  );
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "new",
      craft: { kind: "idea" },
    }),
  );
});
it("inspects and edits directed graph links", () => {
  render(<Studio workspaceId="w" />);
  fireEvent.click(screen.getByText("tasks:craft.graph"));
  expect(document.querySelector('[data-edge="boosts"]')).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Walk" }));
  fireEvent.click(screen.getByText("common:actions.delete"));
  expect(m.remove).toHaveBeenCalledWith("r");
  fireEvent.change(screen.getByLabelText("tasks:craft.to"), {
    target: { value: "b" },
  });
  fireEvent.change(screen.getByLabelText("tasks:craft.link"), {
    target: { value: "hinders" },
  });
  fireEvent.click(screen.getByRole("button", { name: "tasks:craft.link" }));
  expect(m.link).toHaveBeenCalledWith(
    { sourceTaskId: "a", targetTaskId: "b", relationType: "hinders" },
    expect.anything(),
  );
});
it("reuses a snapshot with an edge and provenance", async () => {
  render(<Studio workspaceId="w" />);
  fireEvent.click(screen.getByText("tasks:craft.archive"));
  fireEvent.change(screen.getByLabelText("tasks:craft.reuse"), {
    target: { value: "b" },
  });
  expect(m.link).toHaveBeenCalledWith({
    sourceTaskId: "b",
    targetTaskId: "a",
    relationType: "reuses",
  });
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "b",
      craft: expect.objectContaining({
        materials: [
          expect.objectContaining({ sourceTaskId: "a", text: "repeat" }),
        ],
      }),
    }),
  );
});

it("drops orphan edges and rejects stale inspector and builder endpoints after a refresh", () => {
  const second = { ...task, id: "b", title: "Run" };
  const edge = {
    id: "r",
    sourceTaskId: "a",
    targetTaskId: "b",
    relationType: "boosts" as const,
  };
  const graph = (items: Item[]) => (
    <Graph
      editable
      open={vi.fn()}
      data={{
        projects: [],
        items,
        relations: [edge, { ...edge, id: "hidden", targetTaskId: "orphan-id" }],
      }}
    />
  );
  const view = render(graph([task, second]));
  expect(screen.queryByText("orphan-id")).toBeNull();
  expect(document.querySelectorAll("[data-edge]")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Walk" }));
  fireEvent.change(screen.getByLabelText("tasks:craft.to"), {
    target: { value: "b" },
  });
  const submit = screen.getByRole("button", { name: "tasks:craft.link" });
  expect(submit).toBeEnabled();
  view.rerender(graph([task]));
  expect(screen.getByLabelText("tasks:craft.to")).toHaveValue("");
  expect(submit).toBeDisabled();
  expect(document.querySelectorAll("[data-edge]")).toHaveLength(0);
  view.rerender(graph([second]));
  expect(screen.queryByText("tasks:craft.open")).toBeNull();
  expect(screen.getByLabelText("tasks:craft.from")).toHaveValue("");
  fireEvent.click(submit);
  expect(m.link).not.toHaveBeenCalled();
});
