import { createTaskRelationBody } from "./schema";
import { responseTimestamp, z } from "../openapi";

const relationTypeDescription =
  "How the two tasks relate: `subtask`, `blocks`, `related`, `boosts`, `hinders`, or `reuses`.";

const relatedTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    isCompleted: z.boolean().openapi({
      description:
        "Whether the task is in a final column of its own project. An archived subtask target retains its completion state from before archiving.",
    }),
    priority: z.string().nullable(),
    number: z.number().nullable(),
    projectId: z.string(),
    userId: z.string().nullable(),
    assigneeName: z.string().nullable(),
  })
  .openapi("RelatedTask");

export const taskRelationSchema = z
  .object({
    id: z.string(),
    sourceTaskId: z.string(),
    targetTaskId: z.string(),
    relationType: createTaskRelationBody.shape.relationType.openapi({
      description: relationTypeDescription,
    }) as z.ZodType<string>,
    createdAt: responseTimestamp,
  })
  .openapi("TaskRelation");

// Always present in practice: relations whose endpoints are not both visible in
// the workspace are dropped. Nullable only because the lookup is a map read.
export const taskRelationWithTasksSchema = taskRelationSchema
  .extend({
    sourceTask: relatedTaskSchema.nullable(),
    targetTask: relatedTaskSchema.nullable(),
  })
  .openapi("TaskRelationWithTasks");

export const taskRelationWithTasksListSchema = z.array(
  taskRelationWithTasksSchema,
);

export const taskRelationListSchema = z.array(taskRelationSchema);

export const edgeSchema = taskRelationSchema
  .omit({ createdAt: true })
  .extend({ relationType: createTaskRelationBody.shape.relationType });
