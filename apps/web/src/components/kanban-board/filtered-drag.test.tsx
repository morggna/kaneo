import { act, cleanup, fireEvent, render } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { BoardSubtasks } from "./board-subtasks";
import { InlineSubtasks } from "./task-card/inline-subtasks";

import { useContext, type ReactNode } from "react";
import type { TaskReorder } from "@/fetchers/task/reorder-tasks";
import { sortTasks, type SortConfig } from "@/lib/sort-tasks";
import type { ProjectWithTasks } from "@/types/project";
import type Task from "@/types/task";
import KanbanBoard from "./index";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  error: vi.fn(),
  navigate: vi.fn(),
  project: null as unknown,
  edges: [] as {
    sourceTaskId: string;
    targetTaskId: string;
    relationType: string;
  }[],
  setProject: vi.fn(),
  reorder: vi.fn(),
  setQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
  dropAnimation: undefined as unknown,
  isReordering: false,
  isFetching: false,
  success: undefined as
    | ((
        result: unknown,
        variables: TaskReorder & { previousBoard: ProjectWithTasks },
      ) => void)
    | undefined,
}));
vi.mock("@/hooks/mutations/task/use-update-task-status", () => ({
  useUpdateTaskStatus: () => ({
    mutateAsync: async ({ onSaved, ...task }: { onSaved: () => void }) => {
      await mocks.update(task);
      onSaved();
    },
  }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("@tanstack/react-query", () => ({
  useIsFetching: () => Number(mocks.isFetching),
  useQueryClient: () => ({
    setQueryData: mocks.setQueryData,
    invalidateQueries: mocks.invalidateQueries,
    getQueryData: () => mocks.project,
    getQueryState: () => undefined,
  }),
  useMutation: ({ onSuccess }: { onSuccess: typeof mocks.success }) => {
    mocks.success = onSuccess;
    return { mutate: mocks.reorder, isPending: mocks.isReordering };
  },
}));
vi.mock("@/hooks/queries/task-relation/use-get-project-task-relations", () => ({
  default: () => ({ data: mocks.edges }),
}));
vi.mock("@kaneo/libs", () => ({ client: {} }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  useRouter: () => ({ preloadRoute: () => Promise.resolve() }),
}));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: vi.fn() },
  useTranslation: () => ({
    t: (key: string, options?: { sort?: string }) =>
      options?.sort
        ? `${key}:${options.sort}`
        : key === "tasks:subtasks.expand"
          ? "展开"
          : key === "tasks:subtasks.collapse"
            ? "收起"
            : key,
  }),
}));
vi.mock("@/store/project", () => ({
  default: () => ({ project: mocks.project, setProject: mocks.setProject }),
}));
vi.mock("@/store/background", () => ({
  useBackgroundStore: () => ({ setBackground: vi.fn() }),
}));
vi.mock("@/hooks/use-project-background", () => ({
  useProjectBackground: () => null,
}));
vi.mock("../bulk-selection/bulk-toolbar", () => ({ default: () => null }));
vi.mock("./column", () => ({
  default: function MockColumn({
    column,
    sortHint,
  }: {
    column: { id: string; tasks: Task[] };
    sortHint?: string;
  }) {
    const board = useContext(BoardSubtasks);
    return (
      <div
        data-archive={[...board!.archiveFor(column.id)].join(",")}
        data-testid={`column-${column.id}`}
        data-task-ids={column.tasks.map((task) => task.id).join(",")}
        data-sort-hint={sortHint}
      >
        {column.tasks.map((task) => (
          <InlineSubtasks
            key={task.id}
            task={task}
            workspaceId="w"
            completed={column.id === "done"}
          />
        ))}
      </div>
    );
  },
}));
vi.mock("./task-card/task-card-content", () => ({ default: () => null }));
vi.mock("@dnd-kit/core", () => ({
  DndContext: ({
    children,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDragCancel,
  }: {
    children: ReactNode;
    onDragStart: (event: unknown) => void;
    onDragOver: (event: unknown) => void;
    onDragEnd: (event: unknown) => void;
    onDragCancel: () => void;
  }) => {
    const hover = (overId: string) => () =>
      onDragOver({ active: { id: "a" }, over: { id: overId } });
    const drop = (overId: string) => () =>
      onDragEnd({ active: { id: "a" }, over: { id: overId } });
    return (
      <>
        {children}
        <button onClick={() => onDragStart({ active: { id: "a" } })}>
          start
        </button>
        <button onClick={hover("c")}>over-c</button>
        <button onClick={hover("todo")}>over-todo</button>
        <button onClick={() => onDragOver({ active: { id: "a" }, over: null })}>
          over-none
        </button>
        <button onClick={drop("b")}>drop</button>
        <button onClick={drop("a")}>drop-on-card</button>
        <button onClick={drop("c")}>drop-c</button>
        <button onClick={drop("d")}>drop-d</button>
        <button onClick={drop("doing")}>drop-doing</button>
        <button
          onClick={() => onDragEnd({ active: { id: "b" }, over: { id: "c" } })}
        >
          drop-b-on-c
        </button>
        <button onClick={() => onDragEnd({ active: { id: "a" }, over: null })}>
          drop-gap
        </button>
        <button onClick={() => onDragCancel()}>cancel</button>
      </>
    );
  },
  DragOverlay: ({ dropAnimation }: { dropAnimation: unknown }) => {
    mocks.dropAnimation = dropAnimation;
    return null;
  },
  MouseSensor: {},
  TouchSensor: {},
  KeyboardSensor: {},
  closestCorners: {},
  pointerWithin: {},
  useSensor: vi.fn(),
  useSensors: vi.fn(),
  defaultDropAnimationSideEffects: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.edges = [];
  mocks.isReordering = false;
  mocks.isFetching = false;
  mocks.dropAnimation = undefined;
});
afterEach(cleanup);
describe("filtered board dragging", () => {
  it("moves visible tasks past a legacy maximum and sends one canonical ordering mutation", () => {
    const columns = [
      {
        id: "todo",
        slug: "todo",
        tasks: [
          { id: "a", status: "todo", position: 0 },
          { id: "hidden", status: "todo", position: 1 },
          { id: "b", status: "todo", position: 2_147_483_647 },
        ],
      },
    ];
    const canonical = {
      id: "p",
      columns,
      plannedTasks: [],
      archivedTasks: [],
    } as unknown as ProjectWithTasks;
    mocks.project = canonical;
    const filtered = {
      ...canonical,
      columns: [
        {
          ...columns[0],
          tasks: columns[0].tasks.filter((task) => task.id !== "hidden"),
        },
      ],
    } as unknown as ProjectWithTasks;
    const view = render(<KanbanBoard project={filtered} />);
    fireEvent.click(view.getByText("drop"));
    expect(view.getByTestId("column-todo")).toHaveAttribute(
      "data-task-ids",
      "b,a",
    );
    expect(
      mocks.setProject.mock.calls[0][0].columns[0].tasks.map(
        (task: { id: string }) => task.id,
      ),
    ).toEqual(["hidden", "b", "a"]);
    expect(mocks.reorder).toHaveBeenCalledOnce();
    expect(mocks.reorder.mock.calls[0][0]).toMatchObject({
      expectedTasks: columns[0].tasks,
      tasks: [
        { id: "hidden", position: 0 },
        { id: "b", position: 1 },
        { id: "a", position: 2 },
      ],
    });
    mocks.success?.(null, mocks.reorder.mock.calls[0]?.[0]);
    expect(mocks.invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: ["assigned-tasks"],
    });
    expect(mocks.invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: ["workspace-activity"],
    });
    expect(mocks.invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: ["projects"],
    });
    view.unmount();
  });
});

