import {
  cleanup,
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
  vi.stubGlobal("__APP_VERSION__", "2.53.0 (r12)");
  data = structuredClone(initial);
  m.fresh.mockImplementation(() =>
    Promise.resolve({ craft: data.items[0].craft }),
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
function heading(title: string) {
  expect(
    screen.getByRole("heading", { level: 1, hidden: true }),
  ).toHaveTextContent(title);
}
function enter(label: string, text: string) {
  const input = screen.getByPlaceholderText(label);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
}
const app = <CardDeckApp workspaceId="w" />;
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
  fireEvent.click(screen.getByLabelText("tasks:deck.next"));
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
it("stacks active cards before dormant ones and flips via previews, arrows, dots, swipe and relations", () => {
  render(app);
  heading("Walk");
  fireEvent.click(screen.getByText("Run"));
  heading("Run");
  fireEvent.click(screen.getByLabelText("tasks:deck.prev"));
  heading("Walk");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  heading("Run");
  fireEvent.keyDown(screen.getByPlaceholderText("tasks:deck.step"), {
    key: "ArrowLeft",
  });
  heading("Run");
  fireEvent.click(screen.getByTitle("Walk"));
  fireEvent.click(screen.getByText(/tasks:craft.boost/));
  heading("Swim");
  const card = screen.getByRole("article");
  fireEvent.touchStart(card, { touches: [{ clientX: 180, clientY: 5 }] });
  fireEvent.touchEnd(card, { changedTouches: [{ clientX: 100, clientY: 5 }] });
  heading("Walk");
  fireEvent.click(screen.getByLabelText("tasks:deck.next"));
  heading("Run");
});
it("merges fresh prep and switches to direct steps, toggles and links a new step", async () => {
  const view = render(app);
  expect(screen.getByText("tasks:craft.pool")).toBeVisible();
  expect(screen.queryByText("Direct step")).toBeNull();
  m.fresh.mockResolvedValueOnce({ craft: { ...craft, methodology: "remote" } });
  fireEvent.click(screen.getByLabelText("Shoes"));
  await waitFor(() =>
    expect(m.success).toHaveBeenCalledWith("tasks:deck.ready"),
  );
  expect(m.sound).toHaveBeenCalled();
  expect(data.items[0].craft?.methodology).toBe("remote");
  view.rerender(<CardDeckApp workspaceId="w" />);
  expect(screen.queryByText("tasks:craft.pool")).toBeNull();
  expect(screen.queryByText("Other step")).toBeNull();
  fireEvent.click(screen.getByLabelText("Direct step"));
  expect(m.toggle).toHaveBeenCalled();
  enter("tasks:deck.step", "Another");
  await waitFor(() =>
    expect(m.link).toHaveBeenCalledWith({
      sourceTaskId: "a",
      targetTaskId: "created",
      relationType: "subtask",
    }),
  );
  click("prepared");
  expect(screen.getByLabelText("Shoes")).toBeChecked();
});
it("keeps secondary details in the dialog and saves a fresh nudge, discovery and takeaway", async () => {
  const view = render(app);
  expect(screen.queryByText("distance")).toBeNull();
  click("detail");
  await screen.findByRole("dialog");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  heading("Walk");
  m.fresh.mockResolvedValueOnce({
    craft: {
      ...craft,
      quantMetrics: [{ ...craft.quantMetrics[0], current: 5 }],
    },
  });
  fireEvent.click(screen.getByLabelText("distance +"));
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
  click("library");
  click("spawn");
  await waitFor(() => expect(m.save).toHaveBeenCalled());
  const row = m.save.mock.calls[0][0].craft.materials[0];
  expect(row).toMatchObject({
    done: false,
    sourceTaskId: "source",
    text: "Shoes",
  });
  expect(row.id).not.toBe("prep");
  await screen.findByRole("heading", { level: 1 });
  expect(screen.getByLabelText("Shoes")).not.toBeChecked();
  expect(screen.getByLabelText("tasks:deck.prev")).toBeVisible();
});
