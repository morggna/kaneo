import { createContext } from "react";
import type { ProjectWithTasks } from "@/types/project";
import type { useProjectSubtasks } from "@/hooks/use-project-subtasks";

import type { useSubtaskCompletion } from "./use-subtask-completion";

type Hierarchy = ReturnType<typeof useProjectSubtasks>;
export const BoardSubtasks = createContext<
  | (Pick<
      Hierarchy,
      "subtaskChildren" | "tasksById" | "toggleTaskExpanded" | "archiveFor"
    > & {
      completion: ReturnType<typeof useSubtaskCompletion>;
      expandedCardIds: Record<string, boolean>;
      columns: ProjectWithTasks["columns"];
    })
  | null
>(null);
