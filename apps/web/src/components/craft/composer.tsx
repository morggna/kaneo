import { useState } from "react";
import { useTranslation } from "react-i18next";
import { action, field } from "./model";
export function Composer({
  label,
  max,
  onAdd,
  disabled,
}: {
  label: string;
  max: number;
  onAdd: (value: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [text, set] = useState("");
  function add() {
    if (!disabled && text.trim()) {
      onAdd(text.trim());
      set("");
    }
  }
  return (
    <div className="flex gap-2">
      <input
        className={`${field} flex-1`}
        aria-label={label}
        placeholder={disabled ? t("tasks:craft.limit") : label}
        disabled={disabled}
        maxLength={max}
        value={text}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            add();
          }
        }}
      />
      <button
        type="button"
        className={action}
        onClick={add}
        disabled={disabled || !text.trim()}
      >
        {t("tasks:craft.add")}
      </button>
    </div>
  );
}
