import { MoreVertical } from "lucide-react";
import type { MySet, SetStats } from "@/lib/types";
import { setNameInYearGroup } from "@/lib/set-display";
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
  /** Year of the heading this row sits under; a matching leading year is dropped from the name. */
  groupYear?: number;
}

export function SetListRow({
  set,
  stats,
  selected,
  isAdmin,
  onSelect,
  onAction,
  onManageCollections,
  groupYear,
}: SetListRowProps) {
  const percentage = stats?.percentage ?? 0;
  const displayName = groupYear === undefined ? set.name : setNameInYearGroup(set, groupYear);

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
        className="min-w-0 flex-1 px-2 py-1.5 text-left"
      >
        <span className="block truncate text-sm font-medium">{displayName}</span>
        {set.insert_set_name && (
          <span className="block truncate text-xs text-muted-foreground">{set.insert_set_name}</span>
        )}
        <span className="mt-1 block h-[3px] w-full overflow-hidden rounded-full bg-secondary">
          <span className="block h-full bg-orange-500" style={{ width: `${percentage}%` }} />
        </span>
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
