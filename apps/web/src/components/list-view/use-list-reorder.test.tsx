import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import useProjectStore from "@/store/project";
import type { ProjectWithTasks } from "@/types/project";
import { useListTaskMove } from "@/hooks/mutations/task/use-list-task-move";
import { moveBoardTask } from "../kanban-board/move-task";

const mocks = vi.hoisted(() => ({ reorder: vi.fn(), error: vi.fn() }));
vi.mock("@/fetchers/task/reorder-tasks", () => ({ default: mocks.reorder }));
vi.mock("@/lib/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const project = {
  id: "p",
  plannedTasks: [],
  archivedTasks: [],
  columns: [
    {
      id: "col-1",
      slug: "todo",
      tasks: [
        { id: "a", status: "todo", position: 1, title: "Do not write this" },
      ],
    },
    {
      id: "col-2",
      slug: "done",
      tasks: [
        { id: "hidden", status: "done", position: 2 },
        { id: "b", status: "done", position: 3 },
      ],
    },
  ],
} as unknown as ProjectWithTasks;
const client = new QueryClient();
function mount() {
  client.setQueryData(["tasks", "p"], project);
  useProjectStore.getState().setProject(project);
  return renderHook(
    () =>
      useListTaskMove({
        projectId: project.id,
        completeProject: project,
        disabled: false,
        move: moveBoardTask,
      }).moveTask,
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}
afterEach(() => {
  client.clear();
  useProjectStore.getState().setProject(undefined);
  vi.resetAllMocks();
});

it("sends only status and position for a cross-column drop, with both full column snapshots", async () => {
  const { result, unmount } = mount();
  await act(async () => result.current("a", "col-2"));
  expect(mocks.reorder).toHaveBeenCalledExactlyOnceWith({
    projectId: "p",
    tasks: [{ id: "a", status: "done", position: 4 }],
    expectedTasks: [
      { id: "a", status: "todo", position: 1 },
      { id: "hidden", status: "done", position: 2 },
      { id: "b", status: "done", position: 3 },
    ],
  });
  expect(
    useProjectStore.getState().project?.columns[1].tasks.map((task) => task.id),
  ).toEqual(["hidden", "b", "a"]);
  unmount();
});

it("rolls back a rejected reorder without losing concurrent edits", async () => {
  const { result, unmount } = mount();
  mocks.reorder.mockImplementationOnce(async () => {
    const current = structuredClone(
      client.getQueryData<ProjectWithTasks>(["tasks", "p"])!,
    );
    current.columns[1].tasks[0].title = "New title";
    client.setQueryData(["tasks", "p"], current);
    throw new Error("Board changed");
  });
  await act(async () => result.current("a", "b"));
  const restored = useProjectStore.getState().project!;
  expect(restored.columns[0].tasks[0]).toMatchObject({
    id: "a",
    status: "todo",
    position: 1,
  });
  expect(restored.columns[1].tasks[0].title).toBe("New title");
  expect(mocks.error).toHaveBeenCalledWith("tasks:board.reorderFailed", {
    description: undefined,
  });
  unmount();
});
