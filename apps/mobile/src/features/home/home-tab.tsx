import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronDown, Plus, Search } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { ProjectIcon } from "@/components/icons";
import { TaskRow } from "@/components/rows";
import { EmptyState, ErrorState, Loading, Scroll } from "@/components/screen";
import { Txt } from "@/components/text";
import { useToast } from "@/components/toast";
import {
  Group,
  IconButton,
  ProgressBar,
  Section,
  Touch,
} from "@/components/ui";
import { userMessage } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import type { AssignedTask, Project, Workspace } from "@/lib/api/types";
import {
  addDays,
  dayToDate,
  formatDate,
  formatLongDate,
  greeting,
  sameDay,
  ticketId,
  today,
  toIsoDay,
  type Day,
} from "@/lib/format";
import { useMe } from "@/lib/hooks";
import { currentLocale } from "@/lib/i18n";
import { qk } from "@/lib/query";
import { inset, useColors } from "@/theme";

import { NewProjectSheet } from "./new-project-sheet";
import {
  buildMobileWeek,
  filterTasksForDay,
  pickDefaultInboxProject,
} from "./today-week";
import { useQuickComplete } from "./use-quick-complete";
import { WeekStrip } from "./week-strip";

export function WorkspaceHeader({
  workspace,
  onSwitch,
}: {
  workspace: Workspace;
  onSwitch: () => void;
}) {
  const { t } = useTranslation(["mobile"]);
  const c = useColors();
  const me = useMe();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        height: 44,
        paddingHorizontal: inset,
      }}
    >
      <Touch
        onPress={onSwitch}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingVertical: 8,
          flexShrink: 1,
        }}
        accessibilityLabel={t("mobile:home.switchWorkspace")}
      >
        <Txt
          variant="body"
          weight="medium"
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {workspace.name}
        </Txt>
        <ChevronDown size={14} color={c.faint} strokeWidth={2} />
      </Touch>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <IconButton
          label={t("mobile:home.search")}
          onPress={() =>
            router.push({
              pathname: "/search",
              params: { workspaceId: workspace.id },
            })
          }
        >
          <Search size={18} color={c.ink2} strokeWidth={2} />
        </IconButton>
        <Touch
          onPress={() => router.push("/account")}
          accessibilityLabel={t("mobile:home.account")}
          hitSlop={6}
        >
          <Avatar name={me.data?.name} image={me.data?.image} size={30} />
        </Touch>
      </View>
    </View>
  );
}

