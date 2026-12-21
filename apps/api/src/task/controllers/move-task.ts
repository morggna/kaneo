import { and, asc, eq, inArray, isNotNull, notInArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import createActivities from "../../activity/controllers/create-activities";
import db from "../../database";
import {
  assetTable,
  columnTable,
  externalLinkTable,
  integrationTable,
  projectTable,
  taskRelationTable,
  tangledTaskOwnershipTable,
  taskTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { prepareGithubMove } from "../../plugins/github/services/detached-issue";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { filterUsersWithProjectAccess } from "../../project-access/filter-users-with-project-access";
import { lockTaskUpdateAccess } from "./lock-task-update-access";
import claimTaskNumbers from "./claim-task-numbers";
import { nextTaskPosition } from "./next-task-position";

function isSameProjectMove(
  sourceProjectId: string,
  destinationProjectId: string,
) {
  return sourceProjectId === destinationProjectId;
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function resolveDestinationStatus(
  tx: Transaction,
  destinationProjectId: string,
  currentStatus: string,
  requestedStatus?: string,
) {
  const destinationColumns = await tx
    .select({
      id: columnTable.id,
      slug: columnTable.slug,
      position: columnTable.position,
    })
    .from(columnTable)
    .where(eq(columnTable.projectId, destinationProjectId))
    .orderBy(asc(columnTable.position));

  const [firstColumn] = destinationColumns;

  if (!firstColumn) {
    throw new HTTPException(400, {
      message: "Destination project does not have a workflow",
    });
  }

  const columnsBySlug = new Map<string, (typeof destinationColumns)[number]>();
  for (const column of destinationColumns) {
    if (!columnsBySlug.has(column.slug)) columnsBySlug.set(column.slug, column);
  }
  const requestedColumn = requestedStatus
    ? columnsBySlug.get(requestedStatus)
    : null;

  if (requestedStatus && !requestedColumn) {
    throw new HTTPException(400, {
      message: "Selected status is not valid for the destination project",
    });
  }

  return {
    resolvedColumn:
      requestedColumn ?? columnsBySlug.get(currentStatus) ?? firstColumn,
    columnsBySlug,
  };
}

async function getDescendants(
  tx: Transaction,
  taskId: string,
  sourceProjectId: string,
) {
  const visited = new Set([taskId]);
  const descendants: { id: string; status: string; statusRevision: number }[] =
    [];
  let parents = [taskId];
  while (parents.length) {
    const children = await tx
      .select({
        id: taskTable.id,
        status: taskTable.status,
        statusRevision: taskTable.statusRevision,
      })
      .from(taskRelationTable)
      .innerJoin(taskTable, eq(taskRelationTable.targetTaskId, taskTable.id))
      .where(
        and(
          inArray(taskRelationTable.sourceTaskId, parents),
          eq(taskRelationTable.relationType, "subtask"),
          eq(taskTable.projectId, sourceProjectId),
        ),
      )
      .orderBy(asc(taskTable.position), asc(taskTable.id));
    parents = [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      descendants.push(child);
      parents.push(child.id);
    }
  }
  return descendants;
}

async function moveTask({
  taskId,
  destinationProjectId,
  destinationStatus,
  includeSubtasks = false,
  authorizedSource,
  currentUserId,
}: {
  taskId: string;
  destinationProjectId: string;
  destinationStatus?: string;
  includeSubtasks?: boolean;
  authorizedSource?: { projectId: string; workspaceId: string };
  currentUserId: string;
}) {
  const existingTask = await db.query.taskTable.findFirst({
    where: eq(taskTable.id, taskId),
  });

  if (!existingTask) {
    throw new HTTPException(404, {
      message: "Task not found",
    });
  }

  if (
    authorizedSource &&
    authorizedSource.projectId !== existingTask.projectId
  ) {
    throw new HTTPException(409, {
      message: "Task changed projects, please try again",
    });
  }

  if (isSameProjectMove(existingTask.projectId, destinationProjectId)) {
    throw new HTTPException(400, {
      message: "Task is already in that project",
    });
  }

  const sourceProject = await db.query.projectTable.findFirst({
    where: eq(projectTable.id, existingTask.projectId),
  });
  if (
    !sourceProject ||
    (authorizedSource &&
      sourceProject.workspaceId !== authorizedSource.workspaceId)
  ) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  const destinationProject = await db.query.projectTable.findFirst({
    where: and(
      eq(projectTable.id, destinationProjectId),
      eq(projectTable.workspaceId, sourceProject.workspaceId),
    ),
  });
  if (!destinationProject) {
    throw new HTTPException(404, {
      message: "Project not found",
    });
  }

  const moves = await db.transaction(async (tx) => {
    await lockTaskUpdateAccess(tx, sourceProject.workspaceId, currentUserId);
    // GitHub issue creation holds the integration lock before updating the counter.
    // Keep these locks compatible with that update until prepareGithubMove runs.
    for (const projectId of [sourceProject.id, destinationProjectId].sort()) {
      const [project] = await tx
        .select({ id: projectTable.id })
        .from(projectTable)
        .where(
          and(
            eq(projectTable.id, projectId),
            eq(
              projectTable.workspaceId,
              authorizedSource?.workspaceId ?? sourceProject.workspaceId,
            ),
          ),
        )
        .for("key share");
      if (!project)
        throw new HTTPException(409, {
          message: "Project was moved to another workspace, please try again",
        });
    }
    await assertProjectAccess(
      currentUserId,
      [sourceProject.id, destinationProjectId],
      tx,
    );
    await prepareGithubMove(tx, taskId, sourceProject.id, destinationProjectId);
    const [lockedRoot] = await tx
      .select({ id: taskTable.id })
      .from(taskTable)
      .where(
        and(
          eq(taskTable.id, taskId),
          eq(
            taskTable.projectId,
            authorizedSource?.projectId ?? sourceProject.id,
          ),
          eq(taskTable.status, existingTask.status),
          eq(taskTable.statusRevision, existingTask.statusRevision),
        ),
      )
      .for("update");
    if (!lockedRoot)
      throw new HTTPException(409, {
        message: "Task was moved concurrently, please try again",
      });
    const { resolvedColumn, columnsBySlug } = await resolveDestinationStatus(
      tx,
      destinationProjectId,
      existingTask.status,
      destinationStatus,
    );
    const descendants = includeSubtasks
      ? await getDescendants(tx, taskId, sourceProject.id)
      : [];
    for (const child of descendants)
      await prepareGithubMove(
        tx,
        child.id,
        sourceProject.id,
        destinationProjectId,
      );
    let nextTaskNumber = await claimTaskNumbers(
      destinationProjectId,
      descendants.length + 1,
      tx,
    );
    const results = [];
    for (const current of [existingTask, ...descendants]) {
      let column: { slug: string; id: string | null } = resolvedColumn;
      if (current.id !== taskId) {
        column =
          current.status === "planned" || current.status === "archived"
            ? { slug: current.status, id: null }
            : (columnsBySlug.get(current.status) ?? resolvedColumn);
      }
      const nextPosition = await nextTaskPosition(
        tx,
        destinationProjectId,
        column.slug,
        column.id,
      );

      const [updatedTask] = await tx
        .update(taskTable)
        .set({
          projectId: destinationProjectId,
          status: column.slug,
          columnId: column.id,
          number: nextTaskNumber++,
          position: nextPosition,
        })
        .where(
          and(
            eq(taskTable.id, current.id),
            eq(taskTable.status, current.status),
            eq(taskTable.statusRevision, current.statusRevision),
            eq(taskTable.projectId, sourceProject.id),
          ),
        )
        .returning();

      if (!updatedTask) {
        throw new HTTPException(409, {
          message: "Task was moved concurrently, please try again",
        });
      }

      let movedTask = updatedTask;
      const assigneeId = updatedTask.userId;
      if (
        assigneeId &&
        !(
          await filterUsersWithProjectAccess(
            [assigneeId],
            destinationProjectId,
            tx,
          )
        ).has(assigneeId)
      ) {
        const [unassignedTask] = await tx
          .update(taskTable)
          .set({ userId: null })
          .where(eq(taskTable.id, current.id))
          .returning();
        movedTask = unassignedTask ?? { ...updatedTask, userId: null };
        await createActivities(
          [
            {
              taskId: current.id,
              type: "unassigned",
              userId: currentUserId,
              content: null,
              eventData: {},
            },
          ],
          tx,
        );
      }

      await tx
        .delete(externalLinkTable)
        .where(
          and(
            eq(externalLinkTable.taskId, current.id),
            isNotNull(externalLinkTable.integrationId),
            notInArray(
              externalLinkTable.integrationId,
              tx
                .select({ id: integrationTable.id })
                .from(integrationTable)
                .where(eq(integrationTable.projectId, destinationProjectId)),
            ),
          ),
        );

      await tx
        .delete(tangledTaskOwnershipTable)
        .where(eq(tangledTaskOwnershipTable.taskId, current.id));
      await tx
        .update(assetTable)
        .set({ projectId: destinationProjectId })
        .where(eq(assetTable.taskId, current.id));

      results.push({ task: movedTask, oldStatus: current.status });
    }
    return results;
  });

  for (const { task, oldStatus } of moves) {
    await publishEvent("task.moved", {
      taskId: task.id,
      type: "moved",
      userId: currentUserId,
      fromProjectId: sourceProject.id,
      fromProjectName: sourceProject.name,
      toProjectId: destinationProject.id,
      toProjectName: destinationProject.name,
      oldStatus,
      newStatus: task.status,
    });
  }
  for (const projectId of [sourceProject.id, destinationProjectId]) {
    await publishEvent("task-relation.refresh", {
      projectId,
      userId: currentUserId,
    });
  }

  return {
    task: moves[0]!.task,
    ...(includeSubtasks ? { movedSubtaskCount: moves.length - 1 } : {}),
    sourceProjectId: sourceProject.id,
    destinationProjectId: destinationProject.id,
  };
}

export default moveTask;
