import type { Tables } from "@/integrations/supabase/types";
import type { CardStatus, StatusFilter } from "@/lib/status";
import { isRainbow, type SetType } from "@/lib/set-types";

export type ChecklistItem = Tables<"library_checklist_items"> & { status: CardStatus };

export interface ChecklistStats {
  total: number;
  owned: number;
  pending: number;
  need: number;
  percentage: number;
}

export interface ParallelGroup {
  parallel: string | null;
  items: ChecklistItem[];
}

export interface YearGroup {
  year: number | null;
  stats: ChecklistStats;
  groups: ParallelGroup[];
}

export function compareCardNumbers(a: string, b: string): number {
  const regex = /^(.*?)(\d+)$/;
  const matchA = a.match(regex);
  const matchB = b.match(regex);

  if (matchA && matchB) {
    const prefixCmp = matchA[1].localeCompare(matchB[1]);
    if (prefixCmp !== 0) return prefixCmp;
    return parseInt(matchA[2], 10) - parseInt(matchB[2], 10);
  }

  return a.localeCompare(b);
}

// The library row's own status/serial_owned columns are a legacy shared value;
// per-user ownership lives only in user_card_status.
export function mergeUserStatus(
  items: Tables<"library_checklist_items">[],
  statuses: Array<{ library_checklist_item_id: string; status: CardStatus; serial_owned: string | null }>,
): ChecklistItem[] {
  const byItem = new Map(statuses.map((s) => [s.library_checklist_item_id, s]));
  return items.map((item) => {
    const user = byItem.get(item.id);
    return {
      ...item,
      status: user?.status ?? "need",
      serial_owned: user?.serial_owned ?? null,
    };
  });
}

function compareRainbow(a: ChecklistItem, b: ChecklistItem): number {
  const aHasOrder = a.display_order !== null && a.display_order !== undefined;
  const bHasOrder = b.display_order !== null && b.display_order !== undefined;

  if (aHasOrder && bHasOrder) return a.display_order! - b.display_order!;
  if (aHasOrder) return -1;
  if (bHasOrder) return 1;

  const aHasRun = a.parallel_print_run && a.parallel_print_run.trim();
  const bHasRun = b.parallel_print_run && b.parallel_print_run.trim();

  if (!aHasRun && !bHasRun) return 0;
  if (!aHasRun) return -1;
  if (!bHasRun) return 1;

  return parseInt(b.parallel_print_run!, 10) - parseInt(a.parallel_print_run!, 10);
}

export function sortChecklistItems(items: ChecklistItem[], setType: SetType): ChecklistItem[] {
  const result = [...items];
  if (isRainbow(setType)) {
    result.sort(compareRainbow);
  } else {
    result.sort((a, b) => compareCardNumbers(a.card_number, b.card_number));
  }
  return result;
}

export function filterChecklistItems(
  items: ChecklistItem[],
  opts: { search: string; status: StatusFilter },
): ChecklistItem[] {
  // Searching spans every status so a card is findable wherever it sits.
  if (opts.search) {
    const term = opts.search.toLowerCase();
    return items.filter((i) =>
      [i.card_number, i.player_name, i.team, i.parallel].some(
        (field) => field != null && field.toLowerCase().includes(term),
      ),
    );
  }
  if (opts.status !== "all") return items.filter((i) => i.status === opts.status);
  return [...items];
}

export function computeStats(items: ChecklistItem[]): ChecklistStats {
  const total = items.length;
  const owned = items.filter((i) => i.status === "owned").length;
  const pending = items.filter((i) => i.status === "pending").length;
  const need = items.filter((i) => i.status === "need").length;
  return { total, owned, pending, need, percentage: total === 0 ? 0 : Math.round((owned / total) * 100) };
}

export function groupByYear(filtered: ChecklistItem[], all: ChecklistItem[]): YearGroup[] {
  const byYear = new Map<number | null, ChecklistItem[]>();
  for (const item of filtered) {
    const list = byYear.get(item.year);
    if (list) list.push(item);
    else byYear.set(item.year, [item]);
  }

  const years = Array.from(byYear.keys()).sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    return a - b;
  });

  return years.map((year) => {
    const items = byYear.get(year)!;
    // Imports can store a blank parallel as "", which is still the base card.
    const isBase = (i: ChecklistItem) => i.parallel === null || i.parallel === "";
    const base = items.filter(isBase);
    const parallels = new Map<string, ChecklistItem[]>();
    for (const item of items) {
      if (isBase(item) || item.parallel === null) continue;
      const list = parallels.get(item.parallel);
      if (list) list.push(item);
      else parallels.set(item.parallel, [item]);
    }

    const groups: ParallelGroup[] = [];
    if (base.length > 0) groups.push({ parallel: null, items: base });
    for (const [parallel, list] of parallels) groups.push({ parallel, items: list });

    return { year, stats: computeStats(all.filter((i) => i.year === year)), groups };
  });
}
