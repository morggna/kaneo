import { z } from "zod";
const id = z.string().min(1).max(64),
  version = z.number().int().min(1).max(999);
export const craftStageSchema = z.enum([
  "principle",
  "materials",
  "route",
  "iterate",
  "verify",
  "precipitate",
]);
export const craftQuantMetricSchema = z
  .object({
    id,
    label: z.string().min(1).max(200),
    current: z.number().finite(),
    target: z.number().finite().positive(),
    unit: z.string().max(32).default(""),
    step: z.number().finite().positive().default(1),
    direction: z.enum(["at_least", "at_most"]).default("at_least"),
  })
  .strict();
export const craftQualCriterionSchema = z
  .object({
    id,
    text: z.string().min(1).max(300),
    done: z.boolean().default(false),
  })
  .strict();
export const craftMaterialSchema = z
  .object({
    id,
    text: z.string().min(1).max(500),
    done: z.boolean().default(false),
    sourceTaskId: z.string().max(64).nullable().optional(),
  })
  .strict();
export const craftDiscoverySchema = z
  .object({
    id,
    version,
    date: z.string().min(1).max(32),
    text: z.string().min(1).max(1000),
  })
  .strict();
export const craftPrecipitationSchema = z
  .object({
    id,
    version,
    archivedAt: z.string().min(1).max(40),
    quantSummary: z.string().max(1000),
    methodTakeaway: z.string().max(2000),
    nextHint: z.string().max(500).optional(),
  })
  .strict();
export const craftInput = z
  .object({
    kind: z.enum(["idea", "matter"]).default("idea"),
    stage: craftStageSchema.default("principle"),
    progress: z.number().int().min(0).max(100).default(0),
    version: version.default(1),
    dormant: z.boolean().default(false),
    dormantReason: z.string().max(300).default(""),
    methodology: z.string().max(4000).default(""),
    materials: z.array(craftMaterialSchema).max(100).default([]),
    quantMetrics: z.array(craftQuantMetricSchema).max(30).default([]),
    qualCriteria: z.array(craftQualCriterionSchema).max(30).default([]),
    discoveries: z.array(craftDiscoverySchema).max(200).default([]),
    precipitations: z.array(craftPrecipitationSchema).max(50).default([]),
  })
  .strict();