it("rejects an in-flight Kanban drop after a failed refresh disables dragging", () => {
  const canonical = {
    id: "p",
    columns: [
      {
        id: "todo",
        slug: "todo",
        tasks: [
          { id: "a", status: "todo", position: 0 },
          { id: "b", status: "todo", position: 1 },
        ],
      },
    ],
    plannedTasks: [],
    archivedTasks: [],
  } as unknown as ProjectWithTasks;
  mocks.project = canonical;
  const view = render(<KanbanBoard project={canonical} />);
  fireEvent.click(view.getByText("start"));
  view.rerender(<KanbanBoard project={canonical} disableDragDrop />);
  fireEvent.click(view.getByText("drop"));
  expect(mocks.reorder).not.toHaveBeenCalled();
  expect(mocks.setProject).not.toHaveBeenCalled();
  expect(mocks.setQueryData).not.toHaveBeenCalled();
});

it("queues a second task move through the first save and refresh", () => {
  const canonical = {
    id: "p",
    columns: [
      {
        id: "todo",
        slug: "todo",
        tasks: [
          { id: "a", status: "todo", position: 0 },
          { id: "b", status: "todo", position: 1 },
        ],
      },
      {
        id: "doing",
        slug: "doing",
        tasks: [{ id: "c", status: "doing", position: 0 }],
      },
    ],
    plannedTasks: [],
    archivedTasks: [],
  } as unknown as ProjectWithTasks;
  mocks.project = canonical;
  const view = render(<KanbanBoard project={canonical} />);
  fireEvent.click(view.getByText("drop-c"));
  expect(mocks.reorder).toHaveBeenCalledOnce();

  const afterFirst = mocks.setProject.mock.calls[0][0];
  mocks.project = afterFirst;
  mocks.isReordering = true;
  view.rerender(<KanbanBoard project={afterFirst} />);
  fireEvent.click(view.getByText("drop-b-on-c"));
  expect(mocks.reorder).toHaveBeenCalledOnce();
  expect(view.getByTestId("column-doing")).toHaveAttribute(
    "data-task-ids",
    "c,b,a",
  );

  localStorage.clear();
  mocks.edges = [];
  mocks.isReordering = false;
  mocks.isFetching = true;
  act(() => mocks.reorder.mock.calls[0][1].onSettled());
  view.rerender(<KanbanBoard project={afterFirst} />);
  expect(mocks.reorder).toHaveBeenCalledOnce();

  mocks.isFetching = false;
  view.rerender(<KanbanBoard project={afterFirst} />);
  expect(mocks.reorder).toHaveBeenCalledTimes(2);
  const request = mocks.reorder.mock.calls[1][0];
  expect(request.previousBoard).toBe(afterFirst);
  expect(request.tasks).toContainEqual(
    expect.objectContaining({ id: "b", status: "doing" }),
  );
  expect(request.expectedTasks).toEqual(
    afterFirst.columns.flatMap((column: ProjectWithTasks["columns"][number]) =>
      column.tasks.map(({ id, position, status }) => ({
        id,
        position,
        status,
      })),
    ),
  );
});

