import { and, eq, inArray, isNull } from "drizzle-orm";
import db from "../../database";
import {
  taskTable as task,
  projectTable as project,
  taskRelationTable as edge,
} from "../../database/schema";
import { projectAccessCondition } from "../../project-access/project-access-condition";
import { edgeSchema } from "../response";
export function visibleTasks(
  workspaceId: string,
  userId: string,
  reader: Pick<typeof db, "select"> = db,
  activeOnly = false,
) {
  return reader
    .select({ id: task.id })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(
      and(
        eq(project.workspaceId, workspaceId),
        activeOnly ? isNull(project.archivedAt) : undefined,
        projectAccessCondition(userId, project.id),
      ),
    );
}
export async function getWorkspaceTaskRelations(
  workspaceId: string,
  userId: string,
  reader: Pick<typeof db, "select"> = db,
  activeOnly = false,
) {
  const visible = visibleTasks(workspaceId, userId, reader, activeOnly);
  const rows = await reader
    .select({
      id: edge.id,
      sourceTaskId: edge.sourceTaskId,
      targetTaskId: edge.targetTaskId,
      relationType: edge.relationType,
    })
    .from(edge)
    .where(
      and(
        inArray(edge.sourceTaskId, visible),
        inArray(edge.targetTaskId, visible),
        inArray(edge.relationType, edgeSchema.shape.relationType.options),
      ),
    )
    .orderBy(edge.createdAt, edge.id)
    .limit(1000);
  return rows.map((row) => edgeSchema.parse(row));
}
