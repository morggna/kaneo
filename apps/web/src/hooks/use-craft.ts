import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTaskCraft, getWorkspaceCraft, saveCraft } from "@/fetchers/craft";
import queryClient from "@/query-client";
export function useGetWorkspaceCraft(workspaceId = "", live = false) {
  return useQuery(
    {
      queryKey: ["workspace-craft", workspaceId],
      queryFn: () => getWorkspaceCraft(workspaceId),
      enabled: !!workspaceId,
      staleTime: 15000,
      refetchInterval: live ? 30000 : false,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
    },
    queryClient,
  );
}
export function useTaskCraft(taskId: string) {
  return useQuery({
    queryKey: ["task-craft", taskId],
    queryFn: () => getTaskCraft(taskId),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    staleTime: 0,
    refetchInterval: 30000,
  });
}
export function useSaveCraft(workspaceId: string, taskId?: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: saveCraft,
    scope: { id: `craft:${taskId ?? workspaceId}` },
    onSuccess: async (saved) => {
      const queryKey = ["task-craft", saved.taskId];
      await cache.cancelQueries({ queryKey });
      cache.setQueryData(
        queryKey,
        (old?: Awaited<ReturnType<typeof getTaskCraft>>) => ({
          aiEnabled: old?.aiEnabled ?? false,
          ...saved,
          exists: true,
        }),
      );
      await cache.invalidateQueries({
        queryKey: ["workspace-craft", workspaceId],
      });
    },
  });
}
