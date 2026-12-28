import { AiSynthesizeDialog } from "./ai-synthesize-dialog";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AiPlanDialog } from "./ai-plan-dialog";
import { mergeDraft } from "./use-apply-proposal";
import { AiTriageDialog } from "./ai-triage-dialog";
import type { Item, Overview } from "@/fetchers/craft";
const m = vi.hoisted(() => ({
  fresh: vi.fn(),
  synth: vi.fn(),
  plan: vi.fn(),
  triage: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  link: vi.fn(),
  status: vi.fn(),
  sound: vi.fn(),
  get: vi.fn(),
  latest: vi.fn(),
  relations: vi.fn(),
  canCreate: vi.fn(),
  reset: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/fetchers/task/get-task", () => ({ default: m.latest }));
vi.mock("@/fetchers/task-relation/get-task-relations", () => ({
  default: m.relations,
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({
    canUpdateTasks: () => true,
    canCreateTasks: m.canCreate,
  }),
}));
vi.mock("@/lib/i18n", () => ({ i18n: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ i18n: { language: "zh-CN" }, t: (s: string) => s }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: m.error, success: vi.fn() } }));
vi.mock("@/lib/completion-sound", () => ({ playCompleteSound: m.sound }));
vi.mock("@/hooks/use-craft", () => ({
  useGetWorkspaceCraft: () => ({ data }),
  useSaveCraft: () => ({ mutateAsync: m.save }),
}));
vi.mock("@/fetchers/craft", () => ({
  fetchCraftSynthesize: m.synth,
  planTask: m.plan,
  triageIdeas: m.triage,
  getTaskCraft: m.get,
  resetIdea: m.reset,
  getWorkspaceCraft: async () => m.fresh() ?? data,
}));
vi.mock("@/hooks/mutations/task/use-create-task", () => ({
  default: () => ({ mutateAsync: m.create }),
}));
vi.mock("@/hooks/mutations/task/use-update-task-status", () => ({
  useUpdateTaskStatus: () => ({ mutateAsync: m.status }),
}));
vi.mock("@/hooks/mutations/task-relation/use-create-task-relation", () => ({
  default: () => ({ mutateAsync: m.link }),
}));
const item: Item = {
  id: "i",
  title: "Walk",
  status: "planned",
  projectId: "p",
  projectName: "Inbox",
  projectSlug: "INB",
  number: 1,
  firstOpenStatus: "todo",
  doneStatus: "done",
  isCompleted: false,
  craft: null,
  craftUpdatedAt: null,
  dueDate: null,
  subtaskCounts: { total: 0, completed: 0 },
};
const ideas = [item, { ...item, id: "j", title: "Read" }];
const data: Overview = {
  aiEnabled: true,
  projects: [
    {
      id: "p",
      name: "Inbox",
      slug: "INB",
      icon: null,
      firstOpenStatus: "todo",
      doneStatus: "done",
    },
  ],
  items: ideas,
  relations: [],
};
beforeEach(() => {
  m.latest.mockResolvedValue(item);
  m.canCreate.mockReturnValue(true);
  m.relations.mockResolvedValue([]);
  m.get.mockResolvedValue({ craft: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show(dialog: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      {dialog}
    </QueryClientProvider>,
  );
}
it("skips existing and proposed reverse links while keeping different relation types", async () => {
  const preview: Overview = {
    ...data,
    relations: [
      {
        id: "old",
        sourceTaskId: "j",
        targetTaskId: "i",
        relationType: "boosts",
      },
    ],
  };
  m.fresh.mockReturnValue(preview);
  const clusters = ideas.map((i) => ({
    id: i.id,
    title: i.title,
    bucket: "focus",
    why: "next",
    itemIds: [i.id],
    duplicateIds: [],
  }));
  const edge = {
    fromClusterId: "i",
    toClusterId: "j",
    relationType: "boosts",
    reason: "related",
  };
  m.synth.mockResolvedValue({
    summary: "Connections",
    clusters,
    relations: [
      edge,
      { ...edge, relationType: "blocks" },
      { ...edge, relationType: "blocks", fromClusterId: "j", toClusterId: "i" },
    ],
  });
  show(<AiSynthesizeDialog workspaceId="w" data={preview} />);
  fireEvent.click(screen.getByText("tasks:craft.synthesize"));
  await screen.findByText("Connections");
  fireEvent.click(screen.getByText("tasks:craft.applyPlan"));
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.link).toHaveBeenCalledExactlyOnceWith({
    sourceTaskId: "i",
    targetTaskId: "j",
    relationType: "blocks",
  });
  expect(m.error).not.toHaveBeenCalled();
});
it("merges existing plans, preserves checked prep, cleans only empty markers and links confirmed groups", async () => {
  const marker = {
    kind: "idea" as const,
    stage: "principle" as const,
    version: 1,
    progress: 0,
    dormant: false,
    dormantReason: "",
    methodology: "",
    materials: [],
    qualCriteria: [],
    quantMetrics: [],
    discoveries: [],
    precipitations: [],
  };
  const saved = {
    ...marker,
    kind: "matter" as const,
    methodology: "Original",
    materials: [{ id: "old", text: "Shoes", done: true }],
  };
  const preview: Overview = {
    ...data,
    items: [
      { ...item, craft: marker },
      ideas[1],
      { ...item, id: "duplicate", title: "Spare" },
      { ...item, id: "existing", title: "Training", craft: saved },
      { ...item, id: "skip", title: "Not yet" },
    ],
  };
  m.fresh.mockReturnValue(preview);
  m.get.mockImplementation(async (id: string) => ({
    craft: id === "existing" ? saved : null,
  }));
  const first = {
    id: "one",
    title: "Walk more",
    bucket: "focus",
    why: "fitness",
    existingMatterId: "existing",
    itemIds: ["i", "duplicate"],
    duplicateIds: ["duplicate"],
    approach: "Daily",
    prepItems: ["Shoes", "Water"],
    qualGoal: "Feel better",
    quantMetric: {
      label: "Distance",
      unit: "km",
      direction: "at_least",
      target: 2,
    },
  };
  m.synth.mockResolvedValue({
    summary: "Merge draft",
    clusters: [
      first,
      {
        id: "two",
        title: "Read",
        why: "rest",
        bucket: "later",
        itemIds: ["j"],
        duplicateIds: [],
      },
      {
        id: "three",
        title: "Skip",
        why: "optional",
        bucket: "drop",
        itemIds: ["skip"],
        duplicateIds: ["skip"],
      },
    ],
    relations: [
      {
        fromClusterId: "one",
        toClusterId: "two",
        relationType: "boosts",
        reason: "Connected",
      },
    ],
  });
  show(<AiSynthesizeDialog workspaceId="w" data={preview} />);
  fireEvent.click(screen.getByText("tasks:craft.synthesize"));
  await screen.findByText("Merge draft");
  expect(m.reset).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("tasks:craft.applyPlan"));
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.save).toHaveBeenCalledTimes(2);
  expect(m.save.mock.calls[0][0].craft).toMatchObject({
    methodology: "Original\n\nDaily",
    materials: [saved.materials[0], { text: "Water", done: false }],
    qualCriteria: [{ text: "Feel better", done: false }],
    quantMetrics: [{ current: 0, step: 1, target: 2 }],
  });
  expect(m.reset).toHaveBeenCalledExactlyOnceWith("i");
  expect(m.status).toHaveBeenCalledExactlyOnceWith({
    id: "duplicate",
    projectId: "p",
    status: "archived",
  });
  expect(m.link).toHaveBeenCalledWith({
    sourceTaskId: "existing",
    targetTaskId: "j",
    relationType: "boosts",
  });
});
it.each([
  [504, "aiTimeout"],
  [429, "aiRateLimit"],
  [502, "aiError"],
] as const)("distinguishes HTTP %s in both dialogs", async (status, key) => {
  m.plan.mockRejectedValue({ status });
  m.triage.mockRejectedValue({ status });
  show(<AiPlanDialog enabled workspaceId="w" task={item} />);
  fireEvent.click(screen.getByText("tasks:craft.aiPlan"));
  await screen.findByText(`tasks:craft.${key}`);
  cleanup();
  show(<AiTriageDialog data={data} workspaceId="w" ideas={ideas} />);
  fireEvent.click(screen.getByText("tasks:craft.triage"));
  await screen.findByText(`tasks:craft.${key}`);
});
it("disables unconfigured AI", () => {
  show(<AiPlanDialog enabled={false} workspaceId="w" task={item} />);
  fireEvent.click(screen.getByRole("button"));
  expect(m.plan).not.toHaveBeenCalled();
});
const proposal = {
  summary: "Preview",
  methodology: "Method",
  stage: "route",
  materials: [],
  routeSteps: [" step ", "STEP", "new", " NEW "],
  quantMetrics: [],
  qualCriteria: [],
  relations: [],
};
async function confirmPlan() {
  m.plan.mockResolvedValue(proposal);
  show(<AiPlanDialog enabled workspaceId="w" task={item} />);
  fireEvent.click(screen.getByText("tasks:craft.aiPlan"));
  await screen.findByText("Preview");
  fireEvent.click(screen.getByText("tasks:craft.write"));
}
it("preserves identical methodology without appending a second copy", () => {
  const plan = { ...proposal, stage: "route" as const };
  const original = {
    kind: "matter" as const,
    stage: "route" as const,
    methodology: " Method ",
    version: 1,
    dormant: false,
    dormantReason: "",
    progress: 0,
    materials: [],
    quantMetrics: [],
    qualCriteria: [],
    discoveries: [],
    precipitations: [],
  };
  expect(mergeDraft(original, plan).methodology).toBe(original.methodology);
});
it("rechecks the source status before archiving an idea", async () => {
  m.latest
    .mockResolvedValueOnce(item)
    .mockResolvedValueOnce({ ...item, status: "done" });
  m.triage.mockResolvedValue({
    summary: "Digest",
    suggestions: [{ ideaId: "i", action: "defer_or_drop", reason: "later" }],
  });
  show(<AiTriageDialog data={data} workspaceId="w" ideas={ideas} />);
  fireEvent.click(screen.getByText("tasks:craft.triage"));
  await screen.findByText("Digest");
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("tasks:craft.confirm"));
  await waitFor(() => expect(m.error).toHaveBeenCalledOnce());
  expect(m.status).not.toHaveBeenCalled();
});
it("skips route creation without permission", async () => {
  m.canCreate.mockReturnValue(false);
  await confirmPlan();
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.create).not.toHaveBeenCalled();
  expect(m.relations).not.toHaveBeenCalled();
  expect(m.save).toHaveBeenCalledOnce();
});
it("deduplicates existing and proposed subtasks after normalizing titles", async () => {
  m.relations.mockResolvedValue([
    {
      sourceTaskId: "i",
      relationType: "subtask",
      targetTask: { title: "sTEp " },
    },
  ]);
  m.create.mockResolvedValue({ id: "child" });
  await confirmPlan();
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.create).toHaveBeenCalledOnce();
  expect(m.create).toHaveBeenCalledWith(
    expect.objectContaining({ title: "new" }),
  );
});
it.each([{ projectId: "moved" }, { status: "done" }])(
  "rejects a stale plan before writing %o",
  async (change) => {
    m.latest.mockResolvedValue({ ...item, ...change });
    await confirmPlan();
    await waitFor(() => expect(m.error).toHaveBeenCalledOnce());
    expect(m.save).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  },
);
it("stops before linking a newly created child if the parent moves", async () => {
  m.latest
    .mockResolvedValueOnce(item)
    .mockResolvedValueOnce(item)
    .mockResolvedValueOnce({ ...item, projectId: "elsewhere" });
  m.create.mockResolvedValue({ id: "child" });
  await confirmPlan();
  await waitFor(() => expect(m.error).toHaveBeenCalledOnce());
  expect(m.create).toHaveBeenCalledOnce();
  expect(m.link).not.toHaveBeenCalled();
});
it("leaves status untouched when the server rejects a hidden-source reset", async () => {
  const idea: Item = {
    ...item,
    craft: {
      kind: "idea",
      methodology: "",
      stage: "principle",
      version: 1,
      dormant: false,
      dormantReason: "",
      progress: 0,
      materials: [],
      quantMetrics: [],
      qualCriteria: [],
      discoveries: [],
      precipitations: [],
    },
  };
  m.get.mockResolvedValue({ craft: idea.craft });
  m.reset.mockRejectedValue({ status: 409 });
  m.triage.mockResolvedValue({
    summary: "Digest",
    suggestions: [{ ideaId: "i", action: "keep_todo", reason: "small" }],
  });
  show(<AiTriageDialog data={data} workspaceId="w" ideas={[idea]} />);
  fireEvent.click(screen.getByText("tasks:craft.triage"));
  await screen.findByText("Digest");
  fireEvent.click(screen.getByText("tasks:craft.confirm"));
  await waitFor(() => expect(m.error).toHaveBeenCalledOnce());
  expect(m.reset).toHaveBeenCalledWith("i");
  expect(m.status).not.toHaveBeenCalled();
  expect(m.sound).not.toHaveBeenCalled();
});
it("previews, regenerates with focus, and writes only checked plan sections", async () => {
  m.plan.mockResolvedValue({
    summary: "Insight",
    methodology: "Method",
    stage: "route",
    materials: ["book"],
    routeSteps: ["step"],
    quantMetrics: [],
    qualCriteria: [],
    relations: [{ targetTaskId: "j", relationType: "boosts", reason: "why" }],
  });
  m.get.mockResolvedValue({ craft: null });
  m.create.mockResolvedValue({ id: "child" });
  show(<AiPlanDialog enabled workspaceId="w" task={item} />);
  fireEvent.click(screen.getByText("tasks:craft.aiPlan"));
  await screen.findByText("Insight");
  expect(m.save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText("tasks:craft.focus"), {
    target: { value: "today" },
  });
  fireEvent.click(screen.getByText("tasks:craft.regenerate"));
  await screen.findByText("Insight");
  expect(m.plan).toHaveBeenLastCalledWith("i", "plan", "zh-CN", "today");
  fireEvent.click(screen.getByLabelText("book"));
  fireEvent.change(screen.getByLabelText("tasks:craft.method"), {
    target: { value: "edited" },
  });
  fireEvent.click(screen.getByText("tasks:craft.write"));
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.save).toHaveBeenCalledWith({
    taskId: "i",
    craft: expect.objectContaining({
      kind: "matter",
      methodology: "edited",
      materials: [],
    }),
  });
  expect(m.link).toHaveBeenCalledWith({
    sourceTaskId: "i",
    targetTaskId: "child",
    relationType: "subtask",
  });
  expect(m.link).toHaveBeenCalledTimes(2);
});
it("keeps deferrals unchecked and archives only the confirmed material source", async () => {
  m.triage.mockResolvedValue({
    summary: "Digest",
    suggestions: [
      {
        ideaId: "i",
        action: "attach_material",
        targetTaskId: "m",
        materialText: "shoes",
        reason: "why",
      },
      { ideaId: "j", action: "defer_or_drop", reason: "later" },
    ],
  });
  m.get.mockResolvedValueOnce({ craft: null }).mockResolvedValueOnce({
    craft: { kind: "matter", materials: [{ text: "old" }] },
  });
  show(<AiTriageDialog data={data} workspaceId="w" ideas={ideas} />);
  fireEvent.click(screen.getByText("tasks:craft.triage"));
  await screen.findByText("Digest");
  expect(m.status).not.toHaveBeenCalled();
  expect(screen.getAllByRole("checkbox")[1]).toHaveProperty("checked", false);
  fireEvent.click(screen.getByText("tasks:craft.confirm"));
  await waitFor(() => expect(m.status).toHaveBeenCalledOnce());
  expect(m.status).toHaveBeenCalledWith({
    id: "i",
    projectId: "p",
    status: "archived",
  });
  expect(m.save).toHaveBeenCalledWith({
    taskId: "m",
    craft: expect.objectContaining({
      materials: [
        { text: "old" },
        expect.objectContaining({ sourceTaskId: "i", text: "shoes" }),
      ],
    }),
  });
});

