import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { table } from "../../apps/api/src/craft/store";
import {
  planContext,
  triageContext,
} from "../../apps/api/src/craft/ai-context";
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

it("denies a task-only role the project overview", async () => {
  const { workspace, user, request, path } = await fixture();
  const role = "task-only";
  await db.insert(schema.workspaceRoleTable).values({
    workspaceId: workspace.id,
    role,
    permission: JSON.stringify({ task: ["read"] }),
  });
  await db
    .update(schema.workspaceUserTable)
    .set({ role })
    .where(eq(schema.workspaceUserTable.userId, user.id));
  expect((await request(path)).status).toBe(200);
  expect((await request(`craft/workspace/${workspace.id}`)).status).toBe(403);
});
it("checks provenance on write and redacts revoked and deleted sources on both reads", async () => {
  const { workspace, user, project, a, b, request, path } = await fixture();
  const other = await createProjectFixture({ workspaceId: workspace.id });
  const [source] = await db
    .insert(schema.taskTable)
    .values({ projectId: other.project.id, title: "restricted" })
    .returning();
  const payload = {
    kind: "matter",
    materials: [
      { id: "1", text: "copied", sourceTaskId: source.id },
      { id: "2", text: "local", sourceTaskId: b.id },
    ],
  };
  expect((await request(path, "PUT", payload)).status).toBe(200);
  expect(await (await request(path)).json()).toMatchObject({
    craft: { materials: payload.materials },
  });
  const scope = { userId: user.id, workspaceId: workspace.id };
  await db
    .insert(schema.workspaceMemberAccessTable)
    .values({ ...scope, projectAccess: "selected" });
  await db
    .insert(schema.workspaceMemberProjectTable)
    .values({ ...scope, projectId: project.id });
  expect((await request(path, "PUT", payload)).status).toBe(403);
  for (const local of [b.id, null]) {
    if (!local)
      await db.delete(schema.taskTable).where(eq(schema.taskTable.id, b.id));
    const expected = {
      materials: local ? [payload.materials[1]] : [],
    };
    const detail = await (await request(path)).json();
    expect(detail.craft).toMatchObject(expected);
    const overview = await (
      await request(`craft/workspace/${workspace.id}`)
    ).json();
    expect(
      overview.items.find((item: { id: string }) => item.id === a.id).craft,
    ).toMatchObject(expected);
    expect(JSON.stringify([detail, overview])).not.toContain(source.id);
    expect(JSON.stringify([detail, overview])).not.toContain("copied");
  }
  expect((await db.select().from(table))[0].data.materials).toEqual(
    payload.materials,
  );
});
it("keeps private provenance through destination-only writes, conflicts and resets", async () => {
  const { workspace, user, project, request, path, a } = await fixture();
  const other = await createProjectFixture({ workspaceId: workspace.id });
  const [source] = await db
    .insert(schema.taskTable)
    .values({ projectId: other.project.id, title: "private" })
    .returning();
  const material = {
    id: "source-row",
    sourceTaskId: source.id,
    text: "private material",
  };
  expect(
    (await request(path, "PUT", { kind: "idea", materials: [material] }))
      .status,
  ).toBe(200);
  const { user: editor } = await createWorkspaceMember();
  const scope = { workspaceId: workspace.id, userId: editor.id };
  await db
    .insert(schema.workspaceUserTable)
    .values({ ...scope, role: "member", joinedAt: new Date() });
  await db
    .insert(schema.workspaceMemberAccessTable)
    .values({ ...scope, projectAccess: "selected" });
  await db
    .insert(schema.workspaceMemberProjectTable)
    .values({ ...scope, projectId: project.id });
  mockAuthenticatedSession(editor);
  const { craft } = await (await request(path)).json();
  expect(craft.materials).toEqual([]);
  expect((await request(`${path}?onlyEmptyIdea=true`, "DELETE")).status).toBe(
    409,
  );
  const update = {
    ...craft,
    progress: 35,
    materials: [{ id: "local", text: "public" }],
  };
  const saved = await request(path, "PUT", update);
  expect(saved.status).toBe(200);
  expect((await saved.json()).craft).toEqual(update);
  expect(
    (
      await request(path, "PUT", {
        materials: [{ id: material.id, text: "replace" }],
      })
    ).status,
  ).toBe(409);
  expect(
    (
      await request(path, "PUT", {
        materials: Array.from({ length: 100 }, (_, i) => ({
          id: `m${i}`,
          text: "full",
        })),
      })
    ).status,
  ).toBe(409);
  expect((await request(path, "DELETE")).status).toBe(409);
  expect((await (await request(path)).json()).craft).toEqual(update);
  const plan = await planContext(a.id, workspace.id, editor.id);
  expect(JSON.stringify(plan)).not.toContain(source.id);
  expect(JSON.stringify(plan)).not.toContain(material.text);
  await expect(
    planContext(source.id, workspace.id, editor.id),
  ).rejects.toMatchObject({ status: 404 });
  mockAuthenticatedSession(user);
  expect((await (await request(path)).json()).craft).toEqual({
    ...update,
    materials: [...update.materials, material],
  });
});
it("revalidates AI membership and stored role permissions in both context loaders", async () => {
  const { workspace, user, a, b, request, path } = await fixture();
  await request(path, "PUT", { kind: "matter" });
  await db.insert(schema.activityTable).values({
    taskId: a.id,
    type: "comment",
    content: "internal note",
    userId: user.id,
  });
  await db.insert(schema.taskRelationTable).values({
    sourceTaskId: a.id,
    targetTaskId: b.id,
    relationType: "subtask",
  });
  const plan = () => planContext(a.id, workspace.id, user.id),
    triage = () => triageContext(workspace.id, user.id);
  expect((await plan()).task).toMatchObject({
    comments: [{ text: "internal note" }],
    children: [{ title: "B" }],
  });
  expect((await triage()).items.map((i) => i.id)).toContain(a.id);
  const denied = async () => {
    for (const load of [plan, triage])
      await expect(load()).rejects.toMatchObject({ status: 403 });
  };
  const membership = eq(schema.workspaceUserTable.userId, user.id);
  for (const [role, permissions] of Object.entries({
    noProject: { task: ["read", "update"] },
    noUpdate: { project: ["read"], task: ["read"] },
    noRead: { project: ["read"], task: ["update"] },
  })) {
    await db.insert(schema.workspaceRoleTable).values({
      workspaceId: workspace.id,
      role,
      permission: JSON.stringify(permissions),
    });
    await db.update(schema.workspaceUserTable).set({ role }).where(membership);
    await denied();
  }
  await db.delete(schema.workspaceUserTable).where(membership);
  await denied();
});
it("resets only an unchanged empty idea when explicitly guarded", async () => {
  const { request, path } = await fixture();
  const guarded = `${path}?onlyEmptyIdea=true`;
  for (const payload of [
    { kind: "matter" },
    { kind: "idea", methodology: "changed" },
  ]) {
    expect((await request(path, "PUT", payload)).status).toBe(200);
    expect((await request(guarded, "DELETE")).status).toBe(409);
  }
  await request(path, "PUT", { kind: "idea" });
  expect((await request(guarded, "DELETE")).status).toBe(200);
});
it("denies missing and foreign-workspace material sources", async () => {
  const { request, path, workspace, user } = await fixture();
  const other = await createWorkspaceMember();
  const { project } = await createProjectFixture({
    workspaceId: other.workspace.id,
  });
  const [source] = await db
    .insert(schema.taskTable)
    .values({ projectId: project.id, title: "foreign" })
    .returning();
  await db.insert(schema.workspaceUserTable).values({
    workspaceId: other.workspace.id,
    userId: user.id,
    role: "member",
    joinedAt: new Date(),
  });
  expect(other.workspace.id).not.toBe(workspace.id);
  for (const sourceTaskId of [source.id, "missing", ""])
    expect(
      (
        await request(path, "PUT", {
          materials: [{ id: "1", text: "copy", sourceTaskId }],
        })
      ).status,
    ).toBe(403);
});
it("caps both workspace edge lists and breaks timestamp ties by id", async () => {
  const { workspace, a, b, request } = await fixture();
  const edges = Array.from({ length: 1001 }, (_, i) => ({
    id: `edge-${String(i).padStart(4, "0")}`,
    sourceTaskId: a.id,
    targetTaskId: b.id,
    relationType: "related",
    createdAt: new Date(i === 1000 ? 0 : 1000),
  }));
  await db.insert(schema.taskRelationTable).values(edges.reverse());
  const relations = await (
    await request(`task-relation/workspace/${workspace.id}`)
  ).json();
  expect(relations).toHaveLength(1000);
  expect(relations[0].id).toBe("edge-1000");
  expect(relations[1].id).toBe("edge-0000");
  expect(relations.at(-1).id).toBe("edge-0998");
  const overview = await (
    await request(`craft/workspace/${workspace.id}`)
  ).json();
  expect(overview.relations).toEqual(relations);
});
