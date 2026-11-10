import { SET_TYPE_LABELS } from "@/lib/set-types";
import { cn } from "@/lib/utils";

// Marks the base set among same-named inserts without spending a second line on it.
export function BaseSetTag({ selected = false }: { selected?: boolean }) {
  return (
    <span
      title="Base set"
      className={cn(
        "shrink-0 rounded border px-1 text-[10px] font-medium uppercase leading-4 tracking-wide",
        selected ? "border-accent-foreground/50 text-accent-foreground" : "border-border text-muted-foreground",
      )}
    >
      {SET_TYPE_LABELS.base}
    </span>
  );
}
