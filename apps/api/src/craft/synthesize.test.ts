import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import craft from "./index";
import { synthesizeOutput } from "./synthesize";
const m = vi.hoisted(() => ({
  snapshot: vi.fn(),
  fetch: vi.fn(),
  access: () => async (c: Context, next: Next) => {
    c.set("workspaceId", "w");
    c.set("userId", "u");
    if (c.req.header("deny"))
      c.set("apiKey", { permissions: { project: ["read"], task: ["read"] } });
    await next();
  },
}));
vi.mock("../utils/workspace-access-middleware", () => ({
  workspaceAccess: { fromParam: m.access, fromTaskId: m.access },
}));
vi.mock("../utils/is-instance-admin", () => ({
  isInstanceAdmin: (c: Context) => !c.req.header("deny"),
}));
vi.mock("./ai-context", () => ({
  aiPermissions: { project: ["read"], task: ["read", "update"] },
  triageContext: m.snapshot,
}));
vi.mock("./store", () => ({}));
const ids = Array.from({ length: 25 }, (_, i) => `i${i}`);
const matter = {
  projectId: "p",
  id: "m",
  title: "Network",
  craft: {
    kind: "matter",
    stage: "route",
    dormant: true,
    methodology: "a".repeat(400),
    precipitations: [{}],
  },
};
const edge = { sourceTaskId: "i0", targetTaskId: "m", relationType: "blocks" };
const snapshot = {
  projects: [{ id: "p", slug: "INB", name: "Inbox" }],
  items: [
    matter,
    ...ids.map((id) => ({
      id,
      title: id,
      projectId: "p",
      craft: { kind: "idea" },
    })),
    { ...matter, id: "archived", status: "archived" },
    { id: "closed", isCompleted: true, craft: { kind: "idea" } },
  ],
  relations: [edge, { ...edge, targetTaskId: "foreign" }],
};
beforeEach(() => {
  vi.stubEnv("CRAFT_AI_API_KEY", "test-only-value");
  vi.stubEnv("CRAFT_AI_BASE_URL", "https://example.org/v1");
  vi.stubGlobal("fetch", m.fetch);
  m.snapshot.mockResolvedValue(snapshot);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
const path = "/ai/synthesize/w";
function post(body = "{}", headers = {}) {
  return craft.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}
function answer(
  clusters: unknown[],
  relations: unknown = [],
  summary: unknown = "Priorities",
) {
  m.fetch.mockResolvedValueOnce(
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary,
              clusters,
              relations,
              extra: true,
            }),
          },
        },
      ],
    }),
  );
}
function sent() {
  return JSON.parse(
    JSON.parse(m.fetch.mock.calls[0]![1].body).messages[1].content,
  );
}
const group = {
  id: "c1",
  title: "Home network",
  bucket: "focus",
  why: "Shared equipment",
  itemIds: ids.slice(0, 10),
  duplicateIds: [],
  existingMatterId: "m",
  prepItems: ["Buy router"],
  steps: ["Connect cable"],
  qualGoal: "Stable WiFi",
  approach: "Wire first. Test later.",
  quantMetric: {
    label: "Speed",
    target: 100,
    unit: "Mbps",
    direction: "at_least",
  },
};
const link = {
  fromClusterId: "c1",
  toClusterId: "c2",
  relationType: "boosts",
  reason: "Connectivity",
};
it("normalizes blank optional text, null lists and numeric goals without losing a cluster", async () => {
  answer(
    [
      {
        ...group,
        existingMatterId: "",
        triggerCondition: " ",
        approach: "",
        qualGoal: "",
        duplicateIds: null,
        prepItems: [" 买网线 ", "", null],
        steps: null,
        quantMetric: { label: "体重", target: "74", unit: null },
      },
    ],
    null,
  );
  const response = await post();
  expect(response.status).toBe(200);
  const result = synthesizeOutput.parse(await response.json());
  expect(result.relations).toEqual([]);
  const c = result.clusters[0];
  expect(c).toMatchObject({
    duplicateIds: [],
    prepItems: ["买网线"],
    quantMetric: { label: "体重", target: 74, unit: "", direction: "at_least" },
  });
  for (const field of [
    "existingMatterId",
    "triggerCondition",
    "approach",
    "qualGoal",
    "steps",
  ])
    expect(c).not.toHaveProperty(field);
});
it.each([
  {},
  null,
  { label: " ", target: 9 },
  { label: "x", target: -1 },
  { label: "x", target: "1e999" },
  { label: "x", target: true },
  { label: "x", target: 2, direction: "unknown" },
])("drops only invalid model metric %#", async (quantMetric) => {
  answer([{ ...group, quantMetric }]);
  const result = synthesizeOutput.parse(await (await post()).json());
  expect(result.clusters).toHaveLength(1);
  expect(result.clusters[0]).not.toHaveProperty("quantMetric");
});
it("bounds prose and actions, drops bad edges and never truncates references", async () => {
  answer(
    [
      {
        ...group,
        why: " ",
        existingMatterId: "m".repeat(65),
        duplicateIds: [null, " ", " i0 ", "foreign"],
        qualGoal: "字".repeat(199) + "🚲" + "余".repeat(5),
        approach: "法".repeat(601),
        steps: [null, " ", ...Array(10).fill("走".repeat(161))],
      },
      { ...group, id: "c2", itemIds: ["i10"] },
    ],
    [
      null,
      {},
      { ...link, relationType: "invalid" },
      { ...link, reason: " " },
      link,
    ],
    null,
  );
  const result = synthesizeOutput.parse(await (await post()).json());
  expect(result.relations).toEqual([link]);
  expect(result.summary).toContain(group.title);
  expect(result.clusters[0]).toMatchObject({
    why: group.title,
    duplicateIds: ["i0"],
    qualGoal: "字".repeat(199),
    approach: "法".repeat(600),
    steps: Array(8).fill("走".repeat(160)),
  });
  expect(result.clusters[0]).not.toHaveProperty("existingMatterId");
});
it("rejects invalid core fields and logs at most five paths and codes without values", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    answer(
      Array.from({ length: 6 }, (_, i) => ({
        ...group,
        id: `c${i}`,
        bucket: "private-model-value",
      })),
    );
    expect(
      (await post(JSON.stringify({ instruction: "private-prompt" }))).status,
    ).toBe(502);
    expect(warn.mock.calls).toEqual([
      [
        {
          kind: "craft_ai_error",
          status: 502,
          elapsedMs: expect.any(Number),
          reason: "invalid_schema",
          issues: Array.from(
            { length: 5 },
            (_, i) => `clusters.${i}.bucket:invalid_value`,
          ),
        },
      ],
    ]);
  } finally {
    warn.mockRestore();
  }
});
it("checks update permission and rejects a revoked snapshot before disclosure", async () => {
  expect((await post("{}", { deny: "1" })).status).toBe(403);
  expect(m.snapshot).not.toHaveBeenCalled();
  m.snapshot.mockRejectedValueOnce(new HTTPException(403));
  expect((await post()).status).toBe(403);
  expect(m.fetch).not.toHaveBeenCalled();
});
it("requires a bounded strict JSON body", async () => {
  expect((await craft.request(path, { method: "POST" })).status).toBe(415);
  for (const body of [
    "",
    "{",
    "null",
    '{"extra":1}',
    JSON.stringify({ instruction: "x".repeat(501) }),
    JSON.stringify({ currentClusters: Array(16).fill(group) }),
  ])
    expect((await post(body)).status).toBe(400);
  expect(m.snapshot).not.toHaveBeenCalled();
  expect(m.fetch).not.toHaveBeenCalled();
});
it("plans 25 ideas in one snapshot and one upstream call", async () => {
  const groups = [
    group,
    { ...group, id: "c2", title: "Office", itemIds: ids.slice(10, 20) },
    { ...group, id: "c3", title: "Lab", itemIds: ids.slice(20) },
  ];
  answer(groups, [link]);
  const response = await post();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    summary: "Priorities",
    clusters: groups.map((c, i) =>
      i === 0 ? c : { ...c, existingMatterId: undefined },
    ),
    relations: [link],
  });
  expect(m.snapshot).toHaveBeenCalledExactlyOnceWith("w", "u");
  expect(m.fetch).toHaveBeenCalledOnce();
  expect(sent()).toMatchObject({
    ideas: ids.map((id) => ({ id, title: id, projectId: "p" })),
    matters: [
      {
        id: "m",
        dormant: true,
        methodology: "a".repeat(300),
        precipitations: 1,
      },
    ],
    relations: [edge],
  });
});
it("claims a merge target once, retaining later ideas and dropping empty repeats", async () => {
  answer([
    group,
    { ...group, id: "b", itemIds: ["i10"] },
    { ...group, id: "c", itemIds: [] },
  ]);
  const { clusters } = await (await post()).json();
  expect(clusters).toHaveLength(2);
  expect(clusters[0].existingMatterId).toBe("m");
  expect(clusters[1].itemIds).toEqual(["i10"]);
  expect(clusters[1]).not.toHaveProperty("existingMatterId");
});
it("strips inaccessible IDs, repeated assignments, empty groups, nulls and dangling links", async () => {
  answer(
    [
      {
        ...group,
        itemIds: ["i0", "foreign", "i0", "closed"],
        duplicateIds: ["foreign", "i1", "i0", "i0"],
        existingMatterId: "archived",
        steps: null,
        extra: true,
      },
      {
        ...group,
        id: "c2",
        itemIds: ["i0", "i1"],
        duplicateIds: ["i0"],
        quantMetric: null,
        existingMatterId: null,
      },
      { ...group, id: "c3", itemIds: ["i1"], existingMatterId: "foreign" },
      { ...group, id: "c4", itemIds: [] },
    ],
    [
      link,
      { ...link, toClusterId: "c3" },
      { ...link, toClusterId: "c1" },
      { ...link, fromClusterId: "foreign" },
    ],
  );
  const result = await (await post()).json();
  expect(result).toMatchObject({
    clusters: [
      { id: "c1", itemIds: ["i0"], duplicateIds: ["i0"] },
      { id: "c2", itemIds: ["i1"], duplicateIds: [] },
      { id: "c4", itemIds: [], existingMatterId: "m" },
    ],
    relations: [link],
  });
  for (const key of ["extra", "steps", "existingMatterId"])
    expect(result.clusters[0]).not.toHaveProperty(key);
  expect(result.clusters[1]).not.toHaveProperty("quantMetric");
});
it("refines the supplied grouping with scoped references", async () => {
  answer([group]);
  const current = {
    id: "c1",
    title: "Home",
    bucket: "later",
    itemIds: ["i0", "foreign"],
    existingMatterId: "foreign",
  };
  expect(
    (
      await post(
        JSON.stringify({
          locale: "en",
          instruction: "  Prioritize home  ",
          currentClusters: [current],
        }),
      )
    ).status,
  ).toBe(200);
  expect(sent()).toMatchObject({
    locale: "en",
    instruction: "Prioritize home",
    currentClusters: [{ id: "c1", itemIds: ["i0"] }],
  });
  expect(JSON.stringify(sent())).not.toContain("foreign");
});
it("skips the provider when there are no open ideas", async () => {
  m.snapshot.mockResolvedValueOnce({ ...snapshot, items: [matter] });
  vi.stubEnv("CRAFT_AI_API_KEY", "");
  expect(await (await post()).json()).toMatchObject({
    clusters: [],
    relations: [],
  });
  expect(m.fetch).not.toHaveBeenCalled();
});
