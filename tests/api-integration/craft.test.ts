import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { table } from "../../apps/api/src/craft/store";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";
beforeEach(resetTestDatabase);
async function fixture() {
  const { workspace, user } = await createWorkspaceMember();
  const { project } = await createProjectFixture({ workspaceId: workspace.id });
  const [a, b] = await db
    .insert(schema.taskTable)
    .values([
      { projectId: project.id, title: "A", number: 1 },
      { projectId: project.id, title: "B", number: 2 },
    ])
    .returning();
  mockAuthenticatedSession(user);
  const { app } = createApp();
  const request = (path: string, method = "GET", body?: unknown) =>
    app.request(`/api/${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    workspace,
    user,
    project,
    a,
    b,
    request,
    path: `craft/task/${a.id}`,
  };
}
it("round trips, resets and cascades", async () => {
  const { request, path, a } = await fixture();
  expect(await (await request(path)).json()).toMatchObject({ exists: false });
  for (const progress of [15, 70]) {
    expect(
      (await request(path, "PUT", { kind: "matter", progress })).status,
    ).toBe(200);
    expect(await (await request(path)).json()).toMatchObject({
      craft: { progress },
    });
  }
  expect((await request(path, "DELETE")).status).toBe(200);
  expect(await db.select().from(table)).toHaveLength(0);
  await request(path, "PUT", {});
  await db.delete(schema.taskTable).where(eq(schema.taskTable.id, a.id));
  expect(await db.select().from(table)).toHaveLength(0);
});
it("filters both endpoints and projects after revocation", async () => {
  const { workspace, user, project, a, b, request, path } = await fixture();
  const other = await createProjectFixture({ workspaceId: workspace.id });
  const [hidden] = await db
    .insert(schema.taskTable)
    .values({ projectId: other.project.id, title: "private" })
    .returning();
  for (const relationType of ["boosts", "hinders", "reuses"]) {
    expect(
      (
        await request("task-relation", "POST", {
          sourceTaskId: a.id,
          targetTaskId: b.id,
          relationType,
        })
      ).status,
    ).toBe(200);
  }
  await db.insert(schema.taskRelationTable).values([
    { sourceTaskId: a.id, targetTaskId: hidden.id, relationType: "blocks" },
    { sourceTaskId: hidden.id, targetTaskId: b.id, relationType: "related" },
  ]);
  await request(path, "PUT", { kind: "matter" });
  const scope = { userId: user.id, workspaceId: workspace.id };
  await db
    .insert(schema.workspaceMemberAccessTable)
    .values({ ...scope, projectAccess: "selected" });
  await db
    .insert(schema.workspaceMemberProjectTable)
    .values({ ...scope, projectId: project.id });
  const result = await request(`craft/workspace/${workspace.id}`);
  expect(result.status).toBe(200);
  const data = await result.json();
  expect(data.projects).toHaveLength(1);
  expect(data.items).toHaveLength(2);
  expect(data.relations).toHaveLength(3);
  expect(JSON.stringify(data)).not.toContain(hidden.id);
  expect(
    await (await request(`task-relation/workspace/${workspace.id}`)).json(),
  ).toHaveLength(3);
  for (const method of ["GET", "PUT", "DELETE"])
    expect(
      (
        await request(
          `craft/task/${hidden.id}`,
          method,
          method === "PUT" ? {} : undefined,
        )
      ).status,
    ).toBe(403);
  const foreign = await createWorkspaceMember();
  mockAuthenticatedSession(foreign.user);
  expect([403, 404]).toContain((await request(path)).status);
});
