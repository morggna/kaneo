import { ChevronRight, ListTree } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Txt } from "@/components/text";
import { Touch } from "@/components/ui";
import { useColors } from "@/theme";

export function SubtaskToggle({
  expanded,
  onPress,
  completed,
  total,
  card = false,
}: {
  expanded: boolean;
  onPress: () => void;
  completed: number;
  total: number;
  card?: boolean;
}) {
  const c = useColors();
  const { t } = useTranslation(["mobile"]);
  return (
    <Touch
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={
        t("mobile:taskDetail.subtasks.title") + ` ${completed}/${total}`
      }
      onPress={onPress}
      hitSlop={4}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: 4,
        minHeight: 30,
        borderRadius: 6,
        backgroundColor: c.fill,
      }}
    >
      {card ? <ListTree size={14} color={c.muted} /> : null}
      <ChevronRight
        size={14}
        color={c.muted}
        style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}
      />
      <Txt variant="caption" tone="muted">
        {completed}/{total}
      </Txt>
    </Touch>
  );
}
