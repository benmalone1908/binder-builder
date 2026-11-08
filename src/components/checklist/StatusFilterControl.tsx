import { cn } from "@/lib/utils";
import type { ChecklistStats } from "@/lib/checklist";
import { STATUS_FILTERS, STATUS_FILTER_LABELS, type StatusFilter } from "@/lib/status";

interface StatusFilterControlProps {
  value: StatusFilter;
  onChange(v: StatusFilter): void;
  counts: ChecklistStats;
}

const COUNT_KEY = { need: "need", pending: "pending", owned: "owned", all: "total" } as const;

export function StatusFilterControl({ value, onChange, counts }: StatusFilterControlProps) {
  return (
    <div role="group" aria-label="Filter by status" className="inline-flex rounded-md border border-border bg-background p-0.5">
      {STATUS_FILTERS.map((filter) => {
        const selected = filter === value;
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(filter)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-medium transition-colors",
              selected ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60",
            )}
          >
            {STATUS_FILTER_LABELS[filter]}
            <span className="text-xs text-muted-foreground">{counts[COUNT_KEY[filter]]}</span>
          </button>
        );
      })}
    </div>
  );
}
