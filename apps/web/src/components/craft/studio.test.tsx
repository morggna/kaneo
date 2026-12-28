import { AiTriageDialog } from "./ai-triage-dialog";
import { ActiveMatters } from "../home/active-matters";
import { openIdeas } from "./model";
import type { Overview } from "@/fetchers/craft";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}));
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
  fresh: vi.fn(),
  refetch: vi.fn(),
  status: vi.fn(),
  save: vi.fn(),
  link: vi.fn(),
  create: vi.fn(),
  sound: vi.fn(),
  remove: vi.fn(),
  triage: vi.fn(),
  digest: vi.fn(),
}));
const craft: Craft = {
  kind: "matter",
  version: 1,
  stage: "iterate",
  progress: 42,
  dormant: false,
  dormantReason: "",
  methodology: "",
  materials: [{ id: "prep", text: "Shoes", done: false }],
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
  nextStep: {
    id: "s",
    projectId: "p",
    title: "Next walk",
    status: "todo",
    doneStatus: "done",
  },
  subtaskCounts: { completed: 1, total: 2 },
};
const data = {
  aiEnabled: true,
  items: [
    task,
    {
      ...task,
      id: "b",
      title: "Run",
      craft: { ...craft, materials: [], precipitations: [] },
    },
    { ...task, id: "c", title: "Read", craft: { ...craft, kind: "idea" } },
  ],
  projects: [{ id: "p", name: "Inbox", slug: "INB" }],
  relations: [
    { id: "r", relationType: "boosts", sourceTaskId: "a", targetTaskId: "b" },
  ],
};
vi.mock("@/lib/i18n", () => ({ i18n: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "zh-CN" },
    t: (key: string) => key,
  }),
}));
vi.mock("@/fetchers/craft", () => ({
  triageIdeas: m.triage,
  getTaskCraft: m.fresh,
}));
vi.mock("./use-apply-proposal", () => ({
  useApplyProposal: () => ({ digest: m.digest }),
}));
vi.mock("@/hooks/use-craft", () => ({
  useGetWorkspaceCraft: () => ({ data }),
  useTaskCraft: () => ({ data: { craft }, refetch: m.refetch }),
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
  useUpdateTaskStatus: () => ({ mutate: m.status }),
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
  data.items.splice(3);
  m.triage.mockReset();
  vi.clearAllMocks();
});
async function startTriage() {
  const idea = data.items[2]!;
  data.items.push(
    ...Array.from({ length: 15 }, (_, i) => ({
      ...idea,
      id: `x${i}`,
      title: `Idea ${i}`,
    })),
    { ...idea, id: "done", isCompleted: true },
  );
  const overview = data as Overview;
  render(
    <AiTriageDialog
      workspaceId="w"
      data={overview}
      ideas={openIdeas(overview)}
    />,
  );
  fireEvent.click(screen.getByText("tasks:craft.triage"));
  await waitFor(() => expect(m.triage).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("progressbar")).toHaveAttribute(
    "aria-valuemax",
    "16",
  );
}
function batch(ids: string[]) {
  return {
    summary: `summary ${ids[0]}`,
    suggestions: ids.map((ideaId) => ({
      ideaId,
      action: "keep_todo",
      reason: `reason ${ideaId}`,
    })),
  };
}
it("streams two concurrent batches, keeps earlier toggles and retries only failed IDs", async () => {
  const first = pendingBatch();
  const second = pendingBatch();
  m.triage
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockRejectedValueOnce({ status: 504 })
    .mockImplementation(async (_, ids) => batch(ids));
  await startTriage();
  second.resolve(batch(m.triage.mock.calls[1]![1]));
  await screen.findByText("reason x5");
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "6");
  const toggle = screen.getAllByRole("checkbox")[0]!;
  fireEvent.click(toggle);
  expect(m.triage.mock.calls.flatMap((call) => call[1])).toEqual(
    data.items.slice(2, -1).map((i) => i.id),
  );
  first.resolve(batch(m.triage.mock.calls[0]![1]));
  fireEvent.click(await screen.findByText("tasks:craft.batchRetry"));
  await screen.findByText("reason x14");
  expect(m.triage).toHaveBeenCalledTimes(4);
  expect(m.triage.mock.calls[3]![1]).toEqual(m.triage.mock.calls[2]![1]);
  expect(screen.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "16",
  );
  expect(toggle).not.toBeChecked();
  expect(screen.getAllByRole("checkbox")).toHaveLength(16);
});
it("aborts both requests on close and ignores late responses", async () => {
  const pending = pendingBatch();
  m.triage.mockReturnValue(pending.promise);
  await startTriage();
  fireEvent.click(screen.getByLabelText("common:actions.close"));
  expect(m.triage.mock.calls.every((call) => call[3].aborted)).toBe(true);
  pending.resolve(batch(["c"]));
  await pending.promise;
  expect(m.triage).toHaveBeenCalledTimes(2);
});
it("stops analysis and applies only the available cards", async () => {
  const first = pendingBatch();
  m.triage
    .mockReturnValueOnce(first.promise)
    .mockReturnValue(new Promise(() => {}));
  await startTriage();
  first.resolve(batch(m.triage.mock.calls[0]![1]));
  await screen.findByText("reason c");
  fireEvent.click(screen.getByText("tasks:craft.batchStop"));
  expect(m.triage.mock.calls[1]![3].aborted).toBe(true);
  fireEvent.click(screen.getByText("tasks:craft.confirm"));
  await waitFor(() => expect(m.digest).toHaveBeenCalledOnce());
  expect(m.digest.mock.calls[0]![1]).toHaveLength(6);
});
function pendingBatch() {
  let resolve!: (value: ReturnType<typeof batch>) => void;
  const promise = new Promise<ReturnType<typeof batch>>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
it("celebrates only a newly met metric", () => {
  render(<TaskCraftPanel task={task} workspaceId="w" />);
  fireEvent.click(screen.getByLabelText("distance +"));
  fireEvent.click(screen.getByLabelText("distance +"));
  expect(m.sound).toHaveBeenCalledTimes(1);
  expect(
    document.body.querySelector(":scope > [data-completion-burst]"),
  ).toBeTruthy();
});
it("captures an Inbox idea only after IME commits", async () => {
  m.create.mockResolvedValue({ id: "new" });
  render(<Studio workspaceId="w" />);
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
it("inspects and edits directed graph links", async () => {
  render(<Studio workspaceId="w" view="map" />);
  expect(document.querySelector('[data-edge="boosts"]')).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Walk" }));
  fireEvent.click(screen.getByText("common:actions.delete"));
  expect(m.remove).toHaveBeenCalledWith("r");
  await choose("to", "Run");
  await choose("link", "tasks:relations.hinders");
  fireEvent.click(screen.getByRole("button", { name: "tasks:craft.link" }));
  expect(m.link).toHaveBeenCalledWith(
    { sourceTaskId: "a", targetTaskId: "b", relationType: "hinders" },
    expect.anything(),
  );
});
it("reuses a snapshot with an edge and provenance", async () => {
  render(<Studio workspaceId="w" view="library" />);
  await choose("reuse", "[INB · Inbox] Run");
  expect(m.link).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("tasks:craft.inject"));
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

it("drops orphan edges and rejects stale inspector and builder endpoints after a refresh", async () => {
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
        aiEnabled: false,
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
  await choose("to", "Run");
  const submit = screen.getByRole("button", { name: "tasks:craft.link" });
  expect(submit).toBeDisabled();
  await choose("link", "tasks:relations.reuses");
  expect(submit).toBeEnabled();
  view.rerender(graph([task]));
  expect(screen.getByLabelText("tasks:craft.to")).toHaveAttribute(
    "data-placeholder",
  );
  expect(submit).toBeDisabled();
  expect(document.querySelectorAll("[data-edge]")).toHaveLength(0);
  view.rerender(graph([second]));
  expect(screen.queryByText("tasks:craft.open")).toBeNull();
  expect(screen.getByLabelText("tasks:craft.from")).toHaveAttribute(
    "data-placeholder",
  );
  fireEvent.click(submit);
  expect(m.link).not.toHaveBeenCalled();
});

async function choose(key: string, name: string) {
  const trigger = screen.getByRole("combobox", { name: `tasks:craft.${key}` });
  fireEvent.click(trigger);
  const option = await screen.findByRole("option", { name });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}
it("saves a lesson without changing the current version", () => {
  render(<TaskCraftPanel task={task} workspaceId="w" />);

  fireEvent.click(screen.getByText("tasks:craft.precipitate"));
  fireEvent.change(screen.getByPlaceholderText("tasks:craft.takeaway"), {
    target: { value: "Short walks" },
  });
  fireEvent.click(screen.getByText("tasks:craft.snapshot"));
  expect(m.save).toHaveBeenCalledWith(
    expect.objectContaining({
      craft: expect.objectContaining({
        version: 1,
        progress: 42,
        precipitations: [
          craft.precipitations[0],
          expect.objectContaining({
            version: 1,
            methodTakeaway: "Short walks",
            quantSummary: "distance: 1/2 km",
          }),
        ],
      }),
    }),
    expect.anything(),
  );
});
it("adds an upper-bound metric via the native picker", async () => {
  render(<TaskCraftPanel task={task} workspaceId="w" />);

  fireEvent.click(screen.getByRole("button", { name: "tasks:craft.metric" }));
  await choose("direction", "tasks:craft.at_most");
  fireEvent.change(screen.getByLabelText("tasks:craft.label"), {
    target: { value: "Minutes" },
  });
  fireEvent.change(screen.getByLabelText("tasks:craft.target"), {
    target: { value: "15" },
  });
  fireEvent.click(
    screen.getAllByRole("button", { name: "tasks:craft.metric" })[1],
  );
  expect(m.save).toHaveBeenCalledWith(
    expect.objectContaining({
      craft: expect.objectContaining({
        quantMetrics: [
          craft.quantMetrics[0],
          expect.objectContaining({ direction: "at_most", target: 15 }),
        ],
      }),
    }),
    expect.anything(),
  );
});
it("checks prep independently and keeps the step cue accurate", () => {
  render(<TaskCraftPanel task={task} workspaceId="w" />);
  expect(screen.getByText(/tasks:craft.materials 0\/1/)).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: "Shoes" }));
  expect(screen.getByText(/tasks:craft.materials 1\/1/)).toBeVisible();
  expect(m.save.mock.calls[0][0].craft.materials[0].done).toBe(true);
  expect(m.sound).toHaveBeenCalledOnce();
  const input = screen.getByPlaceholderText("tasks:craft.addPrep");
  fireEvent.change(input, { target: { value: "Water" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(m.save.mock.calls[1][0].craft.materials[1]).toMatchObject({
    text: "Water",
    done: false,
  });
});
it("creates a fresh plan with the saved lesson and unchecked prep", async () => {
  const original = craft.materials;
  craft.materials = [
    { id: "restricted", text: "Shoes", sourceTaskId: "source", done: true },
  ];
  m.create.mockResolvedValue({ id: "fresh" });
  render(<Studio workspaceId="w" view="library" />);
  fireEvent.click(screen.getByText("tasks:craft.reuseNew"));
  try {
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        taskId: "fresh",
        craft: {
          kind: "matter",
          methodology: "repeat",
          materials: [
            expect.objectContaining({
              id: expect.not.stringMatching(/^restricted$/),
              text: "Shoes",
              sourceTaskId: "source",
              done: false,
            }),
          ],
        },
      }),
    );
  } finally {
    craft.materials = original;
  }
});
it("discards a failed draft and reloads the server document without replaying the write", async () => {
  m.save.mockImplementationOnce((_payload, callbacks) => callbacks.onError());
  render(<TaskCraftPanel task={task} workspaceId="w" />);
  fireEvent.click(screen.getByRole("checkbox", { name: "Shoes" }));
  await waitFor(() => expect(m.refetch).toHaveBeenCalledOnce());
  expect(screen.getByRole("checkbox", { name: "Shoes" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(screen.queryByText("tasks:craft.retry")).toBeNull();
  expect(m.save).toHaveBeenCalledOnce();
});
it("changes only dormant on the freshly read plan and skips missing metrics", async () => {
  const latest = { ...craft, methodology: "Revised", quantMetrics: [] };
  m.fresh.mockResolvedValue({ craft: latest });
  render(<ActiveMatters workspaceId="w" />);
  fireEvent.click(screen.getAllByLabelText("distance +")[0]);
  await waitFor(() =>
    expect(screen.getAllByText("tasks:craft.pause")[0]).toBeEnabled(),
  );
  expect(m.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByText("tasks:craft.pause")[0]);
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "a",
      craft: { ...latest, dormant: true },
    }),
  );
  expect(m.fresh).toHaveBeenCalledTimes(2);
});
it("shows a direct link, nudges a fresh metric and completes the next step on Home", async () => {
  const latest = {
    ...craft,
    methodology: "Concurrent change",
    quantMetrics: [{ ...craft.quantMetrics[0], current: 5, step: 2 }],
  };
  m.fresh.mockResolvedValue({ craft: latest });
  render(<ActiveMatters workspaceId="w" />);
  expect(screen.getByText(/tasks:craft.boost/)).toBeVisible();
  fireEvent.click(screen.getAllByLabelText("distance +")[0]);
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "a",
      craft: {
        ...latest,
        quantMetrics: [{ ...latest.quantMetrics[0], current: 7 }],
      },
    }),
  );
  expect(m.fresh).toHaveBeenCalledExactlyOnceWith("a");
  fireEvent.click(screen.getAllByRole("checkbox", { name: "Next walk" })[0]);
  expect(m.status).toHaveBeenCalledWith(
    { id: "s", status: "done", projectId: "p" },
    expect.anything(),
  );
});
it("layers sources, hubs and sinks without stacking cards", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({
    ...task,
    id: String(i),
    title: `T${i}`,
  }));
  const relations = items.slice(1).map(({ id }) => ({
    id,
    sourceTaskId: id === "1" ? "0" : "1",
    targetTaskId: id,
    relationType: "boosts" as const,
  }));
  render(
    <Graph
      editable
      open={vi.fn()}
      data={{ aiEnabled: false, projects: [], items, relations }}
    />,
  );
  expect(screen.getByLabelText("T0")).toHaveAttribute("data-layer", "0");
  expect(screen.getByLabelText("T1")).toHaveAttribute("data-layer", "1");
  const sinks = Array.from(
    document.querySelectorAll<HTMLElement>('[data-layer="2"]'),
  );
  expect(new Set(sinks.map((n) => n.style.top)).size).toBe(5);
  expect(document.querySelector("select,progress")).toBeNull();
});

