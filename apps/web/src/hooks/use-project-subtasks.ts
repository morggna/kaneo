import { useCallback, useEffect, useMemo, useState } from "react";
import useGetProjectTaskRelations from "@/hooks/queries/task-relation/use-get-project-task-relations";
import {
  readExpandedRows,
  writeExpandedRows,
} from "@/lib/expanded-rows-storage";
import {
  buildSubtaskChildren,
  getSubtaskRoots,
  reachableTasks,
} from "@/lib/subtask-tree";
import type Task from "@/types/task";
import type { ProjectWithTasks } from "@/types/project";

export function useProjectSubtasks(
  project: ProjectWithTasks,
  fullProject: ProjectWithTasks,
  subtaskLookupTasks: readonly Task[] | undefined,
  view: "list" | "board",
) {
  // isLoading rather than isPending: a disabled query is also pending, and an
  // empty project should not look like it is still fetching.
  const {
    data: relations,
    isLoading: relationsLoading,
    isError: relationsFailed,
    refetch: refetchRelations,
  } = useGetProjectTaskRelations(project?.id ?? "");

  const subtaskChildren = useMemo(() => {
    const children = buildSubtaskChildren(relations ?? []);
    if (subtaskLookupTasks) {
      const rank = new Map(
        subtaskLookupTasks.map((task, index) => [task.id, index]),
      );
      for (const ids of children.values()) {
        ids.sort(
          (a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity),
        );
      }
    }
    return children;
  }, [relations, subtaskLookupTasks]);

  const { tasksById, visibleIds } = useMemo(() => {
    const index = new Map(subtaskLookupTasks?.map((task) => [task.id, task]));
    const visibleIds = new Set<string>();
    for (const column of project?.columns ?? []) {
      for (const task of column.tasks) {
        index.set(task.id, task);
        visibleIds.add(task.id);
      }
    }
    return { tasksById: index, visibleIds };
  }, [project?.columns, subtaskLookupTasks]);

  const roots = useMemo(
    () => getSubtaskRoots(visibleIds, subtaskChildren),
    [visibleIds, subtaskChildren],
  );
  const archiveFor = useCallback(
    (columnId: string) => {
      if (relationsLoading || relationsFailed || !relations)
        return new Set<string>();
      // Search can promote a matching child to a display root. Only real roots
      // can start an archive, and an open parent protects even a shared child.
      const allIds = new Set(
        fullProject.columns.flatMap((column) =>
          column.tasks.map((task) => task.id),
        ),
      );
      const fullRoots = getSubtaskRoots(allIds, subtaskChildren);
      const protectedIds = reachableTasks(
        fullProject.columns
          .filter((column) => !column.isFinal)
          .flatMap((column) => column.tasks.map((task) => task.id)),
        allIds,
        subtaskChildren,
      );
      const columnIds =
        fullProject.columns
          .find((column) => (column.columnId ?? column.id) === columnId)
          ?.tasks.map((task) => task.id) ?? [];
      const reachable = reachableTasks(
        columnIds.filter((id) => roots.has(id) && fullRoots.has(id)),
        allIds,
        subtaskChildren,
      );
      return new Set(
        columnIds.filter(
          (id) =>
            reachable.has(id) && tasksById.has(id) && !protectedIds.has(id),
        ),
      );
    },
    [
      relations,
      fullProject.columns,
      roots,
      tasksById,
      subtaskChildren,
      relationsLoading,
      relationsFailed,
    ],
  );

  // Per browser and per project, and only a convenience: a row that cannot be
  // restored simply starts collapsed.
  const projectId = project?.id ?? "";
  const [expanded, setExpanded] = useState(() => ({
    projectId,
    rows: readExpandedRows(projectId, view),
  }));

  // The board route swaps this component's project rather than remounting it,
  // so a lazy initializer would keep the previous project's map and then save
  // it under the new project's key.
  if (expanded.projectId !== projectId) {
    setExpanded({ projectId, rows: readExpandedRows(projectId, view) });
  }

  const expandedTasks = expanded.rows;

  useEffect(() => {
    writeExpandedRows(projectId, expandedTasks, view);
  }, [projectId, expandedTasks, view]);

  // Collapsing removes the row rather than recording false, so the stored map
  // holds only expanded rows and does not grow with every row ever touched.
  const toggleTaskExpanded = useCallback((rowId: string) => {
    setExpanded((previous) => {
      const rows = { ...previous.rows };
      if (rows[rowId]) delete rows[rowId];
      else rows[rowId] = true;
      return { ...previous, rows };
    });
  }, []);

  return {
    roots,
    subtaskChildren,
    tasksById,
    archiveFor,
    expandedTasks,
    toggleTaskExpanded,
    relationsLoading,
    relationsFailed,
    refetchRelations,
  };
}
