import { beforeEach, expect, it, vi } from "vite-plus/test";
import { withLockedTask } from "./with-locked-task";

const mocks = vi.hoisted(() => ({
  lock: vi.fn(),
  access: vi.fn(),
  membership: vi.fn(),
}));
vi.mock("../../database", () => ({
  default: {
    transaction: (run: (tx: unknown) => unknown) =>
      run({
        select: () => ({
          from: () => ({ where: () => ({ for: mocks.lock }) }),
        }),
      }),
  },
}));
vi.mock("./lock-task-update-access", () => ({
  lockTaskUpdateAccess: mocks.membership,
}));
vi.mock("../../project-access/assert-project-access", () => ({
  assertProjectAccess: mocks.access,
}));
const request = {
  id: "task",
  currentUserId: "actor",
  authorizedSource: { projectId: "source", workspaceId: "w" },
  permission: "update",
} as const;
const mutate = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
});

it("rejects an edit when a concurrent move commits before the task lock", async () => {
  mocks.lock
    .mockResolvedValueOnce([{ id: "source" }])
    .mockResolvedValueOnce([{ id: "task", projectId: "restricted" }]);
  await expect(withLockedTask(request, mutate)).rejects.toMatchObject({
    status: 409,
  });
  expect(mocks.membership).toHaveBeenCalledBefore(mocks.lock);
  expect(mutate).not.toHaveBeenCalled();
});

it("rejects a project that left the authorized workspace", async () => {
  mocks.lock.mockResolvedValueOnce([]);
  await expect(withLockedTask(request, mutate)).rejects.toMatchObject({
    status: 403,
  });
  expect(mutate).not.toHaveBeenCalled();
});

it("checks the assign grant and project access before writing", async () => {
  mocks.lock.mockResolvedValueOnce([{ id: "source" }]);
  mocks.access.mockRejectedValueOnce(new Error("revoked"));
  await expect(
    withLockedTask({ ...request, permission: "assign" }, mutate),
  ).rejects.toThrow("revoked");
  expect(mocks.membership).toHaveBeenCalledWith(
    expect.anything(),
    "w",
    "actor",
    "assign",
  );
  expect(mocks.access).toHaveBeenCalledWith(
    "actor",
    "source",
    expect.anything(),
  );
  expect(mutate).not.toHaveBeenCalled();
});
