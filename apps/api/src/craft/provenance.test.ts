import { expect, it, vi } from "vite-plus/test";
import { visibleSources, redactSources } from "./provenance";
import { craftPayloadSchema } from "./schema";
const craft = craftPayloadSchema.parse({
  materials: [
    { id: "1", text: "public", sourceTaskId: "a" },
    { id: "2", text: "copied", sourceTaskId: "b" },
    { id: "3", text: "plain" },
    { id: "4", text: "manual", sourceTaskId: null },
  ],
});
it("omits hidden source text and IDs without changing stored materials", () => {
  const safe = redactSources(craft, new Set(["a"]));
  expect(safe.materials).toEqual([
    craft.materials[0],
    craft.materials[2],
    craft.materials[3],
  ]);
  expect(craft.materials[1]?.sourceTaskId).toBe("b");
});
it("rejects a mixed write if even one source is inaccessible", async () => {
  const query = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    for: vi.fn().mockResolvedValue([{ id: "a" }]),
  };
  await expect(
    visibleSources(query as never, "w", "u", [craft], "write"),
  ).rejects.toMatchObject({ status: 403 });
  expect(query.for).toHaveBeenCalledWith("share", { noWait: true });
});
