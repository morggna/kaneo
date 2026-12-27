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
