import { expect, it, vi } from "vite-plus/test";
import { ensureTaskCraftTable, writeTask } from "./store";
import { craftPayloadSchema } from "./schema";
const m = vi.hoisted(() => ({ execute: vi.fn(), locked: vi.fn() }));
vi.mock("../database", () => ({
  default: {
    transaction: (run: (tx: { execute: typeof m.execute }) => Promise<void>) =>
      run({ execute: m.execute }),
  },
}));
vi.mock("../task/controllers/with-locked-task", () => ({
  withLockedTask: m.locked,
}));
it("shares DDL across requests and retries only after rejection", async () => {
  m.execute.mockRejectedValueOnce(new Error("offline"));
  const first = ensureTaskCraftTable();
  expect(ensureTaskCraftTable()).toBe(first);
  await expect(first).rejects.toThrow("offline");
  await Promise.all([ensureTaskCraftTable(), ensureTaskCraftTable()]);
  expect(m.execute).toHaveBeenCalledTimes(4);
});
it("fails closed without middleware project scope", async () => {
  await expect(
    writeTask("t", { workspaceId: "w", userId: "u" }, null),
  ).rejects.toMatchObject({ status: 403 });
  expect(m.locked).not.toHaveBeenCalled();
});
it.each([null, craftPayloadSchema.parse({ kind: "matter" })])(
  "rechecks update permission inside the task lock %#",
  async (craft) => {
    m.locked.mockRejectedValueOnce(new Error("revoked"));
    await expect(
      writeTask(
        "t",
        { workspaceId: "w", userId: "u", authorizedProjectId: "p" },
        craft,
      ),
    ).rejects.toThrow("revoked");
    expect(m.locked).toHaveBeenCalledWith(
      {
        id: "t",
        currentUserId: "u",
        authorizedSource: { workspaceId: "w", projectId: "p" },
        permission: "update",
      },
      expect.any(Function),
    );
  },
);
