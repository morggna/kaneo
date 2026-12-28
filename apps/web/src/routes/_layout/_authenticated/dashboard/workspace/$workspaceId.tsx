import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import Layout from "@/components/common/layout";
import WorkspaceArchived from "@/components/common/workspace-archived";
import useWorkspaceArchived from "@/hooks/queries/workspace/use-workspace-archived";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  const isArchived = useWorkspaceArchived(workspaceId);

  const { pathname, searchStr } = useLocation();
  if (isArchived) return <WorkspaceArchived />;

  if (
    pathname.replace(/\/$/, "") === `/dashboard/workspace/${workspaceId}` &&
    new URLSearchParams(searchStr).get("classic") !== "1"
  )
    return <Outlet />;
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}
