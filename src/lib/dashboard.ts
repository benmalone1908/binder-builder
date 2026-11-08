import type { CardStatus } from "@/lib/status";
import type { LiteItem, MySet, SetStats, UserStatus } from "@/lib/types";

type StatsMap = Map<string, SetStats>;

const EMPTY: SetStats = { total: 0, owned: 0, pending: 0, percentage: 0 };

export function totals(
  sets: MySet[],
  statsMap: StatsMap,
): { sets: number; completed: number; owned: number; pending: number } {
  let completed = 0;
  let owned = 0;
  let pending = 0;
  for (const set of sets) {
    const stats = statsMap.get(set.id) ?? EMPTY;
    if (stats.total > 0 && stats.owned === stats.total) completed++;
    owned += stats.owned;
    pending += stats.pending;
  }
  return { sets: sets.length, completed, owned, pending };
}

// Finished sets and sets with no checklist have nothing left to chase.
export function closestToCompletion(sets: MySet[], statsMap: StatsMap, n = 5): MySet[] {
  return sets
    .filter((s) => {
      const stats = statsMap.get(s.id) ?? EMPTY;
      return stats.total > 0 && stats.percentage !== 100;
    })
    .sort((a, b) => statsMap.get(b.id)!.percentage - statsMap.get(a.id)!.percentage)
    .slice(0, n);
}

export interface RecentCard {
  item: LiteItem;
  set: MySet;
  status: CardStatus;
  updatedAt: string;
}

export function recentlyUpdatedCards(
  items: LiteItem[],
  statusMap: Map<string, UserStatus>,
  setsById: Map<string, MySet>,
  n = 8,
): RecentCard[] {
  const recent: RecentCard[] = [];
  for (const item of items) {
    const entry = statusMap.get(item.id);
    if (!entry || entry.status === "need") continue;
    const set = setsById.get(item.library_set_id);
    if (!set) continue;
    recent.push({ item, set, status: entry.status, updatedAt: entry.updated_at });
  }
  return recent.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, n);
}

export function recentlyAddedSets(sets: MySet[], n = 5): MySet[] {
  return [...sets].sort((a, b) => b.added_at.localeCompare(a.added_at)).slice(0, n);
}
