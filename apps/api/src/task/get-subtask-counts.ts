import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  columnTable,
  projectTable,
  taskRelationTable,
  taskTable,
} from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";
import type { TaskReadDatabase } from "./bounded-read";
import { subtaskIsCompleted } from "./task-is-completed";

type Counts = {
  completed: number;
  total: number;
  nextStep?: {
    id: string;
    title: string;
    projectId: string;
    status: string;
    doneStatus: string | null;
  } | null;
};
/** Load direct-child progress for the entire page, independent of board filters. */
export async function getSubtaskCounts(
  db: TaskReadDatabase,
  taskIds: string[],
  workspaceId: string,
  publicOnly: boolean,
  userId?: string,
  includeNext = false,
) {
  if (taskIds.length === 0) {
    return new Map<string, Counts>();
  }

  const rows = await db
    .select({
      taskId: taskRelationTable.sourceTaskId,
      ...(includeNext
        ? {
            nextStep: sql<Counts["nextStep"]>`(jsonb_agg(jsonb_build_object(
      'id',${taskTable.id},'title',${taskTable.title},'projectId',${projectTable.id},'status',${taskTable.status},
      'doneStatus',(select ${columnTable.slug} from ${columnTable} where ${columnTable.projectId}=${projectTable.id} and ${columnTable.isFinal} order by ${columnTable.position},${columnTable.createdAt},${columnTable.id} limit 1))
      order by ${taskRelationTable.createdAt},${taskRelationTable.id}) filter(where ${taskTable.status}<>'archived' and not (${subtaskIsCompleted})))->0`,
          }
        : {}),
      total: sql<number>`count(distinct ${taskTable.id})`.mapWith(Number),
      completed:
        sql<number>`count(distinct ${taskTable.id}) filter (where ${subtaskIsCompleted})`.mapWith(
          Number,
        ),
    })
    .from(taskRelationTable)
    .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        inArray(taskRelationTable.sourceTaskId, taskIds),
        eq(taskRelationTable.relationType, "subtask"),
        eq(projectTable.workspaceId, workspaceId),
        isNull(projectTable.archivedAt),
        publicOnly ? eq(projectTable.isPublic, true) : undefined,
        userId ? projectAccessCondition(userId, projectTable.id) : undefined,
      ),
    )
    .groupBy(taskRelationTable.sourceTaskId);

  return new Map<string, Counts>(
    rows.map(({ taskId, ...counts }) => [taskId, counts]),
  );
}
