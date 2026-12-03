import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import useGetAssignedTasks from "@/hooks/queries/task/use-get-assigned-tasks";
import { UpNext } from "./up-next";

const { getAssignedTasks } = vi.hoisted(() => ({ getAssignedTasks: vi.fn() }));
vi.mock("@/fetchers/task/get-assigned-tasks", () => ({
  default: getAssignedTasks,
}));
vi.mock("react-i18next", async (original) => ({
  ...(await original<object>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: PropsWithChildren) => <a href="/my-tasks">{children}</a>,
}));
vi.mock("@/components/my-work/assigned-task-row", () => ({
  AssignedTaskRow: ({ task }: { task: { title: string } }) => (
    <span>{task.title}</span>
  ),
}));

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.clearAllMocks();
});

function Harness({ selectedDate }: { selectedDate?: Date }) {
  const query = useGetAssignedTasks("workspace");
  return (
    <UpNext
      tasks={query.data?.tasks}
      total={query.data?.total ?? 0}
      isLoading={query.isLoading}
      isError={query.isError}
      workspaceId="workspace"
      selectedDate={selectedDate}
    />
  );
}

function mount(selectedDate?: Date) {
  render(
    <QueryClientProvider client={client}>
      <Harness selectedDate={selectedDate} />
    </QueryClientProvider>,
  );
}

it("keeps loaded tasks visible after a transient background refresh failure", async () => {
  const todayIso = new Date().toISOString();
  getAssignedTasks.mockResolvedValue({
    tasks: [{ id: "task", title: "Still here", dueDate: todayIso }],
    total: 1,
  });
  mount();
  expect(await screen.findByText("Still here")).toBeVisible();
  getAssignedTasks.mockRejectedValue(new Error("Network unavailable"));
  await act(async () => {
    await client.refetchQueries({ queryKey: ["assigned-tasks", "workspace"] });
  });
  expect(screen.getByText("Still here")).toBeVisible();
  expect(
    screen.queryByText("workspace:myWork.loadError"),
  ).not.toBeInTheDocument();
});

it("shows only today and overdue tasks by default and hides future tasks", async () => {
  const now = new Date();
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
    12,
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    12,
  );

  getAssignedTasks.mockResolvedValue({
    tasks: [
      { id: "late", title: "Overdue item", dueDate: yesterday.toISOString() },
      { id: "today", title: "Today item", dueDate: today.toISOString() },
      { id: "future", title: "Tomorrow item", dueDate: tomorrow.toISOString() },
      { id: "undated", title: "Undated item", dueDate: null },
    ],
    total: 4,
  });

  mount();
  expect(await screen.findByText("Today item")).toBeVisible();
  expect(screen.getByText("Overdue item")).toBeVisible();
  expect(screen.queryByText("Tomorrow item")).not.toBeInTheDocument();
  expect(screen.queryByText("Undated item")).not.toBeInTheDocument();
});

it("shows only the selected day's tasks when jumping to another date", async () => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    12,
  );

  getAssignedTasks.mockResolvedValue({
    tasks: [
      { id: "today", title: "Today item", dueDate: today.toISOString() },
      { id: "future", title: "Tomorrow item", dueDate: tomorrow.toISOString() },
    ],
    total: 2,
  });

  mount(tomorrow);
  expect(await screen.findByText("Tomorrow item")).toBeVisible();
  expect(screen.queryByText("Today item")).not.toBeInTheDocument();
});

it("shows the load error when no tasks have been loaded", async () => {
  getAssignedTasks.mockRejectedValue(new Error("Network unavailable"));
  mount();
  expect(await screen.findByText("workspace:myWork.loadError")).toBeVisible();
});