it("refreshes personal work after a cross-column status change", () => {
  const project = {
    id: "p",
    columns: [
      {
        id: "todo",
        slug: "todo",
        tasks: [{ id: "a", status: "todo", position: 0 }],
      },
      {
        id: "done",
        slug: "done",
        tasks: [{ id: "b", status: "done", position: 0 }],
      },
    ],
    plannedTasks: [],
    archivedTasks: [],
  } as unknown as ProjectWithTasks;
  mocks.project = project;
  const view = render(<KanbanBoard project={project} />);
  fireEvent.click(view.getByText("drop"));
  expect(mocks.reorder).toHaveBeenCalledOnce();
  mocks.success?.(null, mocks.reorder.mock.calls[0]?.[0]);
  expect(mocks.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["assigned-tasks"],
  });
  expect(mocks.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["workspace-activity"],
  });
  expect(mocks.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["projects"],
  });
});

function crossColumnBoard() {
  return {
    id: "p",
    columns: [
      {
        id: "todo",
        slug: "todo",
        tasks: [{ id: "a", status: "todo", position: 0, priority: "low" }],
      },
      {
        id: "doing",
        slug: "doing",
        tasks: [
          { id: "c", status: "doing", position: 0, priority: "high" },
          { id: "d", status: "doing", position: 1, priority: "medium" },
        ],
      },
    ],
    plannedTasks: [],
    archivedTasks: [],
  } as unknown as ProjectWithTasks;
}

