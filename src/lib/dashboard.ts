import type { CardStatus } from "@/lib/status";
import type { LiteItem, MySet, SetStats, UserStatus } from "@/lib/types";

type StatsMap = Map<string, SetStats>;

const EMPTY: SetStats = { total: 0, owned: 0, pending: 0, percentage: 0 };

export interface CollectionTotals {
  sets: number;
  completed: number;
  nearlyComplete: number;
  owned: number;
  pending: number;
  need: number;
  percentage: number;
}

const NEARLY_COMPLETE_RATIO = 0.9;

function isComplete(stats: SetStats): boolean {
  return stats.total > 0 && stats.owned === stats.total;
}

// "More than 90%" is judged on the true ratio, so a set that only rounds up to 91% does not count.
function isNearlyComplete(stats: SetStats): boolean {
  return stats.total > 0 && !isComplete(stats) && stats.owned / stats.total > NEARLY_COMPLETE_RATIO;
}

export function totals(sets: MySet[], statsMap: StatsMap): CollectionTotals {
  let completed = 0;
  let nearlyComplete = 0;
  let owned = 0;
  let pending = 0;
  let total = 0;
  for (const set of sets) {
    const stats = statsMap.get(set.id) ?? EMPTY;
    if (isComplete(stats)) completed++;
    if (isNearlyComplete(stats)) nearlyComplete++;
    owned += stats.owned;
    pending += stats.pending;
    total += stats.total;
  }
  return {
    sets: sets.length,
    completed,
    nearlyComplete,
    owned,
    pending,
    need: total - owned - pending,
    percentage: total ? Math.round((owned / total) * 100) : 0,
  };
}

// Open sets one purchase or two from done, closest first.
export function nearlyCompleteSets(sets: MySet[], statsMap: StatsMap): MySet[] {
  const ratio = (s: MySet) => {
    const stats = statsMap.get(s.id) ?? EMPTY;
    return stats.total ? stats.owned / stats.total : 0;
  };
  return sets.filter((s) => isNearlyComplete(statsMap.get(s.id) ?? EMPTY)).sort((a, b) => ratio(b) - ratio(a));
}

export interface RecentCard {
  item: LiteItem;
  set: MySet;
  status: CardStatus;
  updatedAt: string;
}

function cardsWithStatus(
  items: LiteItem[],
  statusMap: Map<string, UserStatus>,
  setsById: Map<string, MySet>,
  include: (status: CardStatus) => boolean,
): RecentCard[] {
  const cards: RecentCard[] = [];
  for (const item of items) {
    const entry = statusMap.get(item.id);
    if (!entry || !include(entry.status)) continue;
    const set = setsById.get(item.library_set_id);
    if (!set) continue;
    cards.push({ item, set, status: entry.status, updatedAt: entry.updated_at });
  }
  return cards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function recentlyUpdatedCards(
  items: LiteItem[],
  statusMap: Map<string, UserStatus>,
  setsById: Map<string, MySet>,
  n = 8,
): RecentCard[] {
  return cardsWithStatus(items, statusMap, setsById, (status) => status !== "need").slice(0, n);
}

// Every card paid for and not yet arrived, newest first, so the mail can be checked off in one place.
export function pendingCards(
  items: LiteItem[],
  statusMap: Map<string, UserStatus>,
  setsById: Map<string, MySet>,
): RecentCard[] {
  return cardsWithStatus(items, statusMap, setsById, (status) => status === "pending");
}

export function recentlyAddedSets(sets: MySet[], n = 5): MySet[] {
  return [...sets].sort((a, b) => b.added_at.localeCompare(a.added_at)).slice(0, n);
}

export interface WorkedSet {
  set: MySet;
  remaining: number;
  lastTouched: string;
}

// "Working on" is inferred rather than flagged: the open sets with the most recent
// status change come first, so a set picked up on a rainy day rises without any upkeep.
export function recentlyWorkedSets(
  sets: MySet[],
  items: LiteItem[],
  statusMap: Map<string, UserStatus>,
  statsMap: StatsMap,
  n = 5,
): WorkedSet[] {
  const lastTouched = new Map<string, string>();
  for (const item of items) {
    const entry = statusMap.get(item.id);
    if (!entry) continue;
    const prev = lastTouched.get(item.library_set_id);
    if (!prev || entry.updated_at > prev) lastTouched.set(item.library_set_id, entry.updated_at);
  }

  const worked: WorkedSet[] = [];
  for (const set of sets) {
    const stats = statsMap.get(set.id) ?? EMPTY;
    const remaining = stats.total - stats.owned;
    if (remaining <= 0) continue;
    worked.push({ set, remaining, lastTouched: lastTouched.get(set.id) ?? set.added_at });
  }
  return worked.sort((a, b) => b.lastTouched.localeCompare(a.lastTouched)).slice(0, n);
}
