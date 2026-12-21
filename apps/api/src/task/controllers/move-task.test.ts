import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import {
  assetTable,
  tangledTaskOwnershipTable,
  columnTable,
  taskRelationTable,
} from "../../database/schema";
import moveTask from "./move-task";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  github: vi.fn(),
  ownership: vi.fn(),
  project: vi.fn(),
  event: vi.fn(),
  activity: vi.fn(),
  access: vi.fn(),
  membership: vi.fn(),
  position: vi.fn(),
  root: vi.fn(),
  lock: vi.fn(),
}));
vi.mock("../../database", () => ({
  default: {
    query: {
      taskTable: {
        findFirst: mocks.root,
      },
      projectTable: { findFirst: mocks.project },
    },
    transaction: mocks.transaction,
  },
}));
vi.mock("../../plugins/github/services/detached-issue", () => ({
  prepareGithubMove: mocks.github,
}));
vi.mock("../../events", () => ({ publishEvent: mocks.event }));
vi.mock("../../project-access/assert-project-access", () => ({
  assertProjectAccess: mocks.access,
}));
vi.mock("../../project-access/filter-users-with-project-access", () => ({
  filterUsersWithProjectAccess: () => new Set(),
}));
vi.mock("../../activity/controllers/create-activities", () => ({
  default: mocks.activity,
}));
vi.mock("./lock-task-update-access", () => ({
  lockTaskUpdateAccess: mocks.membership,
}));
vi.mock("./claim-task-numbers", () => ({ default: () => 7 }));
vi.mock("./next-task-position", () => ({ nextTaskPosition: mocks.position }));

const request = {
  taskId: "root",
  destinationProjectId: "dst",
  currentUserId: "actor",
};
const children = vi.fn();
const authorizedSource = { projectId: "src", workspaceId: "w" };
const assets = vi.fn();
const links = vi.fn();
const write = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.position.mockReturnValue(1);
  mocks.root.mockReturnValue({
    id: "root",
    projectId: "src",
    status: "open",
    statusRevision: 3,
  });
  mocks.lock.mockReturnValue([{ id: "locked" }]);
  mocks.project
    .mockReturnValueOnce({ id: "src", workspaceId: "w" })
    .mockReturnValueOnce({ id: "dst", workspaceId: "w" });
  const ids = ["root", "child", "grandchild"];
  mocks.transaction.mockImplementation(async (run) => {
    const result = await run({
      select: () => ({
        from: (table: unknown) => {
          if (table === taskRelationTable)
            return {
              innerJoin: () => ({
                where: (condition: SQL) => ({
                  orderBy: () =>
                    children(new PgDialect().sqlToQuery(condition).params),
                }),
              }),
            };
          if (table === columnTable)
            return {
              where: () => ({
                orderBy: () => [
                  { id: "1", slug: "open" },
                  { id: "2", slug: "done" },
                  { id: "3", slug: "open" },
                ],
              }),
            };
          return {
            where: (condition: SQL) => ({
              for: (mode: string) =>
                mocks.lock(mode, new PgDialect().sqlToQuery(condition).params),
            }),
          };
        },
      }),
      update: (table: unknown) => ({
        set: (values: { number?: number }) => {
          if (table === assetTable) return { where: assets };
          return {
            where: () => ({
              returning: () => {
                if (!values.number) return [{ id: "child", userId: null }];
                write(values);
                const id = ids[values.number - 7];
                return [
                  { ...values, id, userId: id === "child" ? "removed" : null },
                ];
              },
            }),
          };
        },
      }),
      delete: (table: unknown) => ({
        where: table === tangledTaskOwnershipTable ? mocks.ownership : links,
      }),
    });
    expect(mocks.event).not.toHaveBeenCalled();
    return result;
  });
});

it.each([false, undefined])(
  "moves only the root when includeSubtasks is %s",
  async (includeSubtasks) => {
    const result = await moveTask({ ...request, includeSubtasks });
    expect(result).not.toHaveProperty("movedSubtaskCount");
    expect(children).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledTimes(1);
  },
);

