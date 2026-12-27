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
const craft = apiRouter<
  BaseVariables & { workspaceId: string; authorizedProjectId?: string }
>()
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
            craft: craftPayloadSchema.nullable(),
            updatedAt: z.string().nullable(),
          }),
        ),
      },
    }),
    async (c) =>
      c.json(
        await readTask(
          c.req.valid("param").taskId,
          c.var.workspaceId,
          c.var.userId,
        ),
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
