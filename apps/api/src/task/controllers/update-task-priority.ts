import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { type AuthorizedTaskScope, withLockedTask } from "./with-locked-task";
import { taskTable } from "../../database/schema";
import { publishTaskMutation } from "./task-mutation-effects";

async function updateTaskPriority({
  id,
  priority,
  currentUserId,
  authorizedSource,
}: {
  id: string;
  priority: string;
  currentUserId: string;
  authorizedSource: AuthorizedTaskScope;
}) {
  const { before: existingTask, after: updatedTask } = await withLockedTask(
    { id, currentUserId, authorizedSource, permission: "update" },
    async (tx) => {
      const [updatedTask] = await tx
        .update(taskTable)
        .set({ priority })
        .where(eq(taskTable.id, id))
        .returning();

      if (!updatedTask) {
        throw new HTTPException(500, {
          message: "Failed to update task priority",
        });
      }

      return updatedTask;
    },
  );

  await publishTaskMutation(existingTask, updatedTask, currentUserId, {
    fields: ["priority"],
  });

  return updatedTask;
}

export default updateTaskPriority;
