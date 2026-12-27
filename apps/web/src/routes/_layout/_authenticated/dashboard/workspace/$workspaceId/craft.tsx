import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import WorkspaceLayout from "@/components/common/workspace-layout";
import PageTitle from "@/components/page-title";
import { Studio } from "@/components/craft/studio";
export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/craft",
)({ component: CraftRoute });
function CraftRoute() {
  const { workspaceId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <WorkspaceLayout title={t("tasks:craft.title")}>
      <PageTitle title={t("tasks:craft.title")} />
      <div className="h-full overflow-y-auto">
        <Studio key={workspaceId} workspaceId={workspaceId} />
      </div>
    </WorkspaceLayout>
  );
}
