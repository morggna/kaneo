import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { type AuthorizedTaskScope, withLockedTask } from "./with-locked-task";
import { taskTable } from "../../database/schema";
import {
  publishTaskMutation,
  recordTaskMutation,
} from "./task-mutation-effects";

async function updateTaskDescription({
  id,
  description,
  currentUserId,
  authorizedSource,
}: {
  id: string;
  description: string;
  currentUserId: string;
  authorizedSource: AuthorizedTaskScope;
}) {
  const { before: existingTask, after: updatedTask } = await withLockedTask(
    { id, currentUserId, authorizedSource, permission: "update" },
    async (tx, before) => {
      const [updatedTask] = await tx
        .update(taskTable)
        .set({ description })
        .where(eq(taskTable.id, id))
        .returning();

      if (!updatedTask) {
        throw new HTTPException(500, {
          message: "Failed to update task description",
        });
      }

      await recordTaskMutation(tx, before, { description }, currentUserId);
      return updatedTask;
    },
  );

  await publishTaskMutation(existingTask, updatedTask, currentUserId, {
    fields: ["description"],
  });

  return updatedTask;
}

export default updateTaskDescription;
