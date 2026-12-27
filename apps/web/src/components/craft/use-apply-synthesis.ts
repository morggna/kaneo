import { useQueryClient } from "@tanstack/react-query";
import {
  getWorkspaceCraft,
  getTaskCraft,
  resetIdea,
  type Synthesis,
  type Overview,
  type Craft,
} from "@/fetchers/craft";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { useSaveCraft } from "@/hooks/use-craft";
import useCreateTask from "@/hooks/mutations/task/use-create-task";
import useCreateTaskRelation from "@/hooks/mutations/task-relation/use-create-task-relation";
import { useUpdateTaskStatus } from "@/hooks/mutations/task/use-update-task-status";
import { inboxOf, openIdeas } from "./model";
import { assertCurrent, mergeDraft, newSteps } from "./use-apply-proposal";

// The API rejects either endpoint order for the same relation type.
function relationKey(a: string, b: string, type: string) {
  return JSON.stringify([...[a, b].sort(), type]);
}
function empty(c: Craft) {
  return (
    c.kind === "idea" &&
    c.stage === "principle" &&
    c.version === 1 &&
    !c.progress &&
    !c.dormant &&
    !c.dormantReason &&
    !c.methodology &&
    !c.materials.length &&
    !c.quantMetrics.length &&
    !c.qualCriteria.length &&
    !c.precipitations.length &&
    !c.discoveries.length
  );
}
export function useApplySynthesis(workspaceId: string) {
  const { canCreateTasks, canUpdateTasks } = useWorkspacePermission();
  const cache = useQueryClient();
  const save = useSaveCraft(workspaceId),
    create = useCreateTask(),
    link = useCreateTaskRelation(),
    status = useUpdateTaskStatus();
  return async (plan: Synthesis, preview: Overview) => {
    const data = await getWorkspaceCraft(workspaceId);
    if (!canUpdateTasks()) throw new Error("No edit access");
    const ideas = openIdeas(data),
      inbox = inboxOf(data);
    const targets = new Map<string, string>();
    const used = new Set<string>();
    const clusters = plan.clusters.filter(
      (c) => c.bucket !== "drop" && (c.itemIds.length || c.existingMatterId),
    );
    const jobs = clusters.map((c) => {
      const members = c.itemIds.map((id) => {
        const item = ideas.find((i) => i.id === id);
        if (!item || used.has(id)) throw new Error("Idea changed");
        used.add(id);
        return item;
      });
      const keep = members.filter((m) => !c.duplicateIds.includes(m.id));
      const parent = c.existingMatterId
        ? data.items.find(
            (i) =>
              i.id === c.existingMatterId &&
              i.craft?.kind === "matter" &&
              !i.isCompleted &&
              i.status !== "archived",
          )
        : keep[0];
      if (c.existingMatterId && (!parent || used.has(c.existingMatterId)))
        throw new Error("Invalid merge target");
      if (parent) used.add(parent.id);
      const project = parent
        ? data.projects.find((p) => p.id === parent.projectId)
        : inbox;
      if (!project || ((!parent || c.steps?.length) && !canCreateTasks()))
        throw new Error("Project unavailable");
      for (const task of parent ? [parent, ...members] : members) {
        const before = preview.items.find((i) => i.id === task.id);
        if (
          !before ||
          before.status !== task.status ||
          before.title !== task.title ||
          before.projectId !== task.projectId ||
          before.craftUpdatedAt !== task.craftUpdatedAt
        )
          throw new Error("Preview expired");
      }
      const draft = mergeDraft(parent?.craft ?? null, {
        methodology: c.approach ?? "",
        materials: c.prepItems ?? [],
        qualCriteria: c.qualGoal ? [c.qualGoal] : [],
        quantMetrics: c.quantMetric
          ? [{ ...c.quantMetric, current: 0, step: 1 }]
          : [],
      });
      return { c, project, parent, keep, members, draft };
    });
    const existing = new Set(
      data.relations.map((e) =>
        relationKey(e.sourceTaskId, e.targetTaskId, e.relationType),
      ),
    );
    async function connect(
      sourceTaskId: string,
      targetTaskId: string,
      relationType: Synthesis["relations"][number]["relationType"] | "subtask",
    ) {
      const key = relationKey(sourceTaskId, targetTaskId, relationType);
      if (sourceTaskId === targetTaskId || existing.has(key)) return;
      await link.mutateAsync({ sourceTaskId, targetTaskId, relationType });
      existing.add(key);
    }
    try {
      for (const { c, project, parent, keep, members, draft } of jobs) {
        const add = (title: string) =>
          create.mutateAsync({
            title,
            description: "",
            projectId: project.id,
            status: project.firstOpenStatus ?? "planned",
            priority: "no-priority",
          });
        if (parent) {
          await assertCurrent(parent);
          const current = await getTaskCraft(parent.id);
          if (JSON.stringify(current.craft) !== JSON.stringify(parent.craft))
            throw new Error("Plan changed");
        }
        const id = parent?.id ?? (await add(c.title)).id;
        targets.set(c.id, id);
        await save.mutateAsync({
          taskId: id,
          craft: {
            ...draft,
            dormant: c.bucket === "later",
            dormantReason:
              parent?.craft?.dormantReason ||
              (c.bucket === "later" ? (c.triggerCondition ?? c.why) : ""),
          },
        });
        for (const child of keep) {
          if (child.id === id) continue;
          await assertCurrent(child);
          await connect(id, child.id, "subtask");
          if (child.craft && empty(child.craft)) {
            try {
              await resetIdea(child.id);
            } finally {
              await cache.invalidateQueries({
                queryKey: ["task-craft", child.id],
              });
            }
          }
        }
        for (const title of await newSteps(id, c.steps ?? [])) {
          if (parent) await assertCurrent(parent);
          const child = await add(title);
          await connect(id, child.id, "subtask");
        }
        for (const duplicate of members.filter((m) =>
          c.duplicateIds.includes(m.id),
        )) {
          await assertCurrent(duplicate);
          await status.mutateAsync({
            id: duplicate.id,
            projectId: duplicate.projectId,
            status: "archived",
          });
        }
      }
      for (const edge of plan.relations) {
        const from = targets.get(edge.fromClusterId),
          to = targets.get(edge.toClusterId);
        if (from && to) await connect(from, to, edge.relationType);
      }
    } finally {
      await cache.invalidateQueries({
        queryKey: ["workspace-craft", workspaceId],
      });
    }
  };
}
