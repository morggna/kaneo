import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";
export async function getWorkspaceCraft(workspaceId: string) {
  const response = await client.craft.workspace[":workspaceId"].$get({
    param: { workspaceId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
export async function getTaskCraft(taskId: string) {
  const response = await client.craft.task[":taskId"].$get({
    param: { taskId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
export type Overview = Awaited<ReturnType<typeof getWorkspaceCraft>>;
export type Item = Overview["items"][number];
export type Craft = NonNullable<Item["craft"]>;
export async function fetchCraftSynthesize(
  workspaceId: string,
  input: {
    locale: string;
    instruction?: string;
    currentClusters?: {
      id: string;
      title: string;
      bucket: "focus" | "later" | "drop";
      itemIds: string[];
      existingMatterId?: string;
      why: string;
    }[];
  },
  signal?: AbortSignal,
) {
  const response = await client.craft.ai.synthesize[":workspaceId"].$post(
    { param: { workspaceId }, json: input },
    { init: { signal } },
  );
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
export type Synthesis = Awaited<ReturnType<typeof fetchCraftSynthesize>>;
export async function planTask(
  taskId: string,
  mode: "iterate" | "plan",
  locale: string,
  focus: string,
) {
  const response = await client.craft.ai.plan[":taskId"].$post({
    param: { taskId },
    json: { mode, locale, focus },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return (await response.json()).plan;
}
export async function triageIdeas(
  workspaceId: string,
  ideaIds: string[],
  locale: string,
  signal?: AbortSignal,
) {
  const response = await client.craft.ai.triage[":workspaceId"].$post(
    {
      param: { workspaceId },
      json: { ideaIds, locale },
    },
    { init: { signal } },
  );
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
export async function resetIdea(taskId: string) {
  const response = await client.craft.task[":taskId"].$delete({
    param: { taskId },
    query: { onlyEmptyIdea: "true" },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
}
export type Plan = Awaited<ReturnType<typeof planTask>>;
export type Triage = Awaited<ReturnType<typeof triageIdeas>>;
export type Promotion = Extract<
  Triage["suggestions"][number],
  { action: "promote_matter" }
>;
export async function saveCraft({
  taskId,
  craft,
}: {
  taskId: string;
  craft: Partial<Craft>;
}) {
  const response = await client.craft.task[":taskId"].$put({
    param: { taskId },
    json: craft,
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
