import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AiPlanDialog } from "./ai-plan-dialog";
import { AiTriageDialog } from "./ai-triage-dialog";
import type { Item, Overview } from "@/fetchers/craft";
const m = vi.hoisted(() => ({
  plan: vi.fn(),
  triage: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  link: vi.fn(),
  status: vi.fn(),
  sound: vi.fn(),
  get: vi.fn(),
}));
vi.mock("@/lib/i18n", () => ({ i18n: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ i18n: { language: "zh-CN" }, t: (s: string) => s }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/completion-sound", () => ({ playCompleteSound: m.sound }));
vi.mock("@/hooks/use-craft", () => ({
  useGetWorkspaceCraft: () => ({ data }),
  useSaveCraft: () => ({ mutateAsync: m.save }),
}));
vi.mock("@/fetchers/craft", () => ({
  planTask: m.plan,
  triageIdeas: m.triage,
  getTaskCraft: m.get,
  getWorkspaceCraft: async () => data,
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
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function show(dialog: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      {dialog}
    </QueryClientProvider>,
  );
}
it("disables unconfigured AI", () => {
  show(<AiPlanDialog enabled={false} workspaceId="w" task={item} />);
  fireEvent.click(screen.getByRole("button"));
  expect(m.plan).not.toHaveBeenCalled();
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
