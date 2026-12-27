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
import useProjectStore from "@/store/project";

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
  useWorkspacePermission: () => ({
    canCreateTasks: () => true,
    canUpdateTasks: () => true,
  }),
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
  useProjectStore.getState().setProject(undefined);
  vi.clearAllMocks();
  localStorage.clear();
});

function renderExpanded(withFinal = false) {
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
  if (withFinal) {
    project.columns.push({
      ...project.columns[0],
      id: "shipped",
      slug: "shipped",
      isFinal: true,
      tasks: [],
    });
    useProjectStore.getState().setProject(project);
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ListView project={project} />
    </QueryClientProvider>,
  );
  if (withFinal) return;
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "tasks:listView.expandSubtasks" }),
  );
}

it("opens the composer below expanded children and closes on Escape", () => {
  renderExpanded();
  fireEvent.click(screen.getByText("+ tasks:inline.add"));
  const input = screen.getByRole("textbox");
  expect(input).toHaveFocus();
  expect(screen.getByText("child").compareDocumentPosition(input)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("completes only the expanded child without activating the row", async () => {
  renderExpanded();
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

it("checks a main list task outside the drag activator", async () => {
  renderExpanded(true);
  const box = screen.getByRole("checkbox", { name: "parent" });
  fireEvent.click(box);
  expect(box).toBeChecked();
  expect(mocks.sound).toHaveBeenCalledOnce();
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith("parent", {
      id: "parent",
      projectId: "p",
      status: "shipped",
    }),
  );
  expect(mocks.navigate).not.toHaveBeenCalled();
});