it("moves each reachable task once across cycles, preserving matching statuses and falling back to the parent's column", async () => {
  const child = { id: "child", status: "done" };
  children
    .mockReturnValueOnce([child, child])
    .mockReturnValueOnce([{ id: "grandchild", status: "missing" }])
    .mockReturnValueOnce([{ id: "root", status: "open" }, child]);
  const result = await moveTask({ ...request, includeSubtasks: true });
  expect(result).toMatchObject({ task: { id: "root" }, movedSubtaskCount: 2 });
  expect(children.mock.calls.map(([params]) => params)).toEqual([
    ["root", "subtask", "src"],
    ["child", "subtask", "src"],
    ["grandchild", "subtask", "src"],
  ]);
  expect(
    write.mock.calls.map(([row]) => [row.number, row.status, row.columnId]),
  ).toEqual([
    [7, "open", "1"],
    [8, "done", "2"],
    [9, "open", "1"],
  ]);
  expect(assets).toHaveBeenCalledTimes(3);
  expect(links).toHaveBeenCalledTimes(3);
  expect(mocks.ownership).toHaveBeenCalledTimes(3);
  expect(mocks.github.mock.calls.map((args) => args.slice(1))).toEqual(
    ["root", "child", "grandchild"].map((id) => [id, "src", "dst"]),
  );
  expect(mocks.activity).toHaveBeenCalledWith(
    [expect.objectContaining({ taskId: "child", type: "unassigned" })],
    expect.anything(),
  );
  expect(
    mocks.event.mock.calls.map(([name, data]) => [
      name,
      data.taskId ?? data.projectId,
    ]),
  ).toEqual([
    ["task.moved", "root"],
    ["task.moved", "child"],
    ["task.moved", "grandchild"],
    ["task-relation.refresh", "src"],
    ["task-relation.refresh", "dst"],
  ]);
});

it("preserves virtual descendants and allocates each position in its own bucket, leaving legacy root fallback intact", async () => {
  mocks.root.mockReturnValue({
    id: "root",
    projectId: "src",
    status: "archived",
  });
  mocks.position
    .mockReturnValueOnce(4)
    .mockReturnValueOnce(8)
    .mockReturnValueOnce(15);
  children
    .mockReturnValueOnce([{ id: "child", status: "planned" }])
    .mockReturnValueOnce([{ id: "grandchild", status: "archived" }])
    .mockReturnValueOnce([]);
  await moveTask({ ...request, authorizedSource, includeSubtasks: true });
  expect(mocks.position.mock.calls.map((args) => args.slice(1))).toEqual([
    ["dst", "open", "1"],
    ["dst", "planned", null],
    ["dst", "archived", null],
  ]);
  expect(
    write.mock.calls.map(([row]) => [row.status, row.columnId, row.position]),
  ).toEqual([
    ["open", "1", 4],
    ["planned", null, 8],
    ["archived", null, 15],
  ]);
});

it.each([
  { projectId: "other", workspaceId: "w" },
  { projectId: "src", workspaceId: "other" },
])("rejects a mismatch with the middleware scope %o", async (scope) => {
  await expect(
    moveTask({ ...request, authorizedSource: scope, includeSubtasks: true }),
  ).rejects.toMatchObject({ status: expect.any(Number) });
  expect(children).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("checks both project grants in the transaction before traversing", async () => {
  mocks.access.mockRejectedValueOnce(new Error("denied"));
  await expect(
    moveTask({ ...request, authorizedSource, includeSubtasks: true }),
  ).rejects.toThrow("denied");
  expect(mocks.access).toHaveBeenCalledWith(
    "actor",
    ["src", "dst"],
    expect.objectContaining({ select: expect.any(Function) }),
  );
  expect(children).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("rejects a concurrent source change before traversing", async () => {
  mocks.lock
    .mockReturnValueOnce([{ id: "dst" }])
    .mockReturnValueOnce([{ id: "src" }])
    .mockReturnValueOnce([]);
  await expect(
    moveTask({ ...request, authorizedSource, includeSubtasks: true }),
  ).rejects.toMatchObject({ status: 409 });
  expect(mocks.lock.mock.calls).toEqual([
    ["key share", ["dst", "w"]],
    ["key share", ["src", "w"]],
    ["update", ["root", "src", "open", 3]],
  ]);
  expect(children).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("publishes nothing if a descendant write fails", async () => {
  children
    .mockReturnValueOnce([{ id: "child", status: "done" }])
    .mockReturnValueOnce([]);
  assets
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("write failed"));
  await expect(moveTask({ ...request, includeSubtasks: true })).rejects.toThrow(
    "write failed",
  );
  expect(mocks.event).not.toHaveBeenCalled();
});

it("locks membership before the projects and stops on revocation", async () => {
  mocks.membership.mockRejectedValueOnce(new Error("revoked"));
  await expect(moveTask(request)).rejects.toThrow("revoked");
  expect(mocks.membership).toHaveBeenCalledWith(
    expect.objectContaining({ select: expect.any(Function) }),
    "w",
    "actor",
  );
  expect(mocks.lock).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("uses the first duplicate slug for both the root and child", async () => {
  children
    .mockReturnValueOnce([{ id: "child", status: "open" }])
    .mockReturnValueOnce([]);
  await moveTask({
    ...request,
    includeSubtasks: true,
    destinationStatus: "open",
  });
  expect(write.mock.calls.map(([row]) => row.columnId)).toEqual(["1", "1"]);
});
