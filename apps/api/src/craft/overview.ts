import { visibleSources, redactSources } from "./provenance";
import {
  and,
  eq,
  isNull,
  isNotNull,
  ne,
  or,
  desc,
  sql,
  notExists,
  inArray,
} from "drizzle-orm";
import type { TaskReadDatabase } from "../task/bounded-read";
import {
  projectTable as p,
  taskTable as t,
  columnTable as col,
  taskRelationTable as edge,
} from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";
import { getSubtaskCounts } from "../task/get-subtask-counts";
import { subtaskIsCompleted } from "../task/task-is-completed";
import {
  getWorkspaceTaskRelations,
  visibleTasks,
} from "../task-relation/controllers/workspace";
import { table, craftRead } from "./store";
import { craftPayloadSchema } from "./schema";
function status(final: boolean) {
  return sql<
    string | null
  >`(select ${col.slug} from ${col} where ${col.projectId}=${p.id} and ${col.isFinal}=${final} order by ${col.position},${col.createdAt},${col.id} limit 1)`;
}
import { isCraftAiEnabled } from "./ai-config";
export async function overview(
  workspaceId: string,
  userId: string,
  reader?: TaskReadDatabase,
) {
  const read = async (db: TaskReadDatabase) => {
    const accessible = and(
      eq(p.workspaceId, workspaceId),
      isNull(p.archivedAt),
      projectAccessCondition(userId, p.id),
    );
    const statuses = {
      doneStatus: status(true),
      firstOpenStatus: status(false),
    };
    const root = notExists(
      db
        .select({ id: edge.id })
        .from(edge)
        .where(
          and(
            eq(edge.targetTaskId, t.id),
            eq(edge.relationType, "subtask"),
            inArray(
              edge.sourceTaskId,
              visibleTasks(workspaceId, userId, db, true),
            ),
          ),
        ),
    );
    const projects = await db
      .select({
        id: p.id,
        name: p.name,
        slug: p.slug,
        icon: p.icon,
        ...statuses,
      })
      .from(p)
      .where(accessible)
      .orderBy(p.name);
    const relations = await getWorkspaceTaskRelations(
      workspaceId,
      userId,
      db,
      true,
    );
    const rows = await db
      .select({
        id: t.id,
        isRoot: root,
        title: t.title,
        projectId: p.id,
        projectName: p.name,
        projectSlug: p.slug,
        status: t.status,
        isCompleted: subtaskIsCompleted,
        number: t.number,
        dueDate: t.dueDate,
        craft: table.data,
        craftUpdatedAt: table.updatedAt,
        ...statuses,
      })
      .from(t)
      .innerJoin(p, eq(t.projectId, p.id))
      .leftJoin(table, eq(table.taskId, t.id))
      .where(
        and(
          accessible,
          or(isNotNull(table.taskId), and(ne(t.status, "archived"), root)),
        ),
      )
      .orderBy(
        desc(isNotNull(table.taskId)),
        desc(table.updatedAt),
        desc(t.updatedAt),
        t.id,
      )
      .limit(300);
    const documents = rows.map((r) =>
      r.craft ? craftPayloadSchema.parse(r.craft) : null,
    );
    const visible = await visibleSources(
      db,
      workspaceId,
      userId,
      documents.filter((c) => c !== null),
      "read",
    );
    const counts = await getSubtaskCounts(
      db,
      rows.map((r) => r.id),
      workspaceId,
      false,
      userId,
      true,
    );
    return {
      aiEnabled: isCraftAiEnabled(),
      projects,
      relations,
      items: rows.map(({ isRoot, ...r }, i) => ({
        ...r,
        craft: documents[i] ? redactSources(documents[i], visible) : null,
        dueDate: r.dueDate?.toISOString() ?? null,
        craftUpdatedAt: r.craftUpdatedAt?.toISOString() ?? null,
        nextStep:
          documents[i]?.kind === "matter" && isRoot
            ? (counts.get(r.id)?.nextStep ?? null)
            : null,
        subtaskCounts: {
          completed: counts.get(r.id)?.completed ?? 0,
          total: counts.get(r.id)?.total ?? 0,
        },
      })),
    };
  };
  return craftRead(reader, read, "Studio query timed out");
}
