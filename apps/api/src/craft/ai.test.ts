import { afterEach, expect, it, vi } from "vite-plus/test";
import type { Context, Next } from "hono";
import craft from "./index";
import { proposalClient } from "./ai-client";
import { isCraftAiEnabled } from "./ai-config";
import { z } from "../openapi";
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  access: () => async (c: Context, next: Next) => {
    c.set("workspaceId", "w");
    c.set("userId", c.req.header("user") ?? "user");
    if (c.req.header("user") === "deny")
      c.set("apiKey", { permissions: { project: ["read"], task: ["read"] } });
    await next();
  },
}));
vi.mock("../utils/workspace-access-middleware", () => ({
  workspaceAccess: { fromParam: mocks.access, fromTaskId: mocks.access },
}));
vi.mock("./store", () => ({}));
vi.mock("./ai-context", () => {
  const triageContext = async () => ({
    projects: [{ id: "p", name: "Inbox", slug: "INB" }],
    relations: [],
    items: [
      { id: "i", projectId: "p", title: "idea", craft: { kind: "idea" } },
      {
        id: "m",
        projectId: "p",
        title: "matter",
        craft: { kind: "matter", methodology: "", precipitations: [] },
      },
    ],
  });
  return {
    aiPermissions: { project: ["read"], task: ["read", "update"] },
    triageContext,
    planContext: async () => ({
      studio: await triageContext(),
      task: { children: [{ title: "Existing" }] },
    }),
  };
});
vi.mock("../utils/is-instance-admin", () => ({
  isInstanceAdmin: (c: Context) => c.req.header("user") !== "deny",
}));
import { plan, triage } from "./ai";
const scope = { workspaceId: "w", userId: "demo" };
function setup() {
  vi.stubEnv("CRAFT_AI_BASE_URL", " https://example.org/v1/ ");
  vi.stubEnv("CRAFT_AI_API_KEY", "test-only-value");
  vi.stubGlobal("fetch", mocks.fetch);
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.fetch.mockReset();
});
function answer(data: unknown) {
  mocks.fetch.mockResolvedValueOnce(
    Response.json({
      choices: [
        { message: { content: "```json\n" + JSON.stringify(data) + "\n```" } },
      ],
    }),
  );
}
const draft = {
  methodology: "work",
  routeSteps: ["existing", "new", "new"],
  materials: ["book"],
  quantMetrics: [
    {
      label: "count",
      current: 0,
      target: 3,
      unit: "x",
      step: 1,
      direction: "at_least",
    },
  ],
  qualCriteria: ["comfortable"],
};
const jsonPost = {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
};
it.each(["/ai/plan/i", "/ai/triage/w"])(
  "requires explicit JSON on %s",
  async (path) => {
    setup();
    for (const init of [
      { method: "POST" },
      { method: "POST", body: "{}" },
      { ...jsonPost, body: "" },
    ])
      expect([400, 415]).toContain((await craft.request(path, init)).status);
    expect(mocks.fetch).not.toHaveBeenCalled();
  },
);
it("accepts empty JSON objects, enforces request limits and returns only proposals", async () => {
  setup();
  vi.stubEnv("CRAFT_AI_API_KEY", "");
  expect((await craft.request("/ai/plan/i", jsonPost)).status).toBe(503);
  setup();
  answer({
    summary: "ok",
    suggestions: [{ ideaId: "i", action: "keep_todo", reason: "small" }],
  });
  const response = await craft.request("/ai/triage/w", jsonPost);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ summary: "ok" });
  expect(
    (
      await craft.request("/ai/plan/i", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focus: "x".repeat(501) }),
      })
    ).status,
  ).toBe(400);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});
