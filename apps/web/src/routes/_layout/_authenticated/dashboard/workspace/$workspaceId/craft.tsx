import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import WorkspaceLayout from "@/components/common/workspace-layout";
import PageTitle from "@/components/page-title";
import { Studio } from "@/components/craft/studio";
export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/craft",
)({
  validateSearch: (
    s: Record<string, unknown>,
  ): { view?: "ideas" | "map" | "library" } => ({
    view: s.view === "library" || s.view === "map" ? s.view : "ideas",
  }),
  component: CraftRoute,
});
function CraftRoute() {
  const { workspaceId } = Route.useParams();
  const { t } = useTranslation();
  const { view = "ideas" } = Route.useSearch();
  const title = t(
    view === "ideas"
      ? "tasks:craft.ideas"
      : view === "library"
        ? "tasks:craft.archive"
        : "tasks:craft.graph",
  );
  return (
    <WorkspaceLayout title={title}>
      <PageTitle title={title} />
      <div className="h-full overflow-y-auto">
        <Studio
          key={workspaceId + view}
          view={view}
          workspaceId={workspaceId}
        />
      </div>
    </WorkspaceLayout>
  );
}