function shownIds(view: ReturnType<typeof render>, columnId: string) {
  return view.getByTestId(`column-${columnId}`).getAttribute("data-task-ids");
}

function savedIds(columnIndex: number) {
  return mocks.setProject.mock.calls[0][0].columns[columnIndex].tasks.map(
    (task: { id: string }) => task.id,
  );
}

it("applies the status filter to an optimistic cross-column drop", () => {
  const project = crossColumnBoard();
  mocks.project = project;
  const projectTasks = (tasks: Task[]) =>
    tasks.filter((task) => task.status === "todo");
  const filtered = {
    ...project,
    columns: project.columns.map((column) => ({
      ...column,
      tasks: projectTasks(column.tasks),
    })),
  };
  const view = render(
    <KanbanBoard
      project={filtered}
      completeProject={project}
      projectTasks={projectTasks}
    />,
  );

  fireEvent.click(view.getByText("start"));
  fireEvent.click(view.getByText("drop-doing"));
  expect(mocks.reorder).toHaveBeenCalledOnce();
  expect(shownIds(view, "todo")).toBe("");
  expect(shownIds(view, "doing")).toBe("");

  const updated = mocks.setQueryData.mock.calls[0][1] as ProjectWithTasks;
  const filteredUpdated = {
    ...updated,
    columns: updated.columns.map((column) => ({
      ...column,
      tasks: projectTasks(column.tasks),
    })),
  };
  view.rerender(
    <KanbanBoard
      project={filteredUpdated}
      completeProject={updated}
      projectTasks={projectTasks}
    />,
  );
  expect(shownIds(view, "doing")).toBe("");
});

it.each([
  { field: "number", direction: "asc", expected: "c,a,d" },
  { field: "number", direction: "desc", expected: "d,a,c" },
  { field: "priority", direction: "asc", expected: "d,a,c" },
  { field: "priority", direction: "desc", expected: "c,a,d" },
] satisfies (SortConfig & { expected: string })[])(
  "keeps the optimistic drop in $field $direction order",
  (sort) => {
    const project = crossColumnBoard();
    project.columns[0].tasks[0].number = 2;
    project.columns[0].tasks[0].priority = "medium";
    project.columns[1].tasks[0].number = 1;
    project.columns[1].tasks[1].number = 3;
    project.columns[1].tasks[1].priority = "low";
    const projectTasks = (tasks: Task[]) => sortTasks(tasks, sort);
    const sorted = {
      ...project,
      columns: project.columns.map((column) => ({
        ...column,
        tasks: projectTasks(column.tasks),
      })),
    };
    mocks.project = project;
    const view = render(
      <KanbanBoard
        project={sorted}
        completeProject={project}
        projectTasks={projectTasks}
        sortedByNumber={sort.field === "number"}
        sortedByPriority={sort.field === "priority"}
      />,
    );

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("drop-c"));
    const updated = mocks.setQueryData.mock.calls[0][1] as ProjectWithTasks;
    expect(shownIds(view, "doing")).toBe(sort.expected);

    const sortedUpdated = {
      ...updated,
      columns: updated.columns.map((column) => ({
        ...column,
        tasks: projectTasks(column.tasks),
      })),
    };
    view.rerender(
      <KanbanBoard
        project={sortedUpdated}
        completeProject={updated}
        projectTasks={projectTasks}
        sortedByNumber={sort.field === "number"}
        sortedByPriority={sort.field === "priority"}
      />,
    );
    expect(shownIds(view, "doing")).toBe(sort.expected);
  },
);