it("rejects the 31st call across all AI routes before fetching", async () => {
  setup();
  for (let i = 0; i < 30; i++) proposalClient("throttled");
  for (const path of ["/ai/plan/i", "/ai/triage/w", "/ai/synthesize/w"])
    expect(
      (
        await craft.request(path, {
          ...jsonPost,
          headers: { ...jsonPost.headers, user: "throttled" },
        })
      ).status,
    ).toBe(429);
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("does not reflect upstream errors, unexpected fields or echoed credentials", async () => {
  setup();
  const ask = proposalClient("guard", mocks.fetch);
  mocks.fetch.mockResolvedValueOnce(
    new Response("private upstream body", { status: 401 }),
  );
  answer({ summary: "test-only-value" });
  answer({ summary: "ok", unexpected: true });
  for (let i = 0; i < 3; i++)
    await expect(
      ask(z.object({ summary: z.string() }).strict(), "test", {}),
    ).rejects.toMatchObject({ status: 502, message: "Invalid AI response" });
});
it.each(["/ai/plan/i", "/ai/triage/w"])(
  "rejects missing task:update %s",
  async (path) => {
    setup();
    expect(
      (await craft.request(path, { method: "POST", headers: { user: "deny" } }))
        .status,
    ).toBe(403);
    expect(mocks.fetch).not.toHaveBeenCalled();
  },
);
it("fails closed when unconfigured or using a lookalike HTTP origin", async () => {
  setup();
  vi.stubEnv("CRAFT_AI_BASE_URL", "http://localhost.example.com");
  expect(isCraftAiEnabled()).toBe(false);
  await expect(plan(scope, "i", {})).rejects.toMatchObject({ status: 503 });
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("limits each user independently and expires old requests", () => {
  setup();
  const now = vi.spyOn(Date, "now").mockReturnValue(1000);
  try {
    for (let i = 0; i < 30; i++) proposalClient("busy");
    expect(() => proposalClient("busy")).toThrow(/Too many/);
    expect(() => proposalClient("other")).not.toThrow();
    now.mockReturnValue(61001);
    expect(() => proposalClient("busy")).not.toThrow();
  } finally {
    now.mockRestore();
  }
});
it.each([
  [undefined, "low"],
  ["invalid", "low"],
  ["none", "none"],
  ["low", "low"],
  ["medium", "medium"],
  ["high", "high"],
  ["off", undefined],
])("sends only supported reasoning effort %s", async (value, expected) => {
  setup();
  vi.stubEnv("CRAFT_AI_REASONING_EFFORT", value);
  answer({ ok: true });
  const timeout = vi.spyOn(AbortSignal, "timeout");
  await proposalClient("effort")(z.object({ ok: z.boolean() }), "test", {});
  expect(timeout).toHaveBeenCalledWith(180000);
  const body = JSON.parse(mocks.fetch.mock.calls[0]?.[1].body);
  expect(body.reasoning_effort).toBe(expected);
});
it.each([null, "", "   "])(
  "normalizes discovery %s and strips extra model fields",
  async (discoveryNote) => {
    setup();
    answer({
      extra: "discard",
      plan: {
        ...draft,
        summary: "plan",
        stage: "iterate",
        title: "discard",
        discoveryNote,
        quantMetrics: [{ ...draft.quantMetrics[0], id: "discard" }],
        relations: [
          {
            targetTaskId: "m",
            relationType: "boosts",
            reason: "test",
            notes: "discard",
          },
        ],
      },
    });
    const result = await plan({ ...scope, userId: "nullable" }, "i", {});
    expect(result.plan.discoveryNote).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("discard");
  },
);
it("drops extra triage fields while enforcing caps and strict request bodies", async () => {
  setup();
  const idea = { ideaId: "i", action: "keep_todo", reason: "ok" };
  answer({
    summary: "ok",
    notes: "drop",
    suggestions: [{ ...idea, title: "drop", targetTaskId: "hidden" }],
  });
  expect(await triage({ ...scope, userId: "extras" }, {})).toEqual({
    summary: "ok",
    suggestions: [idea],
  });
  answer({
    summary: "ok",
    suggestions: Array.from({ length: 16 }, () => idea),
  });
  await expect(
    triage({ ...scope, userId: "extras" }, {}),
  ).rejects.toMatchObject({ status: 502 });
  for (const path of ["/ai/plan/i", "/ai/triage/w"])
    expect(
      (
        await craft.request(path, {
          ...jsonPost,
          body: JSON.stringify({ extra: true }),
        })
      ).status,
    ).toBe(400);
});
it("accepts fenced plans and removes duplicates, self and hidden targets", async () => {
  setup();
  answer({
    plan: {
      ...draft,
      summary: "test",
      stage: "route",
      relations: ["i", "m", "hidden"].map((targetTaskId) => ({
        targetTaskId,
        reason: "why",
        relationType: "boosts",
      })),
    },
  });
  const res = await plan(scope, "i", { mode: "iterate" });
  expect(res.plan.routeSteps).toEqual(["new"]);
  expect(res.plan.relations.map((r) => r.targetTaskId)).toEqual(["m"]);
  expect(mocks.fetch).toHaveBeenCalledWith(
    "https://example.org/v1/chat/completions",
    expect.objectContaining({
      redirect: "error",
      body: expect.stringContaining("json_object"),
    }),
  );
});
it.each(["hidden", "m"])(
  "checks attachment %s against visible matters",
  async (targetTaskId) => {
    setup();
    answer({
      summary: "test",
      suggestions: ["unknown", "i", "i"].map((ideaId) => ({
        ideaId,
        reason: "why",
        action: "attach_material",
        targetTaskId,
        materialText: "read",
      })),
    });
    expect((await triage(scope, {})).suggestions).toEqual([
      expect.objectContaining({
        ideaId: "i",
        action: targetTaskId === "m" ? "attach_material" : "keep_todo",
      }),
    ]);
  },
);
it("filters promotion edges and excludes unselected ideas", async () => {
  setup();
  expect((await triage(scope, { ideaIds: ["hidden"] })).suggestions).toEqual(
    [],
  );
  expect(mocks.fetch).not.toHaveBeenCalled();
  answer({
    summary: "test",
    suggestions: [
      {
        ...draft,
        ideaId: "i",
        reason: "why",
        action: "promote_matter",
        relations: ["i", "hidden"].map((targetTaskId) => ({
          targetTaskId,
          relationType: "blocks",
        })),
      },
    ],
  });
  expect((await triage(scope, {})).suggestions[0]).toMatchObject({
    relations: [],
  });
});
it("maps malformed, oversized, invalid and timed-out responses safely", async () => {
  setup();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const ask = proposalClient("errors", mocks.fetch);
  mocks.fetch
    .mockResolvedValueOnce(new Response("not json"))
    .mockResolvedValueOnce(new Response("x".repeat(262145)));
  answer({ unexpected: "value" });
  mocks.fetch.mockRejectedValueOnce(
    new DOMException("private", "TimeoutError"),
  );
  for (const status of [502, 502, 502, 504])
    await expect(ask(z.string(), "test", {})).rejects.toMatchObject({
      status,
      message: status === 504 ? "AI request timed out" : "Invalid AI response",
    });
  expect(warn.mock.calls).toEqual(
    ["invalid_json", "body_too_large", "invalid_schema", "timeout"].map(
      (reason) => [
        {
          kind: "craft_ai_error",
          status: reason === "timeout" ? 504 : 502,
          elapsedMs: expect.any(Number),
          reason,
          ...(reason === "invalid_schema" ? { issues: [":invalid_type"] } : {}),
        },
      ],
    ),
  );
});
