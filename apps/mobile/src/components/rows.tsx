import { Check } from "lucide-react-native";
import { Pressable, View } from "react-native";

import type { TaskLabel } from "@/lib/api/types";
import {
  formatDueShort,
  isOverdue,
  parseDay,
  sameDay,
  today,
} from "@/lib/format";
import { useColors } from "@/theme";

import { PriorityIcon, StatusIcon } from "./icons";
import { Txt } from "./text";
import { LabelTag, Touch } from "./ui";

/**
 * A task as a full-width row: status icon (or quick-complete check) lane,
 * title over meta (ID, project, labels), due date lane.
 * Fixed-width lanes keep icons and dates aligned down a list.
 */
export function TaskRow({
  title,
  ticket,
  project,
  labels,
  dueDate,
  status,
  statusIcon,
  priority,
  onPress,
  onQuickComplete,
  completing,
  completed,
  completeLabel,
  last,
  compact,
}: {
  title: string;
  ticket?: string;
  project?: string | null;
  labels?: TaskLabel[];
  dueDate?: string | null;
  /** Column slug; drawn with the column's default Kaneo icon. */
  status?: string;
  /** The column's own icon name, when it has one. */
  statusIcon?: string | null;
  priority?: string | null;
  onPress?: () => void;
  /** When provided, replaces the static status icon with a tappable completion check. */
  onQuickComplete?: () => void;
  completing?: boolean;
  completed?: boolean;
  completeLabel?: string;
  last?: boolean;
  /** One-line title, used inside grouped cards. */
  compact?: boolean;
}) {
  const c = useColors();
  const overdue = isOverdue(dueDate);
  const due = formatDueShort(dueDate);
  const dueToday = sameDay(parseDay(dueDate), today());
  const isDoneVisual = !!completed;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: compact ? "center" : "flex-start",
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.divider,
        opacity: isDoneVisual ? 0.55 : 1,
      }}
    >
      {onQuickComplete ? (
        <Pressable
          onPress={onQuickComplete}
          disabled={completing || completed}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 8 }}
          accessibilityRole="checkbox"
          accessibilityState={{
            checked: isDoneVisual,
            disabled: !!(completing || completed),
          }}
          accessibilityLabel={completeLabel}
          style={({ pressed }) => ({
            paddingLeft: compact ? 14 : 16,
            paddingRight: 2,
            paddingVertical: compact ? 14 : 13,
            justifyContent: "center",
            alignItems: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              borderWidth: 1.5,
              borderColor: isDoneVisual
                ? c.success
                : overdue
                  ? c.dangerBorder
                  : c.ring,
              backgroundColor: isDoneVisual ? c.success : "transparent",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isDoneVisual ? (
              <Check size={12} color="#FFFFFF" strokeWidth={2.75} />
            ) : null}
          </View>
        </Pressable>
      ) : null}

      <Touch
        onPress={onPress}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: compact ? "center" : "flex-start",
          gap: 12,
          paddingLeft: onQuickComplete ? 10 : compact ? 14 : 16,
          paddingRight: compact ? 14 : 16,
          paddingVertical: 12,
          minHeight: compact ? 54 : undefined,
        }}
      >
        {!onQuickComplete && status ? (
          <View style={{ width: 16, paddingTop: compact ? 0 : 2 }}>
            <StatusIcon status={status} icon={statusIcon} />
          </View>
        ) : null}
        <View style={{ flex: 1, gap: compact ? 2 : 4 }}>
          <Txt
            variant={compact ? "bodySm" : "body"}
            weight="medium"
            numberOfLines={compact ? 1 : 3}
            style={
              isDoneVisual ? { textDecorationLine: "line-through" } : undefined
            }
          >
            {title}
          </Txt>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              columnGap: 10,
              rowGap: 2,
            }}
          >
            {priority && priority !== "no-priority" ? (
              <PriorityIcon priority={priority} size={12} />
            ) : null}
            {ticket ? (
              <Txt variant="mono" tone="muted">
                {ticket}
              </Txt>
            ) : null}
            {project ? (
              <Txt variant="caption" tone="faint" numberOfLines={1}>
                {project}
              </Txt>
            ) : null}
            {!compact &&
              labels?.map((l) => (
                <LabelTag key={l.id} name={l.name} color={l.color} />
              ))}
          </View>
        </View>
        <View
          style={{
            width: 72,
            alignItems: "flex-end",
            paddingTop: compact ? 0 : 2,
          }}
        >
          {due ? (
            <Txt
              variant="caption"
              weight={overdue || dueToday ? "medium" : "regular"}
              color={overdue ? c.danger : dueToday ? c.ink : c.muted}
            >
              {due}
            </Txt>
          ) : null}
        </View>
      </Touch>
    </View>
  );
}

/** Group heading inside a list: "Overdue 1", "Today 2". */
export function ListGroupHeader({
  title,
  count,
  danger,
  icon,
}: {
  title: string;
  count?: number;
  danger?: boolean;
  icon?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        height: 36,
        paddingHorizontal: 16,
        backgroundColor: c.ground,
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
      }}
    >
      {icon}
      <Txt variant="meta" weight="semibold" color={danger ? c.danger : c.ink}>
        {title}
      </Txt>
      {count !== undefined ? (
        <Txt variant="caption" tone="faint">
          {count}
        </Txt>
      ) : null}
    </View>
  );
}
