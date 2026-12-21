import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { type AuthorizedTaskScope, withLockedTask } from "./with-locked-task";
import { taskTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { publishTaskMutation } from "./task-mutation-effects";
import { resolveTaskEditColumn } from "./resolve-task-edit-column";

async function updateTaskStatus({
  id,
  status,
  currentUserId,
  authorizedSource,
}: {
  id: string;
  status: string;
  currentUserId: string;
  authorizedSource: AuthorizedTaskScope;
}) {
  const { before: existingTask, after: updatedTask } = await withLockedTask(
    { id, currentUserId, authorizedSource, permission: "update" },
    async (tx, existingTask) => {
      const columnId = await resolveTaskEditColumn(tx, existingTask, status);

      const [updatedTask] = await tx
        .update(taskTable)
        .set({ status, columnId })
        .where(eq(taskTable.id, id))
        .returning();

      if (!updatedTask) {
        throw new HTTPException(500, {
          message: "Failed to update task status",
        });
      }

      return updatedTask;
    },
  );

  await publishTaskMutation(existingTask, updatedTask, currentUserId, {
    fields: ["status"],
  });

  if (
    existingTask.status === updatedTask.status &&
    existingTask.columnId !== updatedTask.columnId
  )
    await publishEvent("task.updated", {
      taskId: updatedTask.id,
      projectId: updatedTask.projectId,
      userId: currentUserId,
    });

  return updatedTask;
}

export default updateTaskStatus;
