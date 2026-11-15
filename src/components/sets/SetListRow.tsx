import { Check, MoreVertical } from "lucide-react";
import type { MySet, SetStats } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddToCollectionMenu } from "@/components/collections/AddToCollectionMenu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type SetRowAction = "remove" | "edit" | "cover" | "delete";

interface SetListRowProps {
  set: MySet;
  stats: SetStats | undefined;
  selected: boolean;
  isAdmin: boolean;
  onSelect(id: string): void;
  onAction(action: SetRowAction, set: MySet): void;
  onManageCollections?: () => void;
  /** What the row is called here: the whole name, or just what differs under a product heading. */
  label: string;
  /** Sits under a product heading, so it is set in from the left. */
  nested?: boolean;
}

export function SetListRow({
  set,
  stats,
  selected,
  isAdmin,
  onSelect,
  onAction,
  onManageCollections,
  label,
  nested = false,
}: SetListRowProps) {
  const percentage = stats?.percentage ?? 0;
  const complete = !!stats && stats.total > 0 && stats.owned === stats.total;

  return (
    <div
      className={cn(
        "group relative flex items-center rounded-md",
        selected ? "bg-accent text-accent-foreground" : "hover:bg-muted",
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(set.id)}
        aria-current={selected ? "true" : undefined}
        className={cn("flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 text-left", nested ? "pl-5" : "pl-2")}
      >
        <span className={cn("min-w-0 flex-1 truncate text-sm", !nested && "font-medium")}>{label}</span>
        {/* A quiet number instead of a bar: a bar under every row made the list read as stripes. */}
        {complete ? (
          <Check
            aria-label="Complete"
            className={cn("h-3.5 w-3.5 shrink-0", selected ? "text-accent-foreground" : "text-green-600")}
          />
        ) : (
          <span
            className={cn(
              "shrink-0 text-xs tabular-nums",
              selected ? "text-accent-foreground/80" : "text-muted-foreground",
            )}
          >
            {percentage}%
          </span>
        )}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${set.name}`}
          className="mr-1 shrink-0 rounded p-1 text-muted-foreground opacity-0 hover:bg-background hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreVertical className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onAction("remove", set)}>Remove from my sets</DropdownMenuItem>
          <AddToCollectionMenu setId={set.id} onNewCollection={onManageCollections} />
          {isAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onAction("edit", set)}>Edit set</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAction("cover", set)}>Change cover</DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onAction("delete", set)}
                className="text-destructive focus:text-destructive"
              >
                Delete from library
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