it("keeps a queued move sorted through the refresh and commit", () => {
  const project = crossColumnBoard();
  project.columns[0].tasks[0].priority = "medium";
  project.columns[1].tasks[1].priority = "low";
  const projectTasks = (tasks: Task[]) =>
    sortTasks(tasks, { field: "priority", direction: "desc" });
  const props = {
    project,
    completeProject: project,
    projectTasks,
    sortedByPriority: true,
  };
  mocks.project = project;
  mocks.isFetching = true;
  const view = render(<KanbanBoard {...props} />);

  fireEvent.click(view.getByText("start"));
  fireEvent.click(view.getByText("drop-c"));
  expect(mocks.reorder).not.toHaveBeenCalled();
  expect(shownIds(view, "doing")).toBe("c,a,d");

  mocks.isFetching = false;
  view.rerender(<KanbanBoard {...props} />);
  expect(mocks.reorder).toHaveBeenCalledOnce();
  expect(shownIds(view, "doing")).toBe("c,a,d");
});

describe("cross-column dragging", () => {
  it("previews the card in the hovered card's slot and drops it there", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    expect(shownIds(view, "todo")).toBe("");
    expect(shownIds(view, "doing")).toBe("a,c,d");

    fireEvent.click(view.getByText("drop-on-card"));
    expect(mocks.dropAnimation).toBeNull();
    expect(savedIds(1)).toEqual(["a", "c", "d"]);
    expect(mocks.setProject.mock.calls[0][0].columns[1].tasks[0].priority).toBe(
      "low",
    );
    expect(mocks.reorder).toHaveBeenCalledOnce();
    expect(mocks.reorder.mock.calls[0][0].tasks).toContainEqual({
      id: "a",
      position: 0,
      status: "doing",
    });
    expect(shownIds(view, "todo")).toBe("");
    expect(shownIds(view, "doing")).toBe("a,c,d");

    const updated = mocks.setQueryData.mock.calls[0][1] as ProjectWithTasks;
    view.rerender(<KanbanBoard project={updated} />);
    expect(shownIds(view, "doing")).toBe("a,c,d");
  });

  it("keeps the new order visible while a same-column move reaches the board", () => {
    const project = {
      id: "p",
      columns: [
        {
          id: "todo",
          slug: "todo",
          tasks: [
            { id: "a", status: "todo", position: 0 },
            { id: "b", status: "todo", position: 1 },
          ],
        },
      ],
      plannedTasks: [],
      archivedTasks: [],
    } as unknown as ProjectWithTasks;
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("drop"));

    expect(shownIds(view, "todo")).toBe("b,a");

    const updated = mocks.setQueryData.mock.calls[0][1] as ProjectWithTasks;
    view.rerender(<KanbanBoard project={updated} />);
    expect(shownIds(view, "todo")).toBe("b,a");
  });

  it("applies a final sortable hover inside the destination column", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    fireEvent.click(view.getByText("drop-c"));
    expect(savedIds(1)).toEqual(["c", "a", "d"]);
    expect(shownIds(view, "doing")).toBe("c,a,d");
  });

  it("restores the original board when saving fails", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    fireEvent.click(view.getByText("drop-on-card"));
    expect(shownIds(view, "doing")).toBe("a,c,d");

    act(() => mocks.reorder.mock.calls[0][1].onSettled(undefined, new Error()));
    expect(shownIds(view, "todo")).toBe("a");
    expect(shownIds(view, "doing")).toBe("c,d");
  });

  it("leaves the board unchanged when the card returns to its column", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    fireEvent.click(view.getByText("over-todo"));
    expect(shownIds(view, "todo")).toBe("a");
    expect(shownIds(view, "doing")).toBe("c,d");

    fireEvent.click(view.getByText("drop-on-card"));
    expect(mocks.setProject).not.toHaveBeenCalled();
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it("restores the board when the drag is cancelled", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    fireEvent.click(view.getByText("cancel"));
    expect(shownIds(view, "todo")).toBe("a");
    expect(shownIds(view, "doing")).toBe("c,d");
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it("cancels a previewed move released outside every column", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    fireEvent.click(view.getByText("over-none"));
    expect(shownIds(view, "todo")).toBe("a");
    expect(shownIds(view, "doing")).toBe("c,d");

    fireEvent.click(view.getByText("drop-gap"));
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it("ignores a release outside every column without a preview", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("drop-gap"));
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it("drops the preview once dragging is disabled mid-drag", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    expect(shownIds(view, "doing")).toBe("a,c,d");

    view.rerender(<KanbanBoard project={project} disableDragDrop />);
    fireEvent.click(view.getByText("over-c"));
    expect(shownIds(view, "todo")).toBe("a");
    expect(shownIds(view, "doing")).toBe("c,d");

    fireEvent.click(view.getByText("drop-gap"));
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it("keeps board updates that arrive during a drag", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(<KanbanBoard project={project} />);

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));

    const updated = crossColumnBoard();
    updated.columns[1].tasks.push({
      id: "e",
      status: "doing",
      position: 2,
    } as (typeof updated.columns)[number]["tasks"][number]);
    mocks.project = updated;
    view.rerender(<KanbanBoard project={updated} />);
    expect(shownIds(view, "doing")).toBe("a,c,d,e");

    fireEvent.click(view.getByText("drop-on-card"));
    expect(savedIds(1)).toEqual(["a", "c", "d", "e"]);
  });
});

