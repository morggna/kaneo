import { isDeepStrictEqual } from "node:util";
import { boundedTaskRead, type TaskReadDatabase } from "../task/bounded-read";
import { visibleSources, redactSources, storedMaterial } from "./provenance";
import { and, eq, sql } from "drizzle-orm";
import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { HTTPException } from "hono/http-exception";
import db from "../database";
import { taskTable, projectTable } from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";
import { withLockedTask } from "../task/controllers/with-locked-task";
import { type Craft, craftPayloadSchema } from "./schema";
// Kept outside the migration schema: this extension owns its own lifecycle.
export const table = pgTable("task_craft", {
  taskId: text("task_id").primaryKey(),
  kind: text("kind").notNull(),
  data: jsonb("data").$type<Craft>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
let ready: Promise<void> | undefined;
export function ensureTaskCraftTable() {
  ready ??= Promise.resolve()
    .then(() =>
      db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext('kaneo_task_craft_ddl'))`,
        );
        await tx.execute(sql`CREATE TABLE IF NOT EXISTS task_craft (
 task_id TEXT PRIMARY KEY REFERENCES task(id) ON DELETE CASCADE,
 kind TEXT NOT NULL DEFAULT 'idea' CHECK (kind IN ('idea','matter')),
 data JSONB NOT NULL DEFAULT '{}'::jsonb,
 updated_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'))`);
      }),
    )
    .catch((error: unknown) => {
      ready = undefined;
      throw error;
    });
  return ready;
}
// AI callers supply an already authorized snapshot. Never run DDL or nest a
// transaction in that path.
export async function craftRead<T>(
  reader: TaskReadDatabase | undefined,
  read: (tx: TaskReadDatabase) => Promise<T>,
  message: string,
) {
  if (reader) return read(reader);
  await ensureTaskCraftTable();
  return boundedTaskRead(read, message);
}
export async function readTask(
  taskId: string,
  workspaceId: string,
  userId: string,
  reader?: TaskReadDatabase,
) {
  const read = async (tx: TaskReadDatabase) => {
    const [row] = await tx
      .select({ data: table.data, updatedAt: table.updatedAt })
      .from(taskTable)
      .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
      .leftJoin(table, eq(table.taskId, taskTable.id))
      .where(
        and(
          eq(taskTable.id, taskId),
          eq(projectTable.workspaceId, workspaceId),
          projectAccessCondition(userId, projectTable.id),
        ),
      );
    if (!row) throw new HTTPException(404, { message: "Task not found" });
    const craft = row.data ? craftPayloadSchema.parse(row.data) : null;
    return {
      taskId,
      exists: !!row.data,
      craft: craft
        ? redactSources(
            craft,
            await visibleSources(tx, workspaceId, userId, [craft], "read"),
          )
        : null,
      updatedAt: row.updatedAt?.toISOString() ?? null,
    };
  };
  return craftRead(reader, read, "Craft query timed out");
}
export async function writeTask(
  taskId: string,
  scope: { authorizedProjectId?: string; workspaceId: string; userId: string },
  craft: Craft | null,
  onlyEmptyIdea = false,
) {
  const { authorizedProjectId: projectId, workspaceId, userId } = scope;
  if (!projectId)
    throw new HTTPException(403, { message: "Missing project scope" });
  await ensureTaskCraftTable();
  const { after } = await withLockedTask(
    {
      id: taskId,
      currentUserId: userId,
      authorizedSource: { projectId, workspaceId },
      permission: "update",
    },
    async (tx) => {
      const [rowBefore] = await tx
        .select({ data: table.data })
        .from(table)
        .where(eq(table.taskId, taskId))
        .for("update");
      const existing = rowBefore
        ? craftPayloadSchema.parse(rowBefore.data)
        : null;
      const visible = existing
        ? await visibleSources(tx, workspaceId, userId, [existing], "read")
        : new Set<string>();
      const hidden =
        existing?.materials.filter(
          (m) => m.sourceTaskId != null && !visible.has(m.sourceTaskId),
        ) ?? [];
      const conflict = () =>
        new HTTPException(409, {
          message: "Craft changed or cannot be replaced safely",
        });
      if (!craft) {
        if (
          hidden.length ||
          (onlyEmptyIdea &&
            !isDeepStrictEqual(
              existing,
              craftPayloadSchema.parse({ kind: "idea" }),
            ))
        )
          throw conflict();
        await tx.delete(table).where(eq(table.taskId, taskId));
        return null;
      }
      await visibleSources(tx, workspaceId, userId, [craft], "write");
      // Never expose preserved material through PUT, including its ID. Reject
      // collisions or overflow atomically instead of dropping either side.
      const submitted = new Map(craft.materials.map((m) => [m.id, m]));
      if (
        hidden.some((m) => submitted.has(m.id)) ||
        submitted.size + hidden.length > 100
      )
        throw conflict();
      const materials = [...submitted.values()].map(storedMaterial);
      const result = { ...craft, materials };
      const values = {
        kind: craft.kind,
        data: {
          ...result,
          materials: [...materials, ...hidden.map(storedMaterial)],
        },
        updatedAt: sql`now() AT TIME ZONE 'utc'`,
      };
      const [row] = await tx
        .insert(table)
        .values({ taskId, ...values })
        .onConflictDoUpdate({ target: table.taskId, set: values })
        .returning({ updatedAt: table.updatedAt });
      if (!row) throw new HTTPException(500, { message: "Craft write failed" });
      return { taskId, craft: result, updatedAt: row.updatedAt.toISOString() };
    },
  );
  return after;
}
