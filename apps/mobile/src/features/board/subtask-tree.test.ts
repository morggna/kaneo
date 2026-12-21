import { expect, it } from "vite-plus/test";
import { buildSubtaskTree, flattenSubtaskRows } from "./subtask-tree";
function lane(status: string, ...ids: string[]) {
  return {
    status,
    name: status,
    isFinal: status === "done",
    total: ids.length,
    tasks: ids.map((id) => ({ id, status, title: id, projectId: "p" })),
  };
}
const link = (
  sourceTaskId: string,
  targetTaskId: string,
  relationType = "subtask",
) => ({ sourceTaskId, targetTaskId, relationType });
const lanes = [lane("to-do", "a", "c"), lane("done", "b")];
const links = [link("a", "b"), link("b", "c")];
function rows(
  tree: ReturnType<typeof buildSubtaskTree>,
  expanded: Record<string, boolean> = {},
) {
  return flattenSubtaskRows(
    tree.lanes.flatMap((l) => l.tasks),
    tree,
    expanded,
  );
}
it("collapses across columns and counts completed direct children", () => {
  const tree = buildSubtaskTree(lanes, links);
  expect(tree.lanes.map((l) => l.tasks.length)).toEqual([1, 0]);
  expect(rows(tree)).toMatchObject([{ childCount: 1, completed: 1 }]);
  expect(rows(tree, { a: true }).map((r) => r.task.id)).toEqual(["a", "b"]);
  expect(
    rows(tree, { a: true, b: true }).map((r) => [r.task.id, r.depth]),
  ).toEqual([
    ["a", 0],
    ["b", 1],
    ["c", 2],
  ]);
});
it("surfaces children when filters hide their parent", () => {
  expect(
    rows(buildSubtaskTree([lane("done", "b", "c")], links)).map(
      (r) => r.task.id,
    ),
  ).toEqual(["b"]);
});
it("ignores planned and archived parents and children", () => {
  const tree = buildSubtaskTree(
    [lane("planned", "a"), lane("archived", "b"), lane("done", "c")],
    links,
  );
  expect(rows(tree)).toHaveLength(3);
  expect([...tree.tasksById.keys()]).toEqual(["c"]);
});
it("does not duplicate expanded rows in flat mode", () => {
  expect(
    rows(buildSubtaskTree(lanes, links, true), { a: true, b: true }).map(
      (r) => r.depth,
    ),
  ).toEqual([0, 0, 0]);
});
it("cuts pure cycles deterministically, keeping descendant branches", () => {
  const cycle = [link("c", "a"), link("c", "b"), link("b", "c")];
  for (const edges of [cycle, cycle.toReversed()])
    expect(
      rows(buildSubtaskTree(lanes, edges), { a: true, b: true, c: true }).map(
        (r) => r.task.id,
      ),
    ).toEqual(["b", "c", "a"]);
});
it("deduplicates links and resolves malformed multiple parents", () => {
  const tree = buildSubtaskTree(lanes, [
    link("a", "a"),
    link("a", "b", "blocks"),
    link("b", "c"),
    link("a", "c"),
    link("a", "c"),
  ]);
  expect([...tree.children]).toEqual([["a", ["c"]]]);
});
it("handles a deep chain without recursion", () => {
  const ids = Array.from({ length: 10000 }, (_, i) => String(i));
  const tree = buildSubtaskTree(
    [lane("x", ...ids)],
    ids.slice(1).map((id, i) => link(ids[i]!, id)),
  );
  expect(
    rows(tree, Object.fromEntries(ids.map((id) => [id, true]))).at(-1)?.depth,
  ).toBe(9999);
});