function ProjectRow({
  project,
  last,
  onPress,
}: {
  project: Project;
  last?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation(["mobile"]);
  const c = useColors();
  const pct = Math.round(project.statistics?.completionPercentage ?? 0);
  const total = Math.round(project.statistics?.totalTasks ?? 0);
  const done = Math.round((pct / 100) * total);
  const due = project.statistics?.dueDate;
  const archived = !!project.archivedAt;
  return (
    <Touch
      onPress={onPress}
      style={{
        padding: 14,
        gap: 10,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.divider,
        opacity: archived ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <ProjectIcon name={project.icon} color={c.ink2} />
        <Txt
          variant="body"
          weight="medium"
          style={{ flex: 1 }}
          numberOfLines={1}
        >
          {project.name}
        </Txt>
        <Txt variant="caption" tone="muted">
          {archived
            ? t("mobile:home.archived")
            : due
              ? t("mobile:home.due", { date: formatDate(due) })
              : total
                ? t("mobile:home.progress", { done, total })
                : t("mobile:home.noTasks")}
        </Txt>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingLeft: 28,
        }}
      >
        <ProgressBar value={pct} />
        <Txt
          variant="mono"
          tone="muted"
          style={{ width: 34, textAlign: "right" }}
        >
          {new Intl.NumberFormat(currentLocale(), { style: "percent" }).format(
            pct / 100,
          )}
        </Txt>
      </View>
    </Touch>
  );
}

export function HomeTabView({
  workspace,
  onSwitch,
  onViewAllTasks,
}: {
  workspace: Workspace;
  onSwitch: () => void;
  onViewAllTasks: () => void;
}) {
  const { t } = useTranslation(["mobile"]);
  const c = useColors();
  const me = useMe();
  const toast = useToast();
  const quickComplete = useQuickComplete();

  const [nowDay, setNowDay] = useState<Day>(() => today());
  const [selectedDay, setSelectedDay] = useState<Day>(() => today());
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const resumeQuickCreateRef = useRef(false);

  // Keep "today" fresh both on foreground resume and while active across local midnight.
  useEffect(() => {
    const syncToday = () => {
      const fresh = today();
      setNowDay((prevNow) => {
        if (sameDay(prevNow, fresh)) return prevNow;
        setSelectedDay((prevSel) =>
          sameDay(prevSel, prevNow) ? fresh : prevSel,
        );
        return fresh;
      });
    };

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") syncToday();
    });

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
    );
    const msUntilMidnight = Math.max(
      1000,
      nextMidnight.getTime() - now.getTime(),
    );
    const midnightTimer = setTimeout(syncToday, msUntilMidnight);

    return () => {
      sub.remove();
      clearTimeout(midnightTimer);
    };
  }, [nowDay]);

  const projects = useQuery({
    queryKey: qk.projects(workspace.id, showArchived),
    queryFn: () => api.projects(workspace.id, showArchived),
  });
  const assigned = useQuery({
    queryKey: qk.assigned(workspace.id),
    queryFn: () => api.assignedTasks(workspace.id, true),
  });

  const allTasks = assigned.data?.tasks ?? [];
  const totalTasks = assigned.data?.total ?? allTasks.length;
  const isTruncated = totalTasks > allTasks.length;

  const isViewingToday = sameDay(selectedDay, nowDay);
  const week = buildMobileWeek(allTasks, selectedDay, nowDay, 1);
  const { overdue, dayTasks } = filterTasksForDay(
    allTasks,
    selectedDay,
    nowDay,
  );

  const sorted = [...(projects.data ?? [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );
  const defaultProject = pickDefaultInboxProject(projects.data ?? []);
  const refreshing = projects.isRefetching || assigned.isRefetching;

  const openNewTask = (projectId: string) => {
    router.push({
      pathname: "/task/new",
      params: {
        projectId,
        workspaceId: workspace.id,
        dueDate: toIsoDay(selectedDay),
        ...(me.data?.id ? { assigneeId: me.data.id } : {}),
      },
    });
  };

  const openQuickCreate = () => {
    if (projects.isLoading) return;
    if (projects.error && !projects.data) {
      toast.show(userMessage(projects.error), "error");
      void projects.refetch();
      return;
    }
    if (!defaultProject) {
      resumeQuickCreateRef.current = true;
      setCreating(true);
      return;
    }
    openNewTask(defaultProject.id);
  };

  const selectedDayTitle = isViewingToday
    ? t("mobile:home.todaySection", { count: dayTasks.length })
    : new Intl.DateTimeFormat(currentLocale(), {
        month: "short",
        day: "numeric",
        weekday: "short",
      }).format(dayToDate(selectedDay));

  const renderTaskRow = (task: AssignedTask, last: boolean) => (
    <TaskRow
      key={task.id}
      compact
      title={task.title}
      ticket={ticketId(task.projectSlug, task.number)}
      project={task.projectName}
      dueDate={task.dueDate}
      status={task.status}
      statusIcon={task.statusIcon}
      priority={task.priority}
      last={last}
      onQuickComplete={
        task.doneStatus ? () => void quickComplete.complete(task) : undefined
      }
      completing={quickComplete.isCompleting(task.id)}
      completed={quickComplete.isCompleted(task.id)}
      completeLabel={t("mobile:quickComplete.action", { title: task.title })}
      onPress={() =>
        router.push({
          pathname: "/task/[taskId]",
          params: { taskId: task.id },
        })
      }
    />
  );

  return (
    <Scroll
      refreshing={refreshing}
      onRefresh={() => {
        const fresh = today();
        if (!sameDay(nowDay, fresh)) {
          if (sameDay(selectedDay, nowDay)) setSelectedDay(fresh);
          setNowDay(fresh);
        }
        void projects.refetch();
        void assigned.refetch();
      }}
      bottomPadding={24}
    >
      <WorkspaceHeader workspace={workspace} onSwitch={onSwitch} />
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          justifyContent: "space-between",
          paddingHorizontal: inset,
          paddingTop: 8,
          paddingBottom: 16,
          gap: 12,
        }}
      >
        <View style={{ gap: 4, flexShrink: 1 }}>
          <Txt variant="meta" tone="muted">
            {formatLongDate(dayToDate(nowDay))}
          </Txt>
          <Txt variant="title">{greeting()}</Txt>
        </View>
        <Touch
          onPress={openQuickCreate}
          disabled={projects.isLoading}
          accessibilityLabel={t("mobile:home.newTask")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            height: 34,
            paddingHorizontal: 12,
            borderRadius: 10,
            backgroundColor: c.primary,
            opacity: projects.isLoading ? 0.5 : 1,
          }}
        >
          <Plus size={15} color={c.onPrimary} strokeWidth={2.4} />
          <Txt variant="meta" weight="semibold" color={c.onPrimary}>
            {t("mobile:home.newTask")}
          </Txt>
        </Touch>
      </View>

      <WeekStrip
        week={week}
        selectedDay={selectedDay}
        isViewingToday={isViewingToday}
        onSelectDay={setSelectedDay}
        onShiftWeek={(delta) =>
          setSelectedDay((prev) => addDays(prev, delta * 7))
        }
        onResetToday={() => setSelectedDay(nowDay)}
      />

      {isViewingToday && overdue.length > 0 ? (
        <Section
          title={t("mobile:home.overdueSection", { count: overdue.length })}
          style={{ paddingBottom: 16 }}
        >
          <Group style={{ borderColor: c.dangerBorder }}>
            <View
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                backgroundColor: c.dangerSoft,
                borderBottomWidth: 1,
                borderBottomColor: c.dangerBorder,
              }}
            >
              <Txt variant="caption" weight="semibold" color={c.danger}>
                {t("mobile:home.overdueBanner", { count: overdue.length })}
              </Txt>
            </View>
            {overdue.map((task, i) =>
              renderTaskRow(task, i === overdue.length - 1),
            )}
          </Group>
        </Section>
      ) : null}

      <Section
        title={selectedDayTitle}
        style={{ paddingBottom: 24 }}
        aside={
          <Touch onPress={onViewAllTasks} hitSlop={8}>
            <Txt variant="meta" weight="medium" tone="muted">
              {t("mobile:home.viewAll")}
            </Txt>
          </Touch>
        }
      >
        {assigned.isLoading ? (
          <Loading />
        ) : assigned.error ? (
          <ErrorState
            message={userMessage(assigned.error)}
            onRetry={() => void assigned.refetch()}
          />
        ) : dayTasks.length > 0 ? (
          <Group>
            {dayTasks.map((task, i) =>
              renderTaskRow(task, i === dayTasks.length - 1),
            )}
          </Group>
        ) : (
          <Group>
            <View style={{ padding: 16, gap: 4 }}>
              <Txt variant="bodySm" tone="muted">
                {isTruncated
                  ? t("mobile:home.emptyDayTruncated", {
                      shown: allTasks.length,
                      total: totalTasks,
                    })
                  : isViewingToday
                    ? t("mobile:home.emptyToday")
                    : t("mobile:home.emptyDay")}
              </Txt>
            </View>
          </Group>
        )}
      </Section>

      <Section
        title={t("mobile:home.projects")}
        aside={
          <IconButton
            label={t("mobile:home.newProject")}
            size={28}
            onPress={() => setCreating(true)}
          >
            <Plus size={18} color={c.muted} strokeWidth={2} />
          </IconButton>
        }
      >
        {projects.isLoading ? (
          <Loading />
        ) : projects.error ? (
          <ErrorState
            message={userMessage(projects.error)}
            onRetry={() => void projects.refetch()}
          />
        ) : sorted.length === 0 ? (
          <Group>
            <EmptyState
              title={t("mobile:home.empty.title")}
              message={t("mobile:home.empty.message")}
              action={{
                label: t("mobile:home.newProject"),
                onPress: () => setCreating(true),
              }}
            />
          </Group>
        ) : (
          <Group>
            {sorted.map((p, i) => (
              <ProjectRow
                key={p.id}
                project={p}
                last={i === sorted.length - 1}
                onPress={() =>
                  router.push({
                    pathname: "/board/[projectId]",
                    params: { projectId: p.id, workspaceId: workspace.id },
                  })
                }
              />
            ))}
          </Group>
        )}
        <Touch
          onPress={() => setShowArchived((v) => !v)}
          style={{ alignSelf: "center", padding: 10 }}
        >
          <Txt variant="meta" weight="medium" tone="muted">
            {showArchived
              ? t("mobile:home.hideArchived")
              : t("mobile:home.showArchived")}
          </Txt>
        </Touch>
      </Section>

      <NewProjectSheet
        visible={creating}
        onClose={() => {
          resumeQuickCreateRef.current = false;
          setCreating(false);
        }}
        workspaceId={workspace.id}
        onCreated={(p) => {
          if (resumeQuickCreateRef.current) {
            resumeQuickCreateRef.current = false;
            openNewTask(p.id);
            return;
          }
          router.push({
            pathname: "/board/[projectId]",
            params: { projectId: p.id, workspaceId: workspace.id },
          });
        }}
      />
    </Scroll>
  );
}
