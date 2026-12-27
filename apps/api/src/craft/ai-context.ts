import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import {
  taskTable as t,
  activityTable as a,
  taskRelationTable as edge,
  workspaceUserTable as member,
  workspaceTable as workspace,
} from "../database/schema";
import { boundedTaskRead, type TaskReadDatabase } from "../task/bounded-read";
import { visibleTasks } from "../task-relation/controllers/workspace";
import { readTask } from "./store";
import { overview } from "./overview";
import { roleHasWorkspacePermission } from "../utils/require-workspace-permission";

export const aiPermissions = { project: ["read"], task: ["read", "update"] };
// The first query establishes the read-only repeatable-read snapshot. An
// instance administrator also needs membership for external AI disclosure.
async function authorize(
  tx: TaskReadDatabase,
  workspaceId: string,
  userId: string,
) {
  const [membership] = await tx
    .select({ role: member.role, archivedAt: workspace.archivedAt })
    .from(member)
    .innerJoin(workspace, eq(workspace.id, member.workspaceId))
    .where(and(eq(member.workspaceId, workspaceId), eq(member.userId, userId)))
    .limit(1);
  if (
    !membership ||
    membership.archivedAt ||
    !(await roleHasWorkspacePermission(
      workspaceId,
      membership.role,
      aiPermissions,
      tx,
    ))
  )
    throw new HTTPException(403, {
      message: "Insufficient workspace permissions",
    });
}
export function triageContext(workspaceId: string, userId: string) {
  return boundedTaskRead(async (tx) => {
    await authorize(tx, workspaceId, userId);
    return overview(workspaceId, userId, tx);
  }, "AI context timed out");
}

export async function planContext(
  taskId: string,
  workspaceId: string,
  userId: string,
) {
  return boundedTaskRead(async (db) => {
    await authorize(db, workspaceId, userId);
    const visible = visibleTasks(workspaceId, userId, db);
    const [task] = await db
      .select({
        title: t.title,
        description: sql<string>`left(${t.description},2000)`,
      })
      .from(t)
      .where(and(eq(t.id, taskId), inArray(t.id, visible)));
    if (!task) throw new HTTPException(404, { message: "Task not found" });
    const { craft } = await readTask(taskId, workspaceId, userId, db);
    const children = await db
      .select({ title: t.title, status: t.status })
      .from(edge)
      .innerJoin(t, eq(t.id, edge.targetTaskId))
      .where(
        and(
          eq(edge.sourceTaskId, taskId),
          eq(edge.relationType, "subtask"),
          inArray(edge.sourceTaskId, visible),
          inArray(t.id, visible),
        ),
      )
      .orderBy(desc(t.updatedAt))
      .limit(20);
    const comments = await db
      .select({ text: sql<string>`left(${a.content},500)` })
      .from(a)
      .where(
        and(
          eq(a.taskId, taskId),
          inArray(a.taskId, visible),
          eq(a.type, "comment"),
        ),
      )
      .orderBy(desc(a.createdAt))
      .limit(10);
    return {
      studio: await overview(workspaceId, userId, db),
      task: {
        taskId,
        title: task.title.slice(0, 255),
        description: task.description,
        children: children.map((c) => ({
          title: c.title.slice(0, 255),
          status: c.status.slice(0, 64),
        })),
        comments,
        craft: craft && {
          ...craft,
          materials: craft.materials.slice(-10),
          discoveries: craft.discoveries.slice(-5),
          precipitations: craft.precipitations.slice(-2),
          quantMetrics: craft.quantMetrics.slice(0, 10),
          qualCriteria: craft.qualCriteria.slice(0, 10),
        },
      },
    };
  }, "AI context timed out");
}
