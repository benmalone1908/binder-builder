import { cn } from "@/lib/utils";
import { CARD_STATUSES, STATUS_CLASSES, STATUS_LABELS, type CardStatus } from "@/lib/status";

interface StatusButtonsProps {
  value: CardStatus;
  onChange(next: CardStatus): void;
  size?: "sm" | "md";
  disabled?: boolean;
}

export function StatusButtons({ value, onChange, size = "md", disabled }: StatusButtonsProps) {
  return (
    <div className="inline-flex items-center gap-1">
      {CARD_STATUSES.map((status) => {
        const active = status === value;
        return (
          <button
            key={status}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => {
              if (!active) onChange(status);
            }}
            className={cn(
              "inline-flex items-center justify-center rounded-md border font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-sm",
              active ? STATUS_CLASSES[status].active : STATUS_CLASSES[status].idle,
            )}
          >
            {STATUS_LABELS[status]}
          </button>
        );
      })}
    </div>
  );
}
