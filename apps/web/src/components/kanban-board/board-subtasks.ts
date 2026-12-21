import { createContext } from "react";
import type { ProjectWithTasks } from "@/types/project";
import type { useProjectSubtasks } from "@/hooks/use-project-subtasks";

type Hierarchy = ReturnType<typeof useProjectSubtasks>;
export const BoardSubtasks = createContext<
  | (Pick<
      Hierarchy,
      "subtaskChildren" | "tasksById" | "toggleTaskExpanded" | "archiveFor"
    > & {
      expandedCardIds: Record<string, boolean>;
      columns: ProjectWithTasks["columns"];
    })
  | null
>(null);
