import { ChevronDown, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChecklistStats } from "@/lib/checklist";
import { CARD_STATUSES, STATUS_LABELS, type CardStatus, type StatusFilter } from "@/lib/status";
import { StatusFilterControl } from "./StatusFilterControl";

interface ChecklistToolbarProps {
  search: string;
  onSearchChange(v: string): void;
  statusFilter: StatusFilter;
  onStatusFilterChange(v: StatusFilter): void;
  stats: ChecklistStats;
  selectedCount: number;
  onClearSelection(): void;
  onMarkSelected(s: CardStatus): void;
  isAdmin: boolean;
  isMultiYear: boolean;
  isRainbow: boolean;
  readOnly: boolean;
  onExport(): void;
  onBulkPaste(): void;
  onMarkAllShown(s: CardStatus): void;
  onAddCard?(): void;
  onImport?(): void;
  onAddParallel?(): void;
  onChangeYear?(): void;
  onDeleteSelected?(): void;
  onExpandAll?(): void;
  onCollapseAll?(): void;
}

export function ChecklistToolbar({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  stats,
  selectedCount,
  onClearSelection,
  onMarkSelected,
  isAdmin,
  isMultiYear,
  isRainbow,
  readOnly,
  onExport,
  onBulkPaste,
  onMarkAllShown,
  onAddCard,
  onImport,
  onAddParallel,
  onChangeYear,
  onDeleteSelected,
  onExpandAll,
  onCollapseAll,
}: ChecklistToolbarProps) {
  const showAdminActions = isAdmin && (onAddCard || onImport || (isRainbow && onAddParallel));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-56">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search cards"
          placeholder="Search..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-8 pl-8 pr-2 text-sm"
        />
      </div>

      <StatusFilterControl value={statusFilter} onChange={onStatusFilterChange} counts={stats} />

      {isMultiYear && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onExpandAll}>
            Expand all
          </Button>
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onCollapseAll}>
            Collapse all
          </Button>
        </div>
      )}

      <div className="ml-auto flex items-center gap-1">
        {!readOnly && selectedCount > 0 && (
          <>
            <span className="text-xs font-medium text-muted-foreground">{selectedCount} selected</span>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Clear selection"
              onClick={onClearSelection}
              className="h-7 px-2"
            >
              <X className="h-3 w-3" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                  Selected
                  <ChevronDown className="h-3 w-3 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {CARD_STATUSES.map((s) => (
                  <DropdownMenuItem key={s} className="text-xs" onSelect={() => onMarkSelected(s)}>
                    Mark {STATUS_LABELS[s]}
                  </DropdownMenuItem>
                ))}
                {isAdmin && ((isMultiYear && onChangeYear) || onDeleteSelected) && <DropdownMenuSeparator />}
                {isAdmin && isMultiYear && onChangeYear && (
                  <DropdownMenuItem className="text-xs" onSelect={onChangeYear}>
                    Change year
                  </DropdownMenuItem>
                )}
                {isAdmin && onDeleteSelected && (
                  <DropdownMenuItem
                    className="text-xs text-destructive focus:text-destructive"
                    onSelect={onDeleteSelected}
                  >
                    Delete selected
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}

        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                Actions
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem className="text-xs" disabled={stats.total === 0} onSelect={onExport}>
                Export CSV
              </DropdownMenuItem>
              {/* Every parallel in a rainbow shares one card number, so pasted numbers can't target them. */}
              {!isRainbow && (
                <DropdownMenuItem className="text-xs" onSelect={onBulkPaste}>
                  Bulk status by card numbers
                </DropdownMenuItem>
              )}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="text-xs">Mark all shown as</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {CARD_STATUSES.map((s) => (
                    <DropdownMenuItem key={s} className="text-xs" onSelect={() => onMarkAllShown(s)}>
                      {STATUS_LABELS[s]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {showAdminActions && <DropdownMenuSeparator />}
              {isAdmin && onAddCard && !isRainbow && (
                <DropdownMenuItem className="text-xs" onSelect={onAddCard}>
                  Add card
                </DropdownMenuItem>
              )}
              {isAdmin && onImport && (
                <DropdownMenuItem className="text-xs" onSelect={onImport}>
                  Import cards
                </DropdownMenuItem>
              )}
              {isAdmin && isRainbow && onAddParallel && (
                <DropdownMenuItem className="text-xs" onSelect={onAddParallel}>
                  Add parallel
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
