import * as Haptics from "expo-haptics";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Txt } from "@/components/text";
import { Group, IconButton, Touch } from "@/components/ui";
import { dayToDate, sameDay, type Day } from "@/lib/format";
import { currentLocale } from "@/lib/i18n";
import { inset, useColors } from "@/theme";

import { formatWeekRange, type WeekSlot } from "./today-week";

/**
 * Interactive 7-day calendar strip for Home:
 * - Shows week range with `<` / `>` week stepping and a `Back to today` shortcut.
 * - Tapping any day selects it and syncs the task list + quick-create default due date.
 * - Dots indicate scheduled tasks (red dot for overdue past days).
 */
export function WeekStrip({
  week,
  selectedDay,
  isViewingToday,
  onSelectDay,
  onShiftWeek,
  onResetToday,
}: {
  week: WeekSlot[];
  selectedDay: Day;
  isViewingToday: boolean;
  onSelectDay: (day: Day) => void;
  onShiftWeek: (deltaWeeks: -1 | 1) => void;
  onResetToday: () => void;
}) {
  const { t } = useTranslation(["mobile"]);
  const c = useColors();
  const locale = currentLocale();
  const rangeLabel = formatWeekRange(week, locale);

  return (
    <View style={{ paddingHorizontal: inset, paddingBottom: 20, gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt variant="meta" weight="semibold" tone="ink2">
            {rangeLabel}
          </Txt>
          {!isViewingToday ? (
            <Touch
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onResetToday();
              }}
              hitSlop={6}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: c.fill,
              }}
            >
              <Txt variant="caption" weight="medium" tone="ink2">
                {t("mobile:home.week.backToToday")}
              </Txt>
            </Touch>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <IconButton
            size={30}
            label={t("mobile:home.week.prevWeek")}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onShiftWeek(-1);
            }}
          >
            <ChevronLeft size={16} color={c.ink2} strokeWidth={2} />
          </IconButton>
          <IconButton
            size={30}
            label={t("mobile:home.week.nextWeek")}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onShiftWeek(1);
            }}
          >
            <ChevronRight size={16} color={c.ink2} strokeWidth={2} />
          </IconButton>
        </View>
      </View>

      <Group style={{ paddingVertical: 8, paddingHorizontal: 6 }}>
        <View style={{ flexDirection: "row" }}>
          {week.map((slot) => {
            const selected = sameDay(slot.day, selectedDay);
            const weekday = new Intl.DateTimeFormat(locale, {
              weekday: "narrow",
            }).format(dayToDate(slot.day));
            const count = slot.tasks.length;
            const dotColor = selected
              ? c.onPrimary
              : slot.hasOverdue
                ? c.danger
                : c.ink2;

            return (
              <Touch
                key={slot.key}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  onSelectDay(slot.day);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={new Intl.DateTimeFormat(locale, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                }).format(dayToDate(slot.day))}
                style={{
                  flex: 1,
                  alignItems: "center",
                  paddingVertical: 8,
                  borderRadius: 10,
                  gap: 5,
                  backgroundColor: selected
                    ? c.primary
                    : slot.isToday
                      ? c.fill
                      : "transparent",
                }}
              >
                <Txt
                  variant="caption"
                  weight="medium"
                  color={
                    selected ? c.onPrimary : slot.isToday ? c.ink : c.muted
                  }
                  style={{ opacity: selected ? 0.78 : 1 }}
                >
                  {weekday}
                </Txt>
                <Txt
                  variant="bodySm"
                  weight={selected || slot.isToday ? "semibold" : "medium"}
                  color={
                    selected
                      ? c.onPrimary
                      : slot.isPast && !slot.isToday
                        ? c.muted
                        : c.ink
                  }
                >
                  {slot.day.d}
                </Txt>
                <View
                  style={{
                    height: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                  }}
                >
                  {count > 0 ? (
                    <>
                      <View
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 2.5,
                          backgroundColor: dotColor,
                        }}
                      />
                      {count > 1 ? (
                        <Txt
                          variant="caption"
                          color={dotColor}
                          style={{ fontSize: 10, lineHeight: 12 }}
                        >
                          {count > 9 ? "9+" : count}
                        </Txt>
                      ) : null}
                    </>
                  ) : null}
                </View>
              </Touch>
            );
          })}
        </View>
      </Group>
    </View>
  );
}
