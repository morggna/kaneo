import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { ProjectWithTasks } from "@/types/project";
import useProjectStore from "@/store/project";
import KanbanBoard from "./index";
import TaskCard from "./task-card";

const m = vi.hoisted(() => ({
  navigate: vi.fn(),
  update: vi.fn(),
  edges: Array.from({ length: 7 }, (_, i) => ({
    sourceTaskId: "parent",
    targetTaskId: `child-${i}`,
    relationType: "subtask",
  })),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => m.navigate,
  useRouter: () => ({ preloadRoute: vi.fn() }),
}));
vi.mock("@/hooks/queries/task-relation/use-get-project-task-relations", () => ({
  default: () => ({ data: m.edges }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { id: "w" } }),
}));
vi.mock(
  "@/hooks/queries/workspace-users/use-get-active-workspace-users",
  () => ({ useGetActiveWorkspaceUsers: () => ({}) }),
);
vi.mock("@/hooks/use-project-background", () => ({
  useProjectBackground: () => null,
}));
vi.mock("@/hooks/use-task-hover-prefetch", () => ({
  useTaskHoverPrefetch: () => ({}),
}));
vi.mock("@/hooks/mutations/task/use-delete-task", () => ({
  useDeleteTask: () => ({}),
}));
vi.mock("@/fetchers/task/update-task-status", () => ({ default: m.update }));
vi.mock("@/components/custom-fields/use-task-card-fields", () => ({
  useTaskCardFields: () => [],
}));
vi.mock("@/store/user-preferences", () => ({
  useUserPreferencesStore: () => ({}),
}));
vi.mock("./task-card-context-menu/task-card-context-menu-content", () => ({
  default: () => null,
}));
vi.mock("../bulk-selection/bulk-toolbar", () => ({ default: () => null }));
vi.mock("./column", () => ({
  default: ({ column }: { column: ProjectWithTasks["columns"][number] }) =>
    column.tasks.map((task) => (
      <TaskCard key={task.id} task={task} isFinalColumn={column.isFinal} />
    )),
}));

afterEach(() => {
  cleanup();
  useProjectStore.getState().setProject(undefined);
  localStorage.clear();
});

it("keeps an inline completion through stale board renders and opens only the child", async () => {
  const tasks = ["parent", ...m.edges.map((edge) => edge.targetTaskId)].map(
    (id, position) => ({
      id,
      position,
      title: id,
      projectId: "p",
      status: "todo",
      dueDate: position === 1 ? "2030-01-01T00:00:00Z" : null,
    }),
  );
  const project = {
    id: "p",
    columns: [
      { id: "todo", slug: "todo", isFinal: false, tasks },
      { id: "done", slug: "done", isFinal: true, tasks: [] },
    ],
  } as unknown as ProjectWithTasks;
  useProjectStore.getState().setProject(project);
  const client = new QueryClient();
  const board = (data: ProjectWithTasks) => (
    <QueryClientProvider client={client}>
      <KanbanBoard project={data} completeProject={data} />
    </QueryClientProvider>
  );
  const view = render(board(project));
  fireEvent.click(view.getByText("0/7").closest("button")!);
  const box = view.getByRole("checkbox", { name: "child-0" });
  fireEvent.mouseDown(box);
  await act(async () => {
    fireEvent.click(box);
  });
  expect(m.update).toHaveBeenCalledExactlyOnceWith("child-0", {
    id: "child-0",
    projectId: "p",
    status: "done",
  });
  view.rerender(board(structuredClone(project)));
  expect(box).toHaveAttribute("aria-checked", "true");
  expect(view.getByText("1/7")).toBeVisible();
  expect(
    document.body.querySelector(":scope > [data-completion-burst]"),
  ).toBeTruthy();
  const row = box.parentElement!;
  fireEvent.click(row);
  fireEvent.click(row.parentElement!);
  expect(m.navigate).not.toHaveBeenCalled();
  for (const target of [
    view.getByText("child-0"),
    row.querySelector("time")!,
    view.getByText("child-0").closest("button")!,
  ]) {
    fireEvent.mouseDown(target);
    fireEvent.click(target);
    expect(m.navigate).toHaveBeenCalledExactlyOnceWith({
      to: ".",
      search: { taskId: "child-0" },
    });
    m.navigate.mockClear();
  }
  const refreshed = structuredClone(project);
  const child = refreshed.columns[0].tasks.splice(1, 1)[0];
  refreshed.columns[1].tasks.push({ ...child, status: "done" });
  act(() => useProjectStore.getState().setProject(refreshed));
  view.rerender(board(refreshed));
  expect(view.getByRole("checkbox", { name: "child-0" })).toBeEnabled();
  expect(view.getByText("1/7")).toBeVisible();
});