it("moves ideas, changes buckets and refines before applying a synthesis", async () => {
  const a = {
    id: "a",
    title: "Fitness",
    bucket: "focus",
    why: "routine",
    itemIds: ["i"],
    duplicateIds: [],
  };
  const b = {
    ...a,
    id: "b",
    title: "Books",
    itemIds: ["j"],
    prepItems: ["Library card"],
    approach: "Read daily",
    steps: ["Borrow"],
  };
  m.synth
    .mockResolvedValueOnce({
      summary: "First draft",
      clusters: [a, b],
      relations: [],
    })
    .mockResolvedValueOnce({
      summary: "Revised",
      clusters: [{ ...b, bucket: "later", itemIds: ["j", "i"] }],
      relations: [],
    });
  m.create.mockResolvedValue({ id: "step" });
  show(<AiSynthesizeDialog workspaceId="w" data={data} />);
  fireEvent.click(screen.getByText("tasks:craft.synthesize"));
  expect(screen.getByRole("progressbar")).toBeVisible();
  await screen.findByText("First draft");
  expect(document.querySelector("progress,details")).toBeNull();
  expect(screen.getByText("Library card")).toBeVisible();
  expect(screen.getByText("Borrow")).toBeVisible();
  fireEvent.click(screen.getAllByText("tasks:craft.pause")[1]);
  fireEvent.click(screen.getByLabelText("tasks:craft.move Walk"));
  fireEvent.click(screen.getByRole("button", { name: "Books" }));
  fireEvent.change(screen.getByPlaceholderText("tasks:craft.adjust"), {
    target: { value: "combine" },
  });
  fireEvent.click(screen.getByText("tasks:craft.refine"));
  await screen.findByText("Revised");
  expect(m.synth.mock.calls[1][1]).toMatchObject({
    instruction: "combine",
    currentClusters: [{ id: "b", bucket: "later", itemIds: ["j", "i"] }],
  });
  expect(m.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("tasks:craft.applyPlan"));
  await waitFor(() => expect(m.sound).toHaveBeenCalledOnce());
  expect(m.save.mock.calls[0][0]).toMatchObject({
    taskId: "j",
    craft: {
      dormant: true,
      kind: "matter",
      methodology: "Read daily",
      materials: [{ text: "Library card", done: false }],
    },
  });
  expect(m.link).toHaveBeenCalledWith({
    sourceTaskId: "j",
    targetTaskId: "i",
    relationType: "subtask",
  });
  expect(m.link).toHaveBeenCalledWith({
    sourceTaskId: "j",
    targetTaskId: "step",
    relationType: "subtask",
  });
});
it("rejects changed ideas before writing a synthesis", async () => {
  m.synth.mockResolvedValue({
    summary: "Draft",
    clusters: [
      {
        id: "a",
        title: "Read",
        bucket: "focus",
        why: "routine",
        itemIds: ["i"],
        duplicateIds: [],
      },
    ],
    relations: [],
  });
  show(
    <AiSynthesizeDialog
      workspaceId="w"
      data={{ ...data, items: [{ ...item, title: "Outdated" }] }}
    />,
  );
  fireEvent.click(screen.getByText("tasks:craft.synthesize"));
  await screen.findByText("Draft");
  fireEvent.click(screen.getByText("tasks:craft.applyPlan"));
  await waitFor(() => expect(m.error).toHaveBeenCalled());
  expect(m.save).not.toHaveBeenCalled();
  expect(m.status).not.toHaveBeenCalled();
});
