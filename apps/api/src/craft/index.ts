import {
  apiRouter,
  type BaseVariables,
  createRoute,
  errorResponse,
  jsonResponse,
  z,
} from "../openapi";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import { requireWorkspacePermission } from "../utils/require-workspace-permission";
import { craftPayloadSchema, overviewSchema } from "./schema";
import { readTask, writeTask } from "./store";
import { overview } from "./overview";
import { isCraftAiEnabled } from "./ai-config";
import {
  plan,
  triage,
  planInput,
  triageInput,
  planOutput,
  triageOutput,
} from "./ai";
const aiPermission = requireWorkspacePermission({
  project: ["read"],
  task: ["read", "update"],
});
const params = z.object({ taskId: z.string() });
const task = {
  path: "/task/{taskId}",
  tags: ["Craft"],
  request: { params },
} as const;
const update = [
  workspaceAccess.fromTaskId("taskId"),
  requireWorkspacePermission({ task: ["update"] }),
] as const;
const read = requireWorkspacePermission({ task: ["read"] });
const errors = {
  403: errorResponse("Forbidden"),
  404: errorResponse("Not found"),
};
const aiErrors = {
  ...errors,
  400: errorResponse("Invalid input"),
  429: errorResponse("Too many requests"),
  502: errorResponse("Invalid AI response"),
  503: errorResponse("AI unavailable"),
  504: errorResponse("AI timeout"),
};
const craft = apiRouter<
  BaseVariables & { workspaceId: string; authorizedProjectId?: string }
>()
  .openapi(
    createRoute({
      method: "post",
      tags: ["Craft"],
      path: "/ai/triage/{workspaceId}",
      operationId: "triageWorkspaceCraftIdeas",
      middleware: [
        workspaceAccess.fromParam("workspaceId"),
        aiPermission,
      ] as const,
      request: {
        params: z.object({ workspaceId: z.string() }),
        body: {
          required: false,
          content: { "application/json": { schema: triageInput } },
        },
      },
      responses: {
        ...aiErrors,
        200: jsonResponse("Ideas proposal", triageOutput),
      },
    }),
    async (c) => c.json(await triage(c.var, c.req.valid("json") ?? {}), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      tags: ["Craft"],
      path: "/ai/plan/{taskId}",
      operationId: "planTaskCraft",
      middleware: [workspaceAccess.fromTaskId("taskId"), aiPermission] as const,
      request: {
        params,
        body: {
          required: false,
          content: { "application/json": { schema: planInput } },
        },
      },
      responses: {
        ...aiErrors,
        200: jsonResponse("Task proposal", planOutput),
      },
    }),
    async (c) =>
      c.json(
        await plan(
          c.var,
          c.req.valid("param").taskId,
          c.req.valid("json") ?? {},
        ),
        200,
      ),
  )
  .openapi(
    createRoute({
      ...task,
      tags: ["Craft"],
      method: "get",
      operationId: "getTaskCraft",
      summary: "Read task craft",
      middleware: [workspaceAccess.fromTaskId("taskId"), read] as const,
      responses: {
        ...errors,
        200: jsonResponse(
          "Task craft",
          params.extend({
            exists: z.boolean(),
            aiEnabled: z.boolean(),
            craft: craftPayloadSchema.nullable(),
            updatedAt: z.string().nullable(),
          }),
        ),
      },
    }),
    async (c) =>
      c.json(
        {
          aiEnabled: isCraftAiEnabled(),
          ...(await readTask(
            c.req.valid("param").taskId,
            c.var.workspaceId,
            c.var.userId,
          )),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...task,
      tags: ["Craft"],
      method: "put",
      operationId: "putTaskCraft",
      summary: "Replace task craft",
      middleware: [...update] as const,
      request: {
        params,
        body: {
          required: true,
          content: { "application/json": { schema: craftPayloadSchema } },
        },
      },
      responses: {
        ...errors,
        400: errorResponse("Invalid craft"),
        409: errorResponse("Task moved"),
        200: jsonResponse(
          "Saved craft",
          params.extend({ craft: craftPayloadSchema, updatedAt: z.string() }),
        ),
      },
    }),
    async (c) => {
      const saved = await writeTask(
        c.req.valid("param").taskId,
        c.var,
        c.req.valid("json"),
      );
      if (!saved) throw new Error("Missing saved craft");
      return c.json(saved, 200);
    },
  )
  .openapi(
    createRoute({
      ...task,
      tags: ["Craft"],
      method: "delete",
      operationId: "deleteTaskCraft",
      summary: "Reset task craft",
      middleware: [...update] as const,
      responses: {
        ...errors,
        409: errorResponse("Task moved"),
        200: jsonResponse("Reset task", params),
      },
    }),
    async (c) => {
      const param = c.req.valid("param");
      await writeTask(param.taskId, c.var, null);
      return c.json(param, 200);
    },
  )
  .openapi(
    createRoute({
      path: "/workspace/{workspaceId}",
      tags: ["Craft"],
      method: "get",
      operationId: "getWorkspaceCraft",
      summary:
        "List accessible projects, up to 1000 relations and 300 tasks (craft first). Requires project:read and task:read.",
      middleware: [
        workspaceAccess.fromParam("workspaceId"),
        requireWorkspacePermission({ project: ["read"], task: ["read"] }),
      ] as const,
      request: { params: z.object({ workspaceId: z.string() }) },
      responses: { ...errors, 200: jsonResponse("Studio", overviewSchema) },
    }),
    async (c) => c.json(await overview(c.var.workspaceId, c.var.userId), 200),
  );
export default craft;