describe.each([
  ["sortedByNumber", "tasks:sort.fields.number"],
  ["sortedByPriority", "tasks:sort.fields.priority"],
])("%s boards", (sortProp, sortLabel) => {
  it("hints at the sort and appends the dropped card", () => {
    const project = crossColumnBoard();
    mocks.project = project;
    const view = render(
      <KanbanBoard project={project} {...{ [sortProp]: true }} />,
    );

    fireEvent.click(view.getByText("start"));
    fireEvent.click(view.getByText("over-c"));
    expect(shownIds(view, "doing")).toBe("c,d");
    expect(view.getByTestId("column-doing")).toHaveAttribute(
      "data-sort-hint",
      `tasks:kanban.automaticallySortedHint:${sortLabel}`,
    );
    expect(view.getByTestId("column-todo")).not.toHaveAttribute(
      "data-sort-hint",
    );

    fireEvent.click(view.getByText("over-todo"));
    expect(view.getByTestId("column-todo")).toHaveAttribute(
      "data-sort-hint",
      `tasks:kanban.automaticallySortedHint:${sortLabel}`,
    );
    expect(view.getByTestId("column-doing")).not.toHaveAttribute(
      "data-sort-hint",
    );

    fireEvent.click(view.getByText("drop-c"));
    expect(savedIds(1)).toEqual(["c", "d", "a"]);
    expect(mocks.reorder).toHaveBeenCalledOnce();
    expect(view.getByTestId("column-doing")).not.toHaveAttribute(
      "data-sort-hint",
    );
  });
});

function hierarchyBoard() {
  const columns = [
    { id: "todo", slug: "todo", isFinal: false, tasks: ["a", "hidden", "b"] },
    { id: "done", slug: "done", isFinal: true, tasks: ["c", "d", "e"] },
  ].map((column) => ({
    ...column,
    tasks: column.tasks.map((id, position) => ({
      id,
      title: `Task ${id}`,
      position,
      status: column.slug,
      dueDate: id === "c" ? "2030-01-01T00:00:00Z" : null,
    })),
  }));
  const project = { id: "p", columns } as unknown as ProjectWithTasks;
  mocks.project = project;
  mocks.edges = [
    ["a", "hidden"],
    ["a", "c"],
    ["d", "e"],
  ].map(([sourceTaskId, targetTaskId]) => ({
    sourceTaskId,
    targetTaskId,
    relationType: "subtask",
  }));
  return project;
}

