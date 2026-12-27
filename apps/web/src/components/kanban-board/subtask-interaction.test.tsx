import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { ProjectWithTasks } from "@/types/project";
import useProjectStore from "@/store/project";
import KanbanBoard from "./index";
import TaskCard from "./task-card";
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canCreateTasks: () => true,
  }),
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: m.create }),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutateAsync: m.link }),
}));

const m = vi.hoisted(() => ({
  create: vi.fn(async () => ({ id: "new" })),
  link: vi.fn(),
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  m.update.mockReset();
  useProjectStore.getState().setProject(undefined);
  localStorage.clear();
});

function setup() {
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
  const parentMenu = vi.fn();
  const board = (data: ProjectWithTasks) => (
    <QueryClientProvider client={client}>
      <div onContextMenu={parentMenu}>
        <KanbanBoard project={data} completeProject={data} />
      </div>
    </QueryClientProvider>
  );
  const view = render(board(project));
  fireEvent.click(view.getByText("0/7").closest("button")!);
  const box = view.getByRole("checkbox", { name: "child-0" });
  const rerender = (data: ProjectWithTasks) => {
    act(() => useProjectStore.getState().setProject(data));
    view.rerender(board(data));
  };
  return { view, box, project, client, parentMenu, rerender };
}

it("renames by F2 and child pencil, then adds inside a collapsed card", async () => {
  const { view, box } = setup();
  const card = view.container.querySelector('[data-task-id="parent"]')!;
  fireEvent.keyDown(card, { key: "F2" });
  fireEvent.keyDown(view.getByDisplayValue("parent"), { key: "Escape" });
  fireEvent.click(
    box
      .parentElement!.closest(".group\\/subtask")!
      .querySelector("button:has(.lucide-pencil)")!,
  );
  fireEvent.keyDown(view.getByDisplayValue("child-0"), { key: "Escape" });
  fireEvent.click(view.getByText("0/7").closest("button")!);
  fireEvent.click(card.querySelector("button:has(.lucide-list-plus)")!);
  const input = view.getByRole("textbox");
  fireEvent.change(input, { target: { value: "new child" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await vi.waitFor(() =>
    expect(m.link).toHaveBeenCalledWith({
      sourceTaskId: "parent",
      targetTaskId: "new",
      relationType: "subtask",
    }),
  );
  expect(input).toHaveFocus();
  expect(view.getByText("child-0")).toBeInTheDocument();
});

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function stallRefresh(client: QueryClient) {
  const refresh = deferred();
  vi.spyOn(client, "invalidateQueries").mockImplementation((filters) =>
    filters?.queryKey?.[0] === "tasks" ? refresh.promise : Promise.resolve(),
  );
  return refresh;
}

it("isolates context menus on child controls, rows and expanded whitespace", () => {
  const { box, view, parentMenu } = setup();
  const row = box.parentElement!;
  for (const target of [
    box,
    view.getByText("child-0"),
    row,
    row.parentElement!,
  ]) {
    fireEvent.contextMenu(target);
  }
  expect(parentMenu).not.toHaveBeenCalled();
});

it("keeps an inline completion through stale board renders and opens only the child", async () => {
  const { view, box, project, client, rerender } = setup();
  const refresh = stallRefresh(client);
  fireEvent.mouseDown(box);
  await act(async () => {
    fireEvent.click(box);
  });
  expect(m.update).toHaveBeenCalledExactlyOnceWith("child-0", {
    id: "child-0",
    projectId: "p",
    status: "done",
  });
  rerender(structuredClone(project));
  expect(box).toBeEnabled();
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
  rerender(refreshed);
  await act(async () => refresh.resolve());
  expect(view.getByRole("checkbox", { name: "child-0" })).toBeEnabled();
  expect(view.getByText("1/7")).toBeVisible();
});

it("blocks only the HTTP request and recovers from failed refresh", async () => {
  const { box, client } = setup();
  const request = deferred();
  m.update.mockReturnValueOnce(request.promise);
  const refresh = stallRefresh(client);
  await act(async () => {
    fireEvent.click(box);
  });
  expect(box).toBeDisabled();
  fireEvent.click(box);
  expect(m.update).toHaveBeenCalledTimes(1);
  await act(async () => request.resolve());
  expect(box).toBeEnabled();
  expect(box).toHaveAttribute("aria-checked", "true");
  await act(async () => refresh.reject(new Error("refresh failed")));
  expect(box).toBeEnabled();
  expect(box).toHaveAttribute("aria-checked", "false");
});

it("accepts a superseding external status during refresh", async () => {
  const { box, client, project, rerender } = setup();
  const refresh = stallRefresh(client);
  await act(async () => {
    fireEvent.click(box);
  });
  const external = structuredClone(project);
  external.columns[0].tasks[1].status = "review";
  rerender(external);
  expect(box).toBeEnabled();
  expect(box).toHaveAttribute("aria-checked", "false");
  await act(async () => refresh.resolve());
});

it("expires a stalled refresh after eight seconds", async () => {
  const { box, client } = setup();
  vi.useFakeTimers();
  const refresh = stallRefresh(client);
  await act(async () => {
    fireEvent.click(box);
  });
  expect(box).toHaveAttribute("aria-checked", "true");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(8000);
  });
  expect(box).toBeEnabled();
  expect(box).toHaveAttribute("aria-checked", "false");
  await act(async () => refresh.resolve());
});

it("completes the main board card without navigating and celebrates in a portal", async () => {
  const { view, client } = setup();
  const refresh = stallRefresh(client);
  const box = view.getByRole("checkbox", { name: "parent" });
  m.navigate.mockClear();
  await act(async () => {
    fireEvent.pointerDown(box);
    fireEvent.click(box);
  });
  expect(m.update).toHaveBeenCalledWith("parent", {
    id: "parent",
    projectId: "p",
    status: "done",
  });
  expect(m.navigate).not.toHaveBeenCalled();
  expect(box).toHaveAttribute("aria-checked", "true");
  expect(
    document.body.querySelector(":scope > [data-completion-burst]"),
  ).toBeTruthy();
  await act(async () => refresh.resolve());
});

it("reopens a main task on the second click before the first refresh settles", async () => {
  const { view, client } = setup();
  const refresh = stallRefresh(client);
  const box = view.getByRole("checkbox", { name: "parent" });
  await act(async () => {
    fireEvent.click(box);
  });
  expect(box).toBeChecked();
  expect(box).toBeEnabled();
  await act(async () => {
    fireEvent.click(box);
  });
  expect(m.update.mock.calls.map(([, input]) => input.status)).toEqual([
    "done",
    "todo",
  ]);
  expect(box).not.toBeChecked();
  await act(async () => refresh.resolve());
});
