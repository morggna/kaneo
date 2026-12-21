import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { lockTaskUpdateAccess } from "./lock-task-update-access";
import { projectTable, taskTable } from "../../database/schema";

export type AuthorizedTaskScope = { projectId: string; workspaceId: string };

type TaskTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function withLockedTask<T>(
  {
    id,
    currentUserId,
    authorizedSource: { projectId, workspaceId },
    permission,
  }: {
    id: string;
    currentUserId: string;
    authorizedSource: AuthorizedTaskScope;
    permission: "update" | "assign";
  },
  mutate: (
    tx: TaskTransaction,
    before: typeof taskTable.$inferSelect,
  ) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    await lockTaskUpdateAccess(tx, workspaceId, currentUserId, permission);
    // Match the project-before-task lock order used by bulk edits.
    const [project] = await tx
      .select({ id: projectTable.id })
      .from(projectTable)
      .where(
        and(
          eq(projectTable.id, projectId),
          eq(projectTable.workspaceId, workspaceId),
        ),
      )
      .for("share");
    if (!project)
      throw new HTTPException(403, {
        message: "Project outside authorized workspace",
      });
    await assertProjectAccess(currentUserId, projectId, tx);
    const [before] = await tx
      .select()
      .from(taskTable)
      .where(eq(taskTable.id, id))
      .for("update");
    if (!before) throw new HTTPException(404, { message: "Task not found" });
    if (before.projectId !== projectId)
      throw new HTTPException(409, {
        message: "Task changed projects. Try again.",
      });
    return { before, after: await mutate(tx, before) };
  });
}
