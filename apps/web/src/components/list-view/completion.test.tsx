import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { ProjectWithTasks } from "@/types/project";
import ListView from ".";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  sound: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  useRouter: () => ({ preloadRoute: vi.fn() }),
}));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: vi.fn() },
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canUpdateTasks: () => true }),
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({}),
}));
vi.mock("@/hooks/use-keyboard-shortcuts", () => ({
  useRegisterShortcuts: vi.fn(),
}));
vi.mock("@/hooks/queries/task-relation/use-get-project-task-relations", () => ({
  default: () => ({
    data: [
      {
        sourceTaskId: "parent",
        targetTaskId: "child",
        relationType: "subtask",
      },
    ],
  }),
}));
vi.mock("../bulk-selection/bulk-toolbar", () => ({ default: () => null }));
vi.mock("../shared/modals/create-task-modal", () => ({ default: () => null }));
vi.mock("../shared/modals/archive-tasks-modal", () => ({
  ArchiveTasksModal: () => null,
}));
vi.mock("./task-row-body", () => ({
  TaskRowBody: ({ task }: { task: { title: string } }) => task.title,
}));
vi.mock("@/lib/completion-sound", () => ({ playCompleteSound: mocks.sound }));
vi.mock("@/fetchers/column/get-columns", () => ({
  default: async () => [{ slug: "shipped", isFinal: true }],
}));
vi.mock("@/fetchers/task/update-task-status", () => ({ default: mocks.save }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("completes only the expanded child without activating the row", async () => {
  const project = {
    id: "p",
    workspaceId: "w",
    columns: [
      {
        id: "todo",
        slug: "todo",
        name: "Todo",
        isFinal: false,
        tasks: ["parent", "child"].map((id) => ({
          id,
          title: id,
          projectId: "p",
          status: "todo",
        })),
      },
    ],
  } as ProjectWithTasks;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ListView project={project} />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "tasks:listView.expandSubtasks" }),
  );
  const box = screen.getByRole("checkbox");
  fireEvent.click(box);
  expect(box).toBeChecked();
  expect(mocks.sound).toHaveBeenCalledOnce();
  expect(
    document.body.querySelector("[data-completion-burst]")?.children,
  ).toHaveLength(13);
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith("child", {
      id: "child",
      status: "shipped",
      projectId: "p",
    }),
  );
  expect(mocks.navigate).not.toHaveBeenCalled();
});
