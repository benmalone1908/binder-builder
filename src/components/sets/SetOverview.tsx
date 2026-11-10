import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useMySets } from "@/contexts/MySetsContext";
import { cn } from "@/lib/utils";
import { nearlyCompleteSets, pendingCards, recentlyAddedSets, recentlyUpdatedCards, totals } from "@/lib/dashboard";
import { collectionSummary, filterSets, groupSetsByCollection, groupSetsByYear } from "@/lib/set-grouping";
import type { CompletionFilter, GroupBy } from "@/lib/set-grouping";
import { SPORTS, SPORT_LABELS } from "@/lib/sports";
import type { Sport } from "@/lib/sports";
import type { MySet, SetStats } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DashboardStrip } from "./DashboardStrip";
import { LoadErrorPanel } from "./LoadErrorPanel";
import { SetCard } from "./SetCard";

interface SetOverviewProps {
  onOpenSet(id: string): void;
  onOpenCard(setId: string, itemId: string): void;
  groupBy?: GroupBy;
}

const EMPTY_STATS: SetStats = { total: 0, owned: 0, pending: 0, percentage: 0 };

const COMPLETION_OPTIONS: Array<{ value: CompletionFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
];

function groupSummary(sets: MySet[], statsMap: Map<string, SetStats>): string {
  let owned = 0;
  let total = 0;
  for (const s of sets) {
    const stats = statsMap.get(s.id) ?? EMPTY_STATS;
    owned += stats.owned;
    total += stats.total;
  }
  const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
  return `${sets.length} ${sets.length === 1 ? "set" : "sets"} · ${pct}%`;
}

export function SetOverview({ onOpenSet, onOpenCard, groupBy = "year" }: SetOverviewProps) {
  const { sets, setsById, items, statusMap, statsMap, collections, joins, loading, error, reload } = useMySets();
  const [completion, setCompletion] = useState<CompletionFilter>("all");
  const [sport, setSport] = useState<Sport | "all">("all");
  const [sportOpen, setSportOpen] = useState(false);

  const availableSports = useMemo(() => {
    const present = new Set(sets.map((s) => s.sport));
    return SPORTS.filter((s) => present.has(s));
  }, [sets]);
  const showSport = availableSports.length > 1;
  // A sport chosen earlier may disappear when sets are removed; fall back to showing everything.
  const effectiveSport = showSport && availableSports.includes(sport as Sport) ? sport : "all";

  const dashboard = useMemo(
    () => ({
      totals: totals(sets, statsMap),
      // These lists sit behind a click, so they can afford to be longer than a glance.
      recentCards: recentlyUpdatedCards(items, statusMap, setsById, 20),
      pendingCards: pendingCards(items, statusMap, setsById),
      recentSets: recentlyAddedSets(sets, 10),
      nearlyComplete: nearlyCompleteSets(sets, statsMap),
    }),
    [sets, setsById, items, statusMap, statsMap],
  );

  const groups = useMemo(() => {
    const visible = filterSets(sets, statsMap, { search: "", sport: effectiveSport, completion });
    return groupBy === "collection" && collections.length > 0
      ? groupSetsByCollection(visible, collections, joins)
      : groupSetsByYear(visible);
  }, [sets, statsMap, effectiveSport, completion, groupBy, collections, joins]);

  if (error) return <LoadErrorPanel message={error} onRetry={() => void reload()} />;
  if (loading && sets.length === 0) return <p className="text-muted-foreground">Loading…</p>;
  if (sets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
        <p className="text-lg font-semibold">No sets yet</p>
        <p className="text-sm text-muted-foreground">Add sets from the library to start tracking.</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/library">Browse Library</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardStrip {...dashboard} statsMap={statsMap} onOpenSet={onOpenSet} onOpenCard={onOpenCard} />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by completion" className="inline-flex rounded-md border bg-muted p-0.5">
          {COMPLETION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={completion === opt.value}
              onClick={() => setCompletion(opt.value)}
              className={cn(
                "rounded px-3 py-1 text-xs font-medium transition-colors",
                completion === opt.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {showSport && (
          <Popover open={sportOpen} onOpenChange={setSportOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1 text-xs">
                {effectiveSport === "all" ? "All sports" : SPORT_LABELS[effectiveSport]}
                <ChevronDown className="h-3 w-3" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-40 p-1">
              {(["all", ...availableSports] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setSport(value);
                    setSportOpen(false);
                  }}
                  className={cn(
                    "w-full rounded px-2 py-1 text-left text-sm hover:bg-muted",
                    effectiveSport === value && "font-semibold",
                  )}
                >
                  {value === "all" ? "All sports" : SPORT_LABELS[value]}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>

      <section aria-label="Sets" className="space-y-6">
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sets match these filters.</p>
        ) : (
          groups.map((group) => (
            <div key={group.key} className="space-y-2">
              <h2 className="flex items-baseline gap-2">
                <span className="text-base font-semibold">{group.label}</span>
                <span className="text-xs text-muted-foreground">{groupBy === "collection" && collections.length > 0 && group.key !== "uncollected"
                    ? collectionSummary(group.sets, statsMap)
                    : groupSummary(group.sets, statsMap)}</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.sets.map((set) => (
                  <SetCard
                    key={set.id}
                    set={set}
                    stats={statsMap.get(set.id) ?? EMPTY_STATS}
                    showSport={showSport}
                    onOpen={onOpenSet}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
