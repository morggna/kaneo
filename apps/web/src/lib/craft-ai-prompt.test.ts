import { expect, it } from "vite-plus/test";
import { craftAiPrompt } from "./craft-ai-prompt";
it.each(["plan", "review", "note"] as const)(
  "includes exact identity in %s",
  (mode) => {
    const prompt = craftAiPrompt(
      {
        id: "task42",
        title: "午餐食谱",
        number: 10,
        projectSlug: "INB",
        craft: null,
      },
      "ws3",
      mode,
    );
    for (const text of [
      "午餐食谱",
      "INB-10",
      "taskId=task42",
      "workspaceId=ws3",
      "get_task_craft",
      mode === "note" ? "list_task_comments" : "upsert_task_craft",
    ])
      expect(prompt).toContain(text);
  },
);
