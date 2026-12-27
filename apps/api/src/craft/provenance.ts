import { and, eq, inArray, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { taskTable, projectTable } from "../database/schema";
import type { TaskReadDatabase } from "../task/bounded-read";
import { projectAccessCondition } from "../project-access/project-access-condition";
import type { Craft } from "./schema";

// Resolve all references in one query, independently of the overview's page limit.
export async function visibleSources(
  tx: TaskReadDatabase,
  workspaceId: string,
  userId: string,
  documents: Craft[],
  mode: "read" | "write",
) {
  const ids = new Set<string>();
  for (const doc of documents)
    for (const material of doc.materials) {
      if (material.sourceTaskId != null) ids.add(material.sourceTaskId);
    }
  if (!ids.size) return ids;
  const query = tx
    .select({ id: taskTable.id })
    .from(taskTable)
    .innerJoin(projectTable, eq(taskTable.projectId, projectTable.id))
    .where(
      and(
        inArray(taskTable.id, [...ids]),
        eq(projectTable.workspaceId, workspaceId),
        isNull(projectTable.archivedAt),
        projectAccessCondition(userId, projectTable.id),
      ),
    );
  // The destination is already locked. Do not wait on a reciprocal reuse write.
  const rows =
    mode === "read"
      ? await query
      : await query.for("share", { noWait: true }).catch((error: unknown) => {
          const cause = error instanceof Error ? (error.cause ?? error) : error;
          if (
            cause &&
            typeof cause === "object" &&
            "code" in cause &&
            cause.code === "55P03"
          )
            throw new HTTPException(409, {
              message: "Material source changed. Please retry.",
            });
          throw error;
        });
  if (mode === "write" && rows.length !== ids.size)
    throw new HTTPException(403, { message: "Material source unavailable" });
  return new Set(rows.map((r) => r.id));
}
// Unchecked preparations retain the exact r8 shape, including provenance.
export function storedMaterial({
  done,
  ...material
}: Craft["materials"][number]) {
  return done ? { ...material, done: true } : material;
}
export function redactSources(
  craft: Craft,
  visible: ReadonlySet<string>,
): Craft {
  return {
    ...craft,
    materials: craft.materials
      .filter((m) => m.sourceTaskId == null || visible.has(m.sourceTaskId))
      .map(storedMaterial),
  };
}
