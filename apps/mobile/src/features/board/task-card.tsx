import { useTranslation } from "react-i18next";
import { CalendarDays, ListTree } from "lucide-react-native";
import { View } from "react-native";

import { Avatar } from "@/components/avatar";
import { flattenSubtaskRows, type SubtaskTree } from "./subtask-tree";
import { SubtaskToggle } from "./subtask-toggle";
import { StatusIcon, PriorityIcon } from "@/components/icons";
import { Txt } from "@/components/text";
import { LabelTag, Touch } from "@/components/ui";
import type { BoardTask } from "@/lib/api/types";
import { daysOverdue, formatDate, isOverdue, ticketId } from "@/lib/format";
import { useColors } from "@/theme";

/** The web board card: mono ID, title, label dots, a meta row; overdue cards get a red ring. */
export function TaskCard({
  task,
  tree,
  expanded,
  toggle,
  openTask,
  onChildLongPress,
  projectSlug,
  isFinal = false,
  onPress,
  onLongPress,
}: {
  task: BoardTask;
  tree: SubtaskTree;
  expanded: Record<string, boolean>;
  toggle: (id: string) => void;
  openTask: (task: BoardTask) => void;
  onChildLongPress: (task: BoardTask) => void;
  projectSlug?: string;
  isFinal?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { t } = useTranslation(["mobile"]);
  const c = useColors();

  const rows = flattenSubtaskRows([task], tree, expanded);
  const root = rows[0]!;
  const overdue = !isFinal && isOverdue(task.dueDate);
  const late = overdue ? daysOverdue(task.dueDate) : 0;
  const subtasks = task.subtaskCounts?.total
    ? `${task.subtaskCounts.completed ?? 0}/${task.subtaskCounts.total}`
    : null;
  const hasMeta =
    (task.priority && task.priority !== "no-priority") ||
    task.dueDate ||
    root.childCount > 0 ||
    subtasks;
  return (
    <Touch
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={{
        gap: 10,
        padding: 14,
        borderRadius: 10,
        backgroundColor: c.card,
        borderWidth: 1,
        borderColor: overdue ? c.dangerRing : c.hairline,
        ...(overdue
          ? {
              shadowColor: c.dangerRing,
              shadowOpacity: 0.25,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 0 },
            }
          : {
              shadowColor: "#000",
              shadowOpacity: 0.04,
              shadowRadius: 1,
              shadowOffset: { width: 0, height: 1 },
            }),
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 22,
        }}
      >
        <Txt variant="mono" tone="muted">
          {ticketId(projectSlug, task.number)}
        </Txt>
        {task.assigneeName ? (
          <Avatar
            name={task.assigneeName}
            image={task.assigneeImage}
            size={22}
          />
        ) : null}
      </View>
      <Txt variant="card" color={c.ink}>
        {task.title}
      </Txt>
      {task.labels?.length ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            columnGap: 12,
            rowGap: 4,
          }}
        >
          {task.labels.map((l) => (
            <LabelTag key={l.id} name={l.name} color={l.color} />
          ))}
        </View>
      ) : null}
      {hasMeta ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            paddingTop: 2,
          }}
        >
          {task.priority && task.priority !== "no-priority" ? (
            <PriorityIcon priority={task.priority} />
          ) : null}
          {root.childCount ? (
            <SubtaskToggle
              card
              expanded={!!expanded[task.id]}
              onPress={() => toggle(task.id)}
              completed={root.completed}
              total={root.childCount}
            />
          ) : subtasks ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
            >
              <ListTree size={14} color={c.muted} strokeWidth={2} />
              <Txt variant="caption" tone="muted">
                {subtasks}
              </Txt>
            </View>
          ) : null}
          {task.dueDate ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
            >
              <CalendarDays
                size={14}
                color={overdue ? c.danger : c.muted}
                strokeWidth={2}
              />
              <Txt
                variant="caption"
                weight={overdue ? "medium" : "regular"}
                color={overdue ? c.danger : c.muted}
              >
                {overdue
                  ? t("mobile:board.dueDateOverdue", {
                      date: formatDate(task.dueDate),
                      count: late,
                    })
                  : formatDate(task.dueDate)}
              </Txt>
            </View>
          ) : null}
        </View>
      ) : null}
      {rows.slice(1).map(({ task: child, depth, childCount, completed }) => {
        const lane = tree.lanesByStatus.get(child.status);
        return (
          <View
            key={child.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingLeft: Math.min(depth - 1, 4) * 12,
            }}
          >
            {childCount ? (
              <SubtaskToggle
                expanded={!!expanded[child.id]}
                onPress={() => toggle(child.id)}
                completed={completed}
                total={childCount}
              />
            ) : null}
            <Touch
              onPress={() => openTask(child)}
              onLongPress={() => onChildLongPress(child)}
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                minHeight: 34,
              }}
            >
              <StatusIcon
                status={child.status}
                icon={lane?.icon}
                isFinal={lane?.isFinal}
                size={14}
              />
              <Txt
                variant="bodySm"
                numberOfLines={2}
                tone={lane?.isFinal ? "muted" : "ink"}
                style={{
                  flex: 1,
                  textDecorationLine: lane?.isFinal ? "line-through" : "none",
                }}
              >
                {child.title}
              </Txt>
            </Touch>
          </View>
        );
      })}
    </Touch>
  );
}
