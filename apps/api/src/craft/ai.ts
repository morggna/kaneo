import { z } from "../openapi";
import { craftQuantMetricSchema, craftStageSchema } from "./schema";
import { proposalClient } from "./ai-client";
import { planContext, triageContext } from "./ai-context";

const text = (max: number) => z.string().trim().min(1).max(max);
const id = text(64),
  locale = text(32).optional(),
  reason = text(500);
export const triageInput = z
  .object({ ideaIds: z.array(id).max(15).optional(), locale })
  .strict();
export const planInput = z
  .object({
    focus: z.string().max(500).optional(),
    mode: z.enum(["plan", "iterate"]).optional(),
    locale,
  })
  .strict();
const relation = z.object({
  targetTaskId: id,
  relationType: z.enum(["boosts", "hinders", "reuses", "blocks", "related"]),
});
const metric = craftQuantMetricSchema
  .omit({ id: true })
  .strip()
  .extend({
    label: text(200),
    unit: z.string().trim().max(32),
    step: z.number().positive(),
    direction: z.enum(["at_least", "at_most"]),
  });
const draft = (n: number) => ({
  methodology: text(2000),
  materials: z.array(text(500)).max(n + 2),
  routeSteps: z.array(text(255)).max(n + 3),
  quantMetrics: z.array(metric).max(n),
  qualCriteria: z.array(text(300)).max(n),
});
const base = { ideaId: id, reason };
const suggestion = z.discriminatedUnion("action", [
  z.object({
    ...base,
    action: z.literal("attach_material"),
    targetTaskId: id,
    materialText: text(500),
  }),
  z.object({
    ...base,
    action: z.literal("promote_matter"),
    ...draft(2),
    relations: z.array(relation).max(2),
  }),
  z.object({ ...base, action: z.literal("keep_todo") }),
  z.object({ ...base, action: z.literal("defer_or_drop") }),
]);
export const triageOutput = z.object({
  summary: reason,
  suggestions: z.array(suggestion).max(15),
});
export const planOutput = z.object({
  plan: z.object({
    summary: reason,
    stage: craftStageSchema,
    ...draft(3),
    discoveryNote: text(1000).optional(),
    relations: z.array(relation.extend({ reason })).max(3),
  }),
});
// Normalize empty model fields before returning the public, non-nullable schema.
const modelPlan = planOutput.extend({
  plan: planOutput.shape.plan.extend({
    discoveryNote: z
      .string()
      .trim()
      .max(1000)
      .nullish()
      .transform((v) => v || undefined),
  }),
});
type Scope = { workspaceId: string; userId: string };
type Studio = Awaited<ReturnType<typeof triageContext>>;
function context(data: Studio, exclude?: string) {
  return data.items
    .filter((i) => i.id !== exclude && i.craft?.kind === "matter")
    .slice(0, 20)
    .map((i) => ({
      id: i.id,
      title: i.title.slice(0, 255),
      stage: i.craft?.stage,
      dormant: i.craft?.dormant,
      archived: i.status === "archived",
      method: i.craft?.methodology.slice(0, 300),
      takeaways: i.craft?.precipitations
        .slice(-2)
        .map((p) => p.methodTakeaway.slice(0, 250)),
    }));
}
function links<T extends z.infer<typeof relation>>(
  rows: T[],
  source: string,
  allowed: Set<string>,
) {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (
      r.targetTaskId === source ||
      !allowed.has(r.targetTaskId) ||
      seen.has(r.targetTaskId)
    )
      return false;
    seen.add(r.targetTaskId);
    return true;
  });
}
const fields =
  "methodology 写清原理与做法，避免套话；materials 是准备清单：开工前要买齐/备齐的设备、食材、工具或前置条件。只返回字符串数组，不写摘录或抽象笔记，新项保存时 done 默认 false。routeSteps 为可执行子任务标题字符串数组，quantMetrics 为 {label,current 数字,target 正数,unit 字符串,step 正数,direction:at_least|at_most} 数组，qualCriteria 为体感、可持续性检查字符串数组，relations 为 {targetTaskId,relationType:boosts|hinders|reuses|blocks|related} 数组。无依据的数组留空。";
export function openIdeas(data: Studio) {
  const inbox = data.projects.find(
    (p) => p.name.toLowerCase() === "inbox" || p.slug.toLowerCase() === "inb",
  );
  return data.items.filter(
    (i) =>
      !i.isCompleted &&
      i.status !== "archived" &&
      (i.craft?.kind === "idea" ||
        (!i.craft && i.status === "planned" && i.projectId === inbox?.id)),
  );
}
export async function triage(
  { workspaceId, userId }: Scope,
  input: z.infer<typeof triageInput>,
) {
  const ask = proposalClient(userId);
  const data = await triageContext(workspaceId, userId);
  const ideas = openIdeas(data)
    .filter((i) => !input.ideaIds || input.ideaIds.includes(i.id))
    .slice(0, 15)
    .map((i) => ({ id: i.id, title: i.title.slice(0, 255) }));
  if (!ideas.length) return { summary: "没有可处理的想法", suggestions: [] };
  const matters = context(data);
  const result = await ask(
    triageOutput,
    `返回 {summary,suggestions}。每个想法一条 {ideaId,reason,action}，只加对应动作字段：attach_material 归入已有专题加 targetTaskId,materialText；keep_todo 日常待办；defer_or_drop 冲突或低价值暂放；promote_matter 升级专题加以下字段（数组依次最多4,5,2,2,2项）：${fields}`,
    { locale: input.locale, ideas, matters },
  );
  const remaining = new Set(ideas.map((i) => i.id));
  const targets = new Set(matters.map((m) => m.id));
  const allowed = new Set([...targets, ...remaining]);
  return {
    ...result,
    suggestions: result.suggestions
      .filter((s) => remaining.delete(s.ideaId))
      .map((s) => {
        if (s.action === "attach_material" && !targets.has(s.targetTaskId))
          return {
            ideaId: s.ideaId,
            reason: s.reason,
            action: "keep_todo" as const,
          };
        if (s.action === "promote_matter")
          return {
            ...s,
            relations: links(s.relations, s.ideaId, allowed),
            routeSteps: [...new Set(s.routeSteps)],
          };
        return s;
      }),
  };
}
export async function plan(
  { workspaceId, userId }: Scope,
  taskId: string,
  input: z.infer<typeof planInput>,
) {
  const ask = proposalClient(userId);
  const { task, studio } = await planContext(taskId, workspaceId, userId);
  const matters = context(studio, taskId);
  const { plan: p } = await ask(
    modelPlan,
    `根据证据${input.mode === "iterate" ? "复盘并设计下一轮实验" : "规划任务"}，避免重复已有子任务。返回 {plan:{summary,stage,methodology,materials,routeSteps,quantMetrics,qualCriteria,relations,discoveryNote}}。summary 一两句战略判断，stage 取 principle|materials|route|iterate|verify|precipitate，discoveryNote 可省略或写一句发现。数组依次最多5,6,3,3,3项。${fields}每条关系另加 reason 字符串。`,
    { ...input, task, matters },
  );
  const seen = new Set(task.children.map((c) => c.title.trim().toLowerCase()));
  return {
    plan: {
      ...p,
      relations: links(p.relations, taskId, new Set(matters.map((m) => m.id))),
      routeSteps: p.routeSteps.filter((title) => {
        const key = title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    },
  };
}
