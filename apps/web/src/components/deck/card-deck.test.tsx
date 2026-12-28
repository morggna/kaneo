import {
  cleanup,
  within,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import type { Craft, Item } from "@/fetchers/craft";
import { CardDeckApp } from "./card-deck-app";
const m = vi.hoisted(() => ({
  synthesize: vi.fn(),
  apply: vi.fn(),
  fresh: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  link: vi.fn(),
  toggle: vi.fn(),
  success: vi.fn(),
  sound: vi.fn(),
}));
const craft: Craft = {
  kind: "matter",
  version: 1,
  stage: "iterate",
  progress: 42,
  dormant: false,
  dormantReason: "",
  methodology: "",
  materials: [
    { id: "prep", text: "Shoes", sourceTaskId: "source", done: false },
  ],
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
const initial = {
  aiEnabled: true,
  items: [
    task,
    {
      ...task,
      id: "d",
      title: "Swim",
      craft: { ...craft, dormant: true, precipitations: [] },
    },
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
    { id: "r", relationType: "boosts", sourceTaskId: "a", targetTaskId: "d" },
  ],
};

let data = structuredClone(initial);
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    title,
  }: {
    children: React.ReactNode;
    className: string;
    title: string;
  }) => (
    <a href="/boards" className={className} title={title}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/i18n", () => ({ i18n: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "zh-CN" },
    t: (key: string) => key,
  }),
}));
vi.mock("@/store/user-preferences", () => ({
  useUserPreferencesStore: () => ({ theme: "light" }),
}));
vi.mock("@/hooks/use-voice-input", () => ({
  useVoiceInput: () => ({ supported: true }),
}));
vi.mock("@/fetchers/craft", () => ({
  getTaskCraft: m.fresh,
  fetchCraftSynthesize: m.synthesize,
}));
vi.mock("@/hooks/queries/workspace/use-active-workspace", () => ({
  default: () => ({ data: { name: "Home" } }),
}));
vi.mock("@/hooks/use-craft", () => ({
  useGetWorkspaceCraft: () => ({ data }),
  useSaveCraft: () => ({ mutateAsync: m.save }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canCreateTasks: () => true,
    canUpdateTasks: () => true,
  }),
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: m.create }),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutateAsync: m.link }),
}));
vi.mock("@/hooks/queries/task-relation/use-get-task-relations", () => ({
  default: () => ({
    data: [
      {
        relationType: "subtask",
        sourceTaskId: "a",
        targetTask: { ...task, title: "Direct step" },
      },
      {
        relationType: "subtask",
        sourceTaskId: "b",
        targetTask: { ...task, title: "Other step" },
      },
    ],
  }),
}));
vi.mock("../task/use-toggle-task-completion", () => ({
  useToggleTaskCompletion: () => ({ pending: new Map(), toggle: m.toggle }),
}));
vi.mock("../craft/use-apply-proposal", () => ({ useApplyProposal: vi.fn() }));
vi.mock("../craft/use-apply-synthesis", () => ({
  useApplySynthesis: () => m.apply,
}));
vi.mock("@/hooks/mutations/task/use-update-task-status", () => ({
  useUpdateTaskStatus: () => ({}),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: m.success, error: vi.fn() },
}));
vi.mock("@/lib/completion-sound", () => ({
  playCompleteSound: m.sound,
  playUncompleteSound: vi.fn(),
}));
beforeEach(() => {
  vi.stubGlobal("__APP_VERSION__", "2.53.0 (r13)");
  data = structuredClone(initial);
  m.fresh.mockImplementation((id: string) =>
    Promise.resolve({
      craft: data.items.find((i) => i.id === id)?.craft ?? null,
      exists: id !== "created",
    }),
  );
  m.create.mockResolvedValue({ id: "created" });
  m.save.mockImplementation(
    ({ taskId, craft: next }: { taskId: string; craft: Craft }) => {
      if (taskId === "a") data.items[0].craft = next;
      else if (taskId === "created")
        data.items.push({ ...task, id: taskId, craft: { ...craft, ...next } });
      return Promise.resolve();
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function click(name: string) {
  fireEvent.click(screen.getByText("tasks:deck." + name));
}
function widget(name: RegExp) {
  return within(screen.getByRole("article", { name }));
}
function pop() {
  fireEvent.click(
    widget(/deck.focus/).getByRole("button", { name: /deck.focus/ }),
  );
  return within(screen.getByRole("dialog"));
}
function enter(label: string, text: string) {
  const input = screen.getByPlaceholderText(label);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
}
const app = <CardDeckApp workspaceId="w" />;
it("opens the first incomplete preparation's owner and limits the preview to three rows", () => {
  data.items[0].craft!.materials[0].done = true;
  data.items[2].craft!.materials = Array.from({ length: 4 }, (_, i) => ({
    id: String(i),
    text: `Kit ${i}`,
    done: false,
  }));
  render(app);
  const prep = widget(/craft.pool/);
  expect(prep.getAllByRole("checkbox")).toHaveLength(3);
  expect(prep.queryByText("Shoes")).toBeNull();
  fireEvent.click(prep.getByText("tasks:craft.pool"));
  expect(screen.getByRole("dialog", { name: "Run" })).toBeVisible();
});
it("opens the focused matter when no active metric exists", () => {
  for (const i of data.items) i.craft!.quantMetrics = [];
  render(app);
  expect(widget(/deck.quant/).getByText("tasks:deck.setMetric")).toBeVisible();
  click("quant");
  expect(screen.getByRole("dialog", { name: "Walk" })).toBeVisible();
});
it("keeps the selected experience when popping the library open", () => {
  data.items[2].craft!.precipitations = [
    {
      ...craft.precipitations[0],
      archivedAt: "2026-12-25",
      methodTakeaway: "Try again",
    },
  ];
  render(app);
  const library = widget(/deck.experience/);
  fireEvent.click(library.getByLabelText("tasks:deck.next"));
  expect(library.getByText("Try again")).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(library.getByText(/deck.experience/));
  expect(
    within(screen.getByRole("dialog")).getByText("Try again"),
  ).toBeVisible();
});
it("reviews synthesis one card at a time before applying the chosen buckets", async () => {
  const clusters = ["First", "Second"].map((title) => ({
    title,
    id: title,
    bucket: "focus",
    why: title + " reason",
    itemIds: ["c"],
    duplicateIds: [],
    steps: [title + " step"],
    prepItems: [title + " prep"],
  }));
  m.synthesize.mockResolvedValue({ clusters, relations: [], summary: "Plan" });
  render(app);
  click("ideas");
  click("merge");
  await screen.findByText("First step");
  expect(screen.queryByText("Second prep")).toBeNull();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByLabelText("tasks:deck.next"),
  );
  expect(screen.getByText("Second prep")).toBeVisible();
  click("pause");
  expect(m.apply).not.toHaveBeenCalled();
  click("confirm");
  await waitFor(() =>
    expect(m.apply).toHaveBeenCalledWith(
      expect.objectContaining({
        clusters: [clusters[0], { ...clusters[1], bucket: "later" }],
      }),
      data,
    ),
  );
});
it("renders five interactive widgets, shows only active matters and flips stacks in place", () => {
  render(app);
  expect(screen.getAllByRole("article")).toHaveLength(5);
  expect(screen.getByText("Home")).toBeVisible();
  expect(screen.getByText("v2.53.0 (r13)")).toBeVisible();
  const focus = widget(/deck.focus/);
  expect(focus.getByRole("heading")).toHaveTextContent("Walk");
  expect(focus.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
  expect(focus.queryByTitle("Swim")).toBeNull();
  expect(widget(/deck.ideas/).getByText("1")).toBeVisible();
  expect(widget(/craft.pool/).getAllByRole("checkbox")).toHaveLength(1);
  expect(widget(/deck.experience/).getByText("repeat")).toBeVisible();
  fireEvent.click(focus.getByLabelText("tasks:deck.next"));
  expect(focus.getByText("Next walk")).toBeVisible();
  fireEvent.click(focus.getByTitle("Walk"));
  expect(focus.getByRole("heading")).toHaveTextContent("Walk");
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(focus.getByRole("heading")).toHaveTextContent("Run");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(focus.getByRole("heading")).toHaveTextContent("Walk");
  const metric = widget(/deck.quant/);
  fireEvent.click(metric.getByLabelText("tasks:deck.next"));
  expect(metric.getByText(/Run/)).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
});
it.each([/deck.focus/, /craft.pool/])(
  "merges fresh prep from %s without opening a card",
  async (name) => {
    render(app);
    m.fresh.mockResolvedValueOnce({
      craft: { ...craft, methodology: "remote" },
    });
    fireEvent.click(widget(name).getByLabelText("Shoes"));
    await waitFor(() => expect(m.save).toHaveBeenCalled());
    expect(m.fresh).toHaveBeenCalledWith("a");
    expect(data.items[0].craft).toMatchObject({
      methodology: "remote",
      materials: [{ done: true, sourceTaskId: "source" }],
    });
    expect(m.sound).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  },
);
it("nudges from the latest metric and celebrates crossing its target in place", async () => {
  render(app);
  m.fresh.mockResolvedValueOnce({
    craft: {
      ...craft,
      methodology: "latest",
      quantMetrics: [{ ...craft.quantMetrics[0], current: 5, target: 6 }],
    },
  });
  fireEvent.click(widget(/deck.quant/).getByLabelText("distance +"));
  await waitFor(() => expect(m.sound).toHaveBeenCalled());
  expect(m.fresh).toHaveBeenCalledWith("a");
  expect(data.items[0].craft).toMatchObject({
    methodology: "latest",
    quantMetrics: [{ current: 6 }],
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("opens method and links before prep, steps and numbers, switches related matters directly", () => {
  render(app);
  const card = pop();
  const headings = [
    /deck.method/,
    /craft.pool/,
    /craft.steps/,
    /deck.quant/,
  ].map((name) => card.getByRole("heading", { name }));
  for (const [i, h] of headings.slice(1).entries())
    expect(
      headings[i].compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(card.getByRole("heading", { name: "Walk" })).toBeVisible();
  fireEvent.click(card.getByText(/tasks:craft.boost/));
  expect(screen.getByRole("dialog", { name: "Swim" })).toBeVisible();
});
it("toggles only direct steps and links a new step", async () => {
  render(app);
  const card = pop();
  expect(card.queryByText("Other step")).toBeNull();
  fireEvent.click(card.getByLabelText("Direct step"));
  expect(m.toggle).toHaveBeenCalled();
  enter("tasks:deck.step", "Another");
  await waitFor(() =>
    expect(m.link).toHaveBeenCalledWith({
      sourceTaskId: "a",
      targetTaskId: "created",
      relationType: "subtask",
    }),
  );
});
it("falls back to paused matters and restores them from the library with a fresh merge", async () => {
  data.items = data.items.filter((i) => i.id === "d");
  render(app);
  expect(widget(/deck.focus/).getByRole("heading")).toHaveTextContent("Swim");
  fireEvent.click(screen.getByText("tasks:deck.paused"));
  click("resume");
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "d",
      craft: expect.objectContaining({ dormant: false }),
    }),
  );
  expect(m.fresh).toHaveBeenCalledWith("d");
});
it("keeps secondary details in the dialog and saves a fresh nudge, discovery and takeaway", async () => {
  const view = render(app);
  const card = pop();
  await screen.findByRole("dialog");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(card.getByRole("heading", { name: "Walk" })).toBeVisible();
  m.fresh.mockResolvedValueOnce({
    craft: {
      ...craft,
      quantMetrics: [{ ...craft.quantMetrics[0], current: 5 }],
    },
  });
  fireEvent.click(card.getByLabelText("distance +"));
  await waitFor(() =>
    expect(data.items[0].craft?.quantMetrics[0].current).toBe(6),
  );
  click("upgrade");
  enter("tasks:craft.notes", "Insight");
  await waitFor(() => expect(data.items[0].craft?.version).toBe(2));
  view.rerender(<CardDeckApp workspaceId="w" />);
  expect(screen.getByText("Insight")).toBeVisible();
  fireEvent.change(screen.getByPlaceholderText("tasks:craft.takeaway"), {
    target: { value: "Reusable" },
  });
  fireEvent.click(screen.getByText("tasks:craft.save"));
  await waitFor(() =>
    expect(data.items[0].craft?.precipitations.at(-1)).toMatchObject({
      methodTakeaway: "Reusable",
      version: 2,
    }),
  );
  expect(m.fresh).toHaveBeenCalledTimes(3);
});
it("captures an inbox idea from the pop-out", async () => {
  render(app);
  click("capture");
  await screen.findByRole("dialog");
  enter("tasks:craft.capture", "Idea");
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      taskId: "created",
      craft: { kind: "idea" },
    }),
  );
  expect(m.create).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "p",
      title: "Idea",
      status: "planned",
    }),
  );
});
it("spawns a new front card with fresh prep IDs and retained sources", async () => {
  data.items[0].craft!.materials[0].done = true;
  render(app);
  fireEvent.click(screen.getByText(/tasks:deck.experience/));
  click("spawn");
  await waitFor(() => expect(m.save).toHaveBeenCalled());
  const row = m.save.mock.calls[0][0].craft.materials[0];
  expect(row).toMatchObject({
    done: false,
    sourceTaskId: "source",
    text: "Shoes",
  });
  expect(row.id).not.toBe("prep");
  expect(m.fresh).toHaveBeenCalledWith("created");
  const dialog = await screen.findByRole("dialog", { name: "Walk" });
  expect(within(dialog).getByLabelText("Shoes")).not.toBeChecked();
});
