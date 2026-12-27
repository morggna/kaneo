import { z } from "../openapi";
import { edgeSchema } from "../task-relation/response";
import { craftInput } from "@kaneo/mcp/tools";
export {
  craftStageSchema,
  craftQuantMetricSchema,
  craftQualCriterionSchema,
  craftMaterialSchema,
  craftDiscoverySchema,
  craftPrecipitationSchema,
} from "@kaneo/mcp/tools";
export const craftPayloadSchema = craftInput.openapi("CraftPayload");
export const craftDataSchema = craftPayloadSchema;
export type Craft = z.infer<typeof craftPayloadSchema>;
const statuses = {
  firstOpenStatus: z.string().nullable(),
  doneStatus: z.string().nullable(),
};
export const overviewSchema = z.object({
  aiEnabled: z.boolean(),
  projects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      icon: z.string().nullable(),
      ...statuses,
    }),
  ),
  relations: z.array(edgeSchema),
  items: z.array(
    z.object({
      id: z.string(),
      projectId: z.string(),
      projectName: z.string(),
      projectSlug: z.string(),
      title: z.string(),
      number: z.number().nullable(),
      status: z.string(),
      isCompleted: z.boolean(),
      dueDate: z.string().nullable(),
      ...statuses,
      subtaskCounts: z.object({ completed: z.number(), total: z.number() }),
      craft: craftPayloadSchema.nullable(),
      craftUpdatedAt: z.string().nullable(),
    }),
  ),
});