it("folds across columns, opens the completed child, persists per project and collapses", () => {
  const project = hierarchyBoard();
  const view = render(<KanbanBoard project={project} />);
  expect(view.getByTestId("column-todo").dataset.taskIds).toBe("a,b");
  expect(view.getByTestId("column-done").dataset.taskIds).toBe("d");
  expect(view.queryByText("Task c")).toBeNull();
  fireEvent.click(view.getByText("1/2"));
  expect(mocks.navigate).not.toHaveBeenCalled();
  const child = view.getByText("Task c");
  expect(child.parentElement!.classList.contains("line-through")).toBe(true);
  expect(child.parentElement?.parentElement?.querySelector("svg")).toBeTruthy();
  expect(child.parentElement?.querySelector("time")).toBeTruthy();
  fireEvent.click(child);
  expect(mocks.navigate).toHaveBeenCalledWith({
    to: ".",
    search: { taskId: "c" },
  });
  const key = "kaneo:board-view:expanded-subtasks:p";
  expect(localStorage.getItem(key)).toBe('{"a":true}');
  view.rerender(<KanbanBoard project={{ ...project, id: "q" }} />);
  expect(view.queryByText("Task c")).toBeNull();
  view.rerender(<KanbanBoard project={project} />);
  expect(view.getByText("Task c")).toBeTruthy();
  fireEvent.click(view.getByText("1/2"));
  expect(view.queryByText("Task c")).toBeNull();
  expect(localStorage.getItem(key)).toBeNull();
});

