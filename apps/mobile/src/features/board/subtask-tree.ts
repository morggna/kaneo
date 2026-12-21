import type { BoardTask, TaskRelation } from "@/lib/api/types";
import { STATUS_ARCHIVED, STATUS_PLANNED } from "@/lib/style";
import type { Lane } from "./model";

type Link = Pick<
  TaskRelation,
  "sourceTaskId" | "targetTaskId" | "relationType"
>;

/** Only filtered workflow lanes participate. Never hide a task behind a missing parent. */
export function buildSubtaskTree(
  lanes: Lane[],
  relations: Link[],
  flat = false,
) {
  const tasksById = new Map<string, BoardTask>();
  const lanesByStatus = new Map(lanes.map((l) => [l.status, l]));
  const children = new Map<string, string[]>();
  const parents = new Map<string, string>();
  for (const lane of lanes) {
    if (lane.status === STATUS_PLANNED || lane.status === STATUS_ARCHIVED)
      continue;
    for (const task of lane.tasks) tasksById.set(task.id, task);
  }
  for (const {
    sourceTaskId: parent,
    targetTaskId: child,
    relationType,
  } of relations) {
    if (
      relationType !== "subtask" ||
      parent === child ||
      !tasksById.has(parent) ||
      !tasksById.has(child)
    )
      continue;
    const previous = parents.get(child);
    if (!previous || parent < previous) parents.set(child, parent);
  }
  // Walk parent chains iteratively. Cut only the smallest cycle member's incoming edge,
  // even when we first encountered the cycle through a descendant.
  const seen = new Set<string>();
  for (const start of parents.keys()) {
    if (seen.has(start)) continue;
    const path = new Set<string>();
    let id: string | undefined = start;
    while (id && !seen.has(id)) {
      path.add(id);
      seen.add(id);
      id = parents.get(id);
    }
    if (id && path.has(id)) {
      let root = id;
      for (
        let next = parents.get(id);
        next && next !== id;
        next = parents.get(next)
      )
        if (next < root) root = next;
      parents.delete(root);
    }
  }
  for (const id of tasksById.keys()) {
    const parent = parents.get(id);
    if (!parent) continue;
    const ids = children.get(parent) ?? [];
    ids.push(id);
    children.set(parent, ids);
  }
  const roots = flat
    ? lanes
    : lanes.map((l) => ({
        ...l,
        tasks: l.tasks.filter((t) => !parents.has(t.id)),
      }));
  return { lanes: roots, children, tasksById, lanesByStatus, flat };
}

export type SubtaskTree = ReturnType<typeof buildSubtaskTree>;
export function flattenSubtaskRows(
  roots: BoardTask[],
  tree: SubtaskTree,
  expanded: Record<string, boolean>,
) {
  const stack = roots.map((task) => ({ task, depth: 0 })).reverse();
  const rows = [];
  while (stack.length) {
    const row = stack.pop()!;
    const ids = tree.flat ? [] : (tree.children.get(row.task.id) ?? []);
    const completed = ids.filter(
      (id) => tree.lanesByStatus.get(tree.tasksById.get(id)!.status)?.isFinal,
    ).length;
    rows.push({ ...row, childCount: ids.length, completed });
    if (expanded[row.task.id])
      for (let i = ids.length - 1; i >= 0; i--)
        stack.push({
          task: tree.tasksById.get(ids[i]!)!,
          depth: row.depth + 1,
        });
  }
  return rows;
}
