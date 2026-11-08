import { Fragment, type ReactNode } from "react";
import { TableBody, TableCell, TableRow } from "@/components/ui/table";
import type { ChecklistItem, YearGroup } from "@/lib/checklist";

interface YearGroupSectionProps {
  // Stats come from every item in the year; groups hold only the rows the current view shows.
  group: YearGroup;
  expanded: boolean;
  onToggle(year: number | null): void;
  colSpan: number;
  renderRow(item: ChecklistItem): ReactNode;
}

export function YearGroupSection({ group, expanded, onToggle, colSpan, renderRow }: YearGroupSectionProps) {
  const { year, stats, groups } = group;
  const label = year === null ? "No year" : String(year);
  const hasRows = groups.some((g) => g.items.length > 0);

  return (
    <TableBody>
      <TableRow className="bg-muted/50 hover:bg-muted">
        <TableCell colSpan={colSpan} className="p-0">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onToggle(year)}
            className="flex w-full items-center gap-2 px-2 py-2 text-left text-sm"
          >
            <span aria-hidden className="w-3 text-muted-foreground">
              {expanded ? "▾" : "▸"}
            </span>
            <span className="font-semibold">{label}</span>{" "}
            <span className="text-muted-foreground">
              · {stats.owned} / {stats.total} · {stats.need} need
            </span>
          </button>
        </TableCell>
      </TableRow>
      {expanded && !hasRows && (
        <TableRow>
          <TableCell colSpan={colSpan} className="py-2 pl-8 text-xs text-muted-foreground">
            Nothing left to find in this year.
          </TableCell>
        </TableRow>
      )}
      {expanded &&
        groups.map((pg) => (
          <Fragment key={pg.parallel ?? "__base"}>
            {pg.parallel !== null && (
              <TableRow className="bg-muted/30">
                <TableCell colSpan={colSpan} className="py-1.5">
                  <span className="ml-4 text-xs font-medium text-muted-foreground">{pg.parallel}</span>
                </TableCell>
              </TableRow>
            )}
            {pg.items.map((item) => renderRow(item))}
          </Fragment>
        ))}
    </TableBody>
  );
}