it("checks immediately, blocks repeats, and rolls back a failed request without opening the sheet", async () => {
  const project = hierarchyBoard();
  let fail!: (error: Error) => void;
  const request = new Promise<void>((_, reject) => {
    fail = reject;
  });
  mocks.update.mockReturnValueOnce(request);
  const view = render(<KanbanBoard project={project} />);
  const expand = view.getByText("1/2").closest("button");
  expect(expand).toHaveClass("ml-auto");
  expect(expand).toHaveTextContent("展开");
  fireEvent.click(view.getByText("1/2"));
  expect(expand).toHaveTextContent("收起");
  const box = view.getByRole("checkbox", { name: "Task hidden" });
  fireEvent.click(box);
  fireEvent.click(box);
  expect(mocks.update).toHaveBeenCalledOnce();
  expect(mocks.update).toHaveBeenCalledWith({
    id: "hidden",
    projectId: "p",
    status: "done",
  });
  expect(box).toBeDisabled();
  expect(expand).toHaveTextContent("2/2");
  expect(view.getByText("Task hidden").parentElement).toHaveClass(
    "line-through",
  );
  await act(async () => fail(new Error("offline")));
  expect(expand).toHaveTextContent("1/2");
  expect(box).toHaveAttribute("aria-checked", "false");
  expect(mocks.error).toHaveBeenCalledOnce();
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it("restores the previous column and falls back to the first open column", async () => {
  const project = hierarchyBoard();
  project.columns.unshift({
    ...project.columns[0],
    id: "backlog",
    slug: "backlog",
    tasks: [],
  });
  const view = render(<KanbanBoard project={project} />);
  fireEvent.click(view.getByText("1/2"));
  const box = view.getByRole("checkbox", { name: "Task hidden" });
  await act(async () => {
    fireEvent.click(box);
  });
  const refreshed = structuredClone(project);
  const child = refreshed.columns[1].tasks.splice(1, 1)[0];
  refreshed.columns[2].tasks.push({ ...child, status: "done" });
  mocks.project = refreshed;
  view.rerender(<KanbanBoard project={refreshed} />);
  await act(async () => {
    fireEvent.click(view.getByRole("checkbox", { name: "Task hidden" }));
  });
  expect(mocks.update).toHaveBeenLastCalledWith({
    id: "hidden",
    projectId: "p",
    status: "todo",
  });
  await act(async () => {
    fireEvent.click(view.getByRole("checkbox", { name: "Task c" }));
  });
  expect(mocks.update).toHaveBeenLastCalledWith({
    id: "c",
    projectId: "p",
    status: "backlog",
  });
});

it("disables completion without a final column", () => {
  const project = hierarchyBoard();
  project.columns[1].isFinal = false;
  const view = render(<KanbanBoard project={project} />);
  fireEvent.click(view.getByText("0/2"));
  expect(view.getAllByRole("checkbox")[0]).toBeDisabled();
});

it("can expand lookup-only children with Include subtasks disabled", () => {
  const project = hierarchyBoard();
  const filtered = {
    ...project,
    columns: project.columns.map((c) => ({
      ...c,
      tasks: c.tasks.filter((t) => t.id === "a"),
    })),
  };
  const view = render(
    <KanbanBoard
      project={filtered}
      subtaskLookupTasks={project.columns.flatMap((c) => c.tasks)}
    />,
  );
  fireEvent.click(view.getByText("1/2"));
  expect(view.getByText("Task c")).toBeTruthy();
});

it("surfaces a filtered orphan but protects it and shared descendants during archive", () => {
  const project = hierarchyBoard();
  mocks.edges.push({
    sourceTaskId: "a",
    targetTaskId: "e",
    relationType: "subtask",
  });
  const view = render(
    <KanbanBoard project={{ ...project, columns: project.columns.slice(1) }} />,
  );
  const done = view.getByTestId("column-done");
  expect(done.dataset.taskIds).toBe("c,d");
  expect(done.dataset.archive).toBe("d");
});

it("keeps a cycle reachable once and archives same-column descendants only", () => {
  const project = hierarchyBoard();
  mocks.edges.push({
    sourceTaskId: "hidden",
    targetTaskId: "a",
    relationType: "subtask",
  });
  const view = render(<KanbanBoard project={project} />);
  expect(view.getByTestId("column-done").dataset.archive).toBe("d,e");
  fireEvent.click(view.getByText("1/2"));
  expect(view.getAllByText("Task hidden")).toHaveLength(1);
  expect(view.queryByText("Task a")).toBeNull();
});

it.each(["drop", "drop-d"])(
  "retains folded tasks when reordering: %s",
  (action) => {
    const project = hierarchyBoard();
    const view = render(<KanbanBoard project={project} />);
    fireEvent.click(view.getByText(action));
    const updated = mocks.setProject.mock.calls[0][0] as ProjectWithTasks;
    expect(
      updated.columns.flatMap((c) => c.tasks.map((t) => t.id)).sort(),
    ).toEqual(["a", "b", "c", "d", "e", "hidden"]);
    expect(updated.columns[0].tasks.find((t) => t.id === "hidden")).toEqual(
      project.columns[0].tasks[1],
    );
    expect(updated.columns[1].tasks[0].id).toBe("c");
  },
);
it("never replays a queued card drop into a replaced same-slug column", () => {
  const original = crossColumnBoard();
  original.columns[0].columnId = "todo-id";
  original.columns[1].columnId = "original";
  mocks.project = original;
  mocks.isFetching = true;
  const view = render(<KanbanBoard project={original} />);
  fireEvent.click(view.getByText("drop-c"));
  const refreshed = structuredClone(original);
  refreshed.columns[1].columnId = "replacement";
  mocks.project = refreshed;
  mocks.isFetching = false;
  view.rerender(<KanbanBoard project={refreshed} />);
  expect(mocks.reorder).not.toHaveBeenCalled();
  expect(mocks.setQueryData).not.toHaveBeenCalled();
});
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canCreateTasks: () => true,
  }),
}));