it("prioritizes preparation on Home and merges only its fresh row", async () => {
  const latest = {
    ...craft,
    methodology: "Changed",
    materials: [
      { id: "new", text: "Water", done: false },
      { id: "prep", text: "Revised", done: false },
    ],
  };
  m.fresh.mockResolvedValue({ craft: latest });
  render(<ActiveMatters workspaceId="w" />);
  expect(screen.getAllByRole("article")[0].parentElement).toHaveClass(
    "sm:grid-cols-2",
  );
  expect(screen.getByRole("progressbar", { name: "Walk" })).toHaveAttribute(
    "aria-valuenow",
    "33",
  );
  expect(screen.getAllByRole("checkbox", { name: "Next walk" })).toHaveLength(
    1,
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "Shoes" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "a",
      craft: {
        ...latest,
        materials: [
          latest.materials[0],
          { ...latest.materials[1], done: true },
        ],
      },
    }),
  );
  expect(m.sound).toHaveBeenCalledOnce();
  expect(document.querySelector("details")).toBeNull();
});
it("expands dormant cards without native details", () => {
  data.items.push({
    ...task,
    id: "later",
    title: "Later",
    craft: { ...craft, dormant: true, dormantReason: "Spring" },
  });
  render(<ActiveMatters workspaceId="w" />);
  expect(screen.queryByText("Spring")).toBeNull();
  fireEvent.click(screen.getByText(/tasks:craft.dormant/));
  expect(screen.getByText("Spring")).toBeVisible();
  expect(document.querySelector("details")).toBeNull();
});
it("navigates four journey steps and three segmented views", () => {
  const onSteps = vi.fn();
  render(<TaskCraftPanel task={task} workspaceId="w" onSteps={onSteps} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  fireEvent.click(screen.getByText("tasks:craft.principle v1"));
  expect(screen.getByText("tasks:craft.history")).toBeVisible();
  expect(document.querySelector("details")).toBeNull();
  fireEvent.click(screen.getByText("tasks:craft.precipitate"));
  expect(screen.getByText("repeat")).toBeVisible();
  fireEvent.click(screen.getByText("tasks:craft.iterate 1/2"));
  expect(onSteps).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("tasks:craft.verify"));
  expect(screen.getByText("tasks:craft.workTab").parentElement).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByText("tasks:craft.criterion")).toBeVisible();
  expect(document.querySelector("details")).toBeNull();
});
