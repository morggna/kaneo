import { expect, it } from "vite-plus/test";
import { craftPayloadSchema } from "./schema";
import { createTaskRelationBody } from "../task-relation/schema";
it("initializes an unplanned idea", () =>
  expect(craftPayloadSchema.parse({})).toMatchObject({
    kind: "idea",
    progress: 0,
    version: 1,
    stage: "principle",
    materials: [],
  }));
it.each([
  { progress: 101 },
  { kind: "invalid" },
  { extra: true },
  { quantMetrics: [{ id: "q", label: "x", current: 1, target: 0 }] },
  { materials: Array.from({ length: 101 }, () => ({ id: "a", text: "x" })) },
])("rejects invalid data %#", (input) => {
  expect(craftPayloadSchema.safeParse(input).success).toBe(false);
});
it.each(["boosts", "hinders", "reuses"])(
  "preserves %s as a non-child link",
  (relationType) => {
    expect(
      createTaskRelationBody.parse({
        relationType,
        sourceTaskId: "s",
        targetTaskId: "t",
      }).relationType,
    ).toBe(relationType);
  },
);
