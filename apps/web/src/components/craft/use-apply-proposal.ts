import { useQueryClient } from "@tanstack/react-query";
import getTask from "@/fetchers/task/get-task";
import getTaskRelations from "@/fetchers/task-relation/get-task-relations";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { useSaveCraft } from "@/hooks/use-craft";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import {
  getTaskCraft,
  getWorkspaceCraft,
  resetIdea,
  type Item,
  type Plan,
  type Promotion,
  type Triage,
  type Craft,
} from "@/fetchers/craft";

export type Subject = Pick<Item, "id" | "projectId" | "craft" | "status">;
export async function assertCurrent(task: Subject) {
  const latest = await getTask(task.id, "board");
  if (
    latest.projectId !== task.projectId ||
    latest.status !== task.status ||
    latest.status === "archived"
  )
    throw new Error("Task changed");
}
export async function newSteps(id: string, titles: string[]) {
  if (!titles.length) return [];
  const normalize = (title: string) => title.trim().toLowerCase();
  const seen = new Set(
    (await getTaskRelations(id))
      .filter(
        (r) =>
          r.relationType === "subtask" && r.sourceTaskId === id && r.targetTask,
      )
      .map((r) => normalize(r.targetTask?.title ?? "")),
  );
  return titles
    .map((title) => title.trim())
    .filter((title) => {
      const key = normalize(title);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
const row = (text: string) => ({ id: crypto.randomUUID(), text });
const unchecked = (text: string) => ({ ...row(text), done: false });
function append<T>(
  existing: T[],
  incoming: T[],
  key: (value: T) => string,
  limit: number,
) {
  const seen = new Set(existing.map(key));
  const result = [...existing];
  for (const item of incoming) {
    const name = key(item);
    if (!seen.has(name)) {
      seen.add(name);
      result.push(item);
    }
  }
  if (result.length > limit) throw new Error("Craft capacity exceeded");
  return result;
}
export function mergeDraft(
  c: Craft | null,
  d:
    | Plan
    | Promotion
    | Pick<Plan, "methodology" | "materials" | "quantMetrics" | "qualCriteria">,
  includeStage = true,
): Partial<Craft> {
  const note = "discoveryNote" in d && d.discoveryNote;
  const methodology =
    c?.methodology.trim() === d.methodology.trim()
      ? c.methodology
      : [c?.methodology, d.methodology].filter(Boolean).join("\n\n");
  if (methodology.length > 4000) throw new Error("Method too long");
  return {
    ...c,
    kind: "matter",
    methodology,
    ...("stage" in d && includeStage ? { stage: d.stage } : {}),
    materials: append(
      c?.materials ?? [],
      d.materials.map(unchecked),
      (m) => m.text,
      100,
    ),
    quantMetrics: append(
      c?.quantMetrics ?? [],
      d.quantMetrics.map((m) => ({ ...m, id: crypto.randomUUID() })),
      (m) => m.label,
      30,
    ),
    qualCriteria: append(
      c?.qualCriteria ?? [],
      d.qualCriteria.map(unchecked),
      (m) => m.text,
      30,
    ),
    discoveries: append(
      c?.discoveries ?? [],
      note
        ? [
            {
              ...row(note),
              version: c?.version ?? 1,
              date: new Date().toISOString().slice(0, 10),
            },
          ]
        : [],
      (m) => m.text,
      200,
    ),
  };
}
export function useApplyProposal(workspaceId: string) {
  const { canCreateTasks } = useWorkspacePermission();
  const save = useSaveCraft(workspaceId),
    create = useCreateTask(),
    link = useCreateTaskRelation(),
    status = useUpdateTaskStatus(),
    cache = useQueryClient();
  async function apply(
    task: Subject,
    d: Plan | Promotion,
    includeStage = true,
  ) {
    const data = await getWorkspaceCraft(workspaceId);
    const { craft } = await getTaskCraft(task.id);
    if (craft?.kind !== task.craft?.kind) throw new Error("Task changed");
    const project = data.projects.find((p) => p.id === task.projectId);
    if (!project) throw new Error("Project unavailable");
    const steps = canCreateTasks() ? await newSteps(task.id, d.routeSteps) : [];
    await assertCurrent(task);
    await save.mutateAsync({
      taskId: task.id,
      craft: mergeDraft(craft, d, includeStage),
    });
    for (const title of steps) {
      await assertCurrent(task);
      const child = await create.mutateAsync({
        title,
        projectId: project.id,
        status: project.firstOpenStatus ?? "planned",
        priority: "no-priority",
        description: "",
      });
      await assertCurrent(task);
      await link.mutateAsync({
        sourceTaskId: task.id,
        targetTaskId: child.id,
        relationType: "subtask",
      });
    }
    for (const r of d.relations) {
      if (
        !data.items.some((i) => i.id === r.targetTaskId) ||
        data.relations.some(
          (e) =>
            e.sourceTaskId === task.id &&
            e.targetTaskId === r.targetTaskId &&
            e.relationType === r.relationType,
        )
      )
        continue;
      await link.mutateAsync({
        sourceTaskId: task.id,
        targetTaskId: r.targetTaskId,
        relationType: r.relationType,
      });
    }
  }
  async function digest(ideas: Item[], selected: Triage["suggestions"]) {
    for (const s of selected) {
      const task = ideas.find((i) => i.id === s.ideaId);
      if (!task) throw new Error("Idea unavailable");
      if (s.action === "promote_matter") {
        await apply(task, s);
        continue;
      }
      const { id, projectId } = task;
      const { craft: current } = await getTaskCraft(id);
      if (current?.kind !== task.craft?.kind || current?.kind === "matter")
        throw new Error("Idea changed");
      await assertCurrent(task);
      if (s.action === "attach_material") {
        const { craft } = await getTaskCraft(s.targetTaskId);
        if (craft?.kind !== "matter") throw new Error("Matter unavailable");
        if (
          !craft.materials.some(
            (m) => m.sourceTaskId === id && m.text === s.materialText,
          )
        )
          await save.mutateAsync({
            taskId: s.targetTaskId,
            craft: {
              ...craft,
              materials: [
                ...craft.materials,
                { ...unchecked(s.materialText), sourceTaskId: id },
              ],
            },
          });
      }
      if (s.action === "keep_todo") {
        // Reset only the empty idea marker. Never discard user-authored Craft fields.
        if (
          !task.firstOpenStatus ||
          task.firstOpenStatus === "planned" ||
          (current &&
            (current.methodology ||
              current.materials.length ||
              current.discoveries.length ||
              current.quantMetrics.length ||
              current.qualCriteria.length ||
              current.precipitations.length ||
              current.progress ||
              current.dormant ||
              current.dormantReason ||
              current.version !== 1 ||
              current.stage !== "principle"))
        )
          throw new Error("Cannot safely reset idea");
        if (task.craft && current) {
          // A 409 must stop the conversion before the status is changed.
          try {
            await resetIdea(id);
          } finally {
            await cache.invalidateQueries({ queryKey: ["task-craft", id] });
            await cache.invalidateQueries({
              queryKey: ["workspace-craft", workspaceId],
            });
          }
        }
        await assertCurrent(task);
        await status.mutateAsync({
          id,
          projectId,
          status: task.firstOpenStatus,
        });
      } else {
        await assertCurrent(task);
        await status.mutateAsync({ id, projectId, status: "archived" });
      }
    }
  }
  return { apply, digest };
}
