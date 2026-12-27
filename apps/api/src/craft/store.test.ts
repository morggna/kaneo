import { expect, it, vi } from "vite-plus/test";
import { ensureTaskCraftTable, readTask, writeTask } from "./store";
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
it("round-trips checked preparations while locking and preserving hidden sources", async () => {
  const hidden = {
    id: "h",
    text: "private",
    sourceTaskId: "secret",
    done: true,
  };
  const legacy = { id: "l", text: "USB drive" };
  const data = { materials: [legacy, hidden] };
  const tx = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue([]),
    for: vi.fn().mockResolvedValue([{ data }]),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    onConflictDoUpdate: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue([{ updatedAt: new Date() }]),
  };
  const read = () => readTask("t", "w", "u", tx as never);
  tx.where.mockResolvedValueOnce([{ data }]);
  const initial = await read();
  expect(initial.craft?.materials).toEqual([{ ...legacy, done: false }]);
  const save = (id: string) => {
    tx.where.mockReturnValueOnce(tx);
    m.locked.mockImplementationOnce(async (_, run) => ({
      after: await run(tx),
    }));
    return writeTask(
      "t",
      { authorizedProjectId: "p", workspaceId: "w", userId: "u" },
      craftPayloadSchema.parse({ materials: [{ ...legacy, id, done: true }] }),
    );
  };
  const saved = await save("l");
  expect(saved?.craft.materials).toEqual([{ ...legacy, done: true }]);
  expect(tx.for).toHaveBeenCalledWith("update");
  const stored = tx.values.mock.calls[0]![0].data;
  expect(stored.materials).toEqual([{ ...legacy, done: true }, hidden]);
  tx.where.mockResolvedValueOnce([{ data: stored }]);
  expect((await read()).craft).toEqual(saved?.craft);
  await expect(save("h")).rejects.toMatchObject({ status: 409 });
  expect(tx.values).toHaveBeenCalledOnce();
});
it("fails closed without middleware project scope", async () => {
  m.locked.mockClear();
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
