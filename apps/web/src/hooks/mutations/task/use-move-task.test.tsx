import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { useMoveTask } from "./use-move-task";

const success = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: { success } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count: number }) => `${key}:${options?.count}`,
  }),
}));
vi.mock("@/fetchers/task/move-task", () => ({
  default: async () => ({
    sourceProjectId: "src",
    destinationProjectId: "dst",
    movedSubtaskCount: 2,
  }),
}));

it("refreshes both projects, personal work, and descendant detail caches after moving a tree", async () => {
  const client = new QueryClient();
  const keys = [
    ["tasks", "src"],
    ["tasks", "dst"],
    ["task-relations", "project", "src"],
    ["task-relations", "project", "dst"],
    ["assigned-tasks", "w"],
    ["task", "grandchild"],
    ["external-links", "child"],
    ["activities", "child"],
  ];
  for (const key of keys) client.setQueryData(key, []);
  const { result, unmount } = renderHook(useMoveTask, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await act(async () => {
    await result.current.mutateAsync({
      taskId: "parent",
      destinationProjectId: "dst",
      includeSubtasks: true,
    });
  });
  for (const key of keys)
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  expect(success).toHaveBeenCalledWith(
    "tasks:move.withSubtasks:2",
    expect.anything(),
  );
  unmount();
  client.clear();
});
