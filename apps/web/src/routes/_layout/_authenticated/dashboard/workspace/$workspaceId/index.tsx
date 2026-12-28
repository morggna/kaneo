import { CardDeckApp } from "@/components/deck/card-deck-app";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { isSameDay } from "date-fns";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { TrialExpiredCallout } from "@/components/billing/trial-expired-callout";
import WorkspaceLayout from "@/components/common/workspace-layout";
import { ActiveMatters } from "@/components/home/active-matters";
import { QuickCapture } from "@/components/craft/quick-capture";
import { ActivityFeed } from "@/components/home/activity-feed";
import { toLocalDateKey } from "@/components/home/build-week";
import { getDayPart } from "@/components/home/day-part";
import { HomeProjects } from "@/components/home/home-projects";
import { UpNext } from "@/components/home/up-next";
import { WeekStrip } from "@/components/home/week-strip";
import PageTitle from "@/components/page-title";
import useAuth from "@/components/providers/auth-provider/hooks/use-auth";
import CreateProjectModal from "@/components/shared/modals/create-project-modal";
import CreateTaskModal from "@/components/shared/modals/create-task-modal";
import { Button } from "@/components/ui/button";
import { useQuickCompleteTask } from "@/hooks/mutations/task/use-quick-complete-task";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import useGetAssignedTasks from "@/hooks/queries/task/use-get-assigned-tasks";
import { useLocalDay } from "@/hooks/use-local-day";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/",
)({
  component: RouteComponent,
});

function parseLocalDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function RouteComponent() {
  const { workspaceId } = Route.useParams();
  const { t } = useTranslation();
  const search = useLocation({ select: (location) => location.searchStr });
  if (new URLSearchParams(search).get("classic") === "1")
    return <ClassicHome />;
  return (
    <>
      <PageTitle title={t("tasks:deck.cards")} />
      <CardDeckApp key={workspaceId} workspaceId={workspaceId} />
    </>
  );
}
function ClassicHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const day = useLocalDay();
  const today = useMemo(() => new Date(day), [day]);
  const { workspaceId } = Route.useParams();
  const {
    data: assigned,
    isLoading,
    isError,
  } = useGetAssignedTasks(workspaceId, false, true);
  const { data: projects } = useGetProjects({ workspaceId }, true);
  const { canCreateTasks, canCreateProjects, canUpdateTasks } =
    useWorkspacePermission();
  const { completeTask, completingTaskIds } = useQuickCompleteTask(
    assigned?.tasks,
  );
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [showActivity, setShowActivity] = useState(false);

  const selectedDate = useMemo(
    () => (selectedDateKey ? parseLocalDateKey(selectedDateKey) : today),
    [selectedDateKey, today],
  );

  const handleSelectDate = useCallback(
    (date: Date) => {
      if (isSameDay(date, today)) {
        setSelectedDateKey(null);
      } else {
        setSelectedDateKey(toLocalDateKey(date));
      }
    },
    [today],
  );

  const handleResetToToday = useCallback(() => {
    setSelectedDateKey(null);
  }, []);

  const mattersFirst =
    selectedDateKey === null &&
    !assigned?.tasks.some(({ dueDate }) => {
      if (!dueDate) return false;
      const due = new Date(dueDate);
      return isSameDay(due, selectedDate) || due < today;
    });
  const isTruncated = Boolean(
    assigned && assigned.total > assigned.tasks.length,
  );
  const needsProjectFirst = projects?.length === 0 && canCreateProjects();
  const openCreateProject = canCreateProjects()
    ? () => setIsCreateProjectOpen(true)
    : undefined;
  const defaultProjectId = useMemo(
    () =>
      projects?.find(
        (project) =>
          project.slug.toLowerCase() === "inb" ||
          project.name.toLowerCase() === "inbox",
      )?.id ?? projects?.[0]?.id,
    [projects],
  );

  const greetings = {
    morning: t("workspace:home.greeting.morning"),
    afternoon: t("workspace:home.greeting.afternoon"),
    evening: t("workspace:home.greeting.evening"),
  };

  return (
    <>
      <PageTitle title={t("workspace:home.pageTitle")} />
      <WorkspaceLayout title={t("workspace:home.pageTitle")}>
        <div className="h-full overflow-y-auto">
          <TrialExpiredCallout workspaceId={workspaceId} className="m-4" />
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-9 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
            <header className="flex items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <p className="font-medium text-[13px] text-muted-foreground">
                  {formatDate(today, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
                <h1 className="font-semibold text-3xl text-foreground tracking-tight">
                  {greetings[getDayPart()]}
                </h1>
              </div>
              {canCreateTasks() && (
                <Button
                  size="sm"
                  onClick={() =>
                    needsProjectFirst
                      ? setIsCreateProjectOpen(true)
                      : setIsCreateTaskOpen(true)
                  }
                >
                  <Plus />
                  {t("workspace:home.newTask")}
                </Button>
              )}
            </header>

            <QuickCapture workspaceId={workspaceId} />
            {mattersFirst && <ActiveMatters workspaceId={workspaceId} />}
            <WeekStrip
              tasks={assigned?.tasks ?? []}
              workspaceId={workspaceId}
              selectedDate={selectedDate}
              onSelectDate={handleSelectDate}
              onResetToToday={handleResetToToday}
            />

            {isTruncated && assigned && (
              <p className="text-muted-foreground text-xs">
                {t("workspace:home.week.truncated", {
                  shown: assigned.tasks.length,
                  total: assigned.total,
                })}
              </p>
            )}

            <div className="flex min-w-0 flex-col gap-9">
              <UpNext
                tasks={assigned?.tasks}
                total={assigned?.total ?? 0}
                isLoading={isLoading}
                isError={isError}
                workspaceId={workspaceId}
                selectedDate={selectedDate}
                isTruncated={isTruncated}
                onResetToToday={handleResetToToday}
                onCompleteTask={canUpdateTasks() ? completeTask : undefined}
                completingTaskIds={completingTaskIds}
              />

              {!mattersFirst && <ActiveMatters workspaceId={workspaceId} />}
              <HomeProjects
                workspaceId={workspaceId}
                onCreateProject={openCreateProject}
              />

              <section className="border-border/70 border-t pt-4">
                <button
                  type="button"
                  aria-expanded={showActivity}
                  onClick={() => setShowActivity((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-md py-1 text-left text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    {t("workspace:home.activity.recentToggle", {
                      defaultValue: "最近动态",
                    })}
                  </span>
                  {showActivity ? (
                    <ChevronDown className="size-4 shrink-0" />
                  ) : (
                    <ChevronRight className="size-4 shrink-0" />
                  )}
                </button>
                {showActivity && (
                  <div className="mt-2">
                    <ActivityFeed workspaceId={workspaceId} hideHeader />
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </WorkspaceLayout>

      <CreateTaskModal
        open={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        defaultAssigneeId={user?.id}
        defaultProjectId={defaultProjectId}
      />
      <CreateProjectModal
        open={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
      />
    </>
  );
}
