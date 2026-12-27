import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { cn } from "@/lib/cn";
export function Picker({
  label,
  value,
  options,
  change,
  className,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  change: (value: string) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select
      items={options}
      value={value || null}
      disabled={disabled || !options.length}
      onValueChange={(v) => {
        if (v) change(v);
      }}
    >
      <SelectTrigger
        aria-label={label}
        size="sm"
        className={cn("min-w-0 text-sm", className)}
      >
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Bar({
  value,
  className,
  muted = false,
}: {
  value: number;
  className?: string;
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block h-1.5 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full bg-linear-to-r from-teal-400 to-emerald-600 transition-all duration-300 motion-reduce:transition-none",
          muted && "from-slate-400 to-slate-500",
        )}
        style={{ width: `${value}%` }}
      />
    </span>
  );
}
