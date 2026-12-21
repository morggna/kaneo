import { BoardSubtasks } from "../board-subtasks";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { ProjectWithTasks } from "@/types/project";
import { ColumnHeader } from "./column-header";
const m = vi.hoisted(() => ({
  project: undefined as ProjectWithTasks | undefined,
  archive: {} as {
    onConfirm?: () => void;
    disabled?: boolean;
    taskCount?: number;
  },
  mutate: vi.fn(),
  setProject: vi.fn(),
}));
vi.mock("@/hooks/mutations/task/use-update-task", () => ({
  useUpdateTask: () => ({ mutate: m.mutate }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canCreateTasks: () => true,
  }),
}));
vi.mock("@/store/project", () => ({
  default: () => ({ project: m.project, setProject: m.setProject }),
}));
vi.mock("@/components/shared/modals/create-task-modal", () => ({
  default: () => null,
}));
vi.mock("../../shared/modals/archive-tasks-modal", () => ({
  ArchiveTasksModal: (props: typeof m.archive) => {
    m.archive = props;
    return null;
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("prevents archive confirmation while the board is partial and uses the completed column afterward", () => {
  const column = {
    id: "done",
    name: "Done",
    slug: "done",
    isFinal: true,
    tasks: [{ id: "a" }],
  } as unknown as ProjectWithTasks["columns"][number];
  m.project = { id: "p", columns: [column] } as ProjectWithTasks;
  const { rerender } = render(<ColumnHeader column={column} />);
  fireEvent.click(screen.getByTitle(/archiveAllTooltip/));
  rerender(<ColumnHeader column={column} disableCollectionActions />);
  expect(screen.getByTitle(/archiveAllTooltip/).hasAttribute("disabled")).toBe(
    true,
  );
  expect(m.archive.disabled).toBe(true);
  act(() => m.archive.onConfirm?.());
  expect(m.mutate).not.toHaveBeenCalled();
  expect(m.setProject).not.toHaveBeenCalled();
  const complete = {
    ...column,
    tasks: [...column.tasks, { id: "b" }],
  } as typeof column;
  m.project = { ...m.project, columns: [complete] };
  rerender(<ColumnHeader column={complete} />);
  expect(m.archive.taskCount).toBe(2);
  act(() => m.archive.onConfirm?.());
  expect(m.mutate).toHaveBeenCalledTimes(2);
  expect(m.setProject).toHaveBeenCalledOnce();
});

it("counts visible roots but archives only approved tasks and keeps protected children", () => {
  const column = {
    id: "done",
    slug: "done",
    name: "Done",
    isFinal: true,
    tasks: [{ id: "root" }],
  } as unknown as ProjectWithTasks["columns"][number];
  const full = {
    ...column,
    tasks: [...column.tasks, { id: "child" }, { id: "protected" }],
  } as typeof column;
  m.project = { id: "p", columns: [full] } as ProjectWithTasks;
  const board = {
    archiveFor: () => new Set(["root", "child"]),
    columns: [full],
    completion: { optimisticStatusById: new Map(), toggle: vi.fn() },
    subtaskChildren: new Map(),
    tasksById: new Map(),
    toggleTaskExpanded: vi.fn(),
    expandedCardIds: {},
  };
  render(
    <BoardSubtasks.Provider value={board}>
      <ColumnHeader column={column} />
    </BoardSubtasks.Provider>,
  );
  expect(screen.getByText("1")).toBeTruthy();
  expect(m.archive.taskCount).toBe(2);
  act(() => m.archive.onConfirm?.());
  expect(m.mutate.mock.calls.map(([task]) => task.id)).toEqual([
    "root",
    "child",
  ]);
  expect(m.setProject.mock.calls[0][0].columns[0].tasks).toEqual([
    { id: "protected" },
  ]);
});
