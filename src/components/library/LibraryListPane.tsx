import { useMemo } from "react";
import type { Tables } from "@/integrations/supabase/types";
import { useMySets } from "@/contexts/MySetsContext";
import { groupSetsByProduct, groupSetsByYear } from "@/lib/set-grouping";
import { filterLibrarySets, type LibraryFilters } from "@/lib/library-filters";
import { SPORTS, SPORT_LABELS } from "@/lib/sports";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface LibraryListPaneProps {
  // The page owns the fetch so the list and the browse grid share one load.
  sets: Tables<"library_sets">[];
  cardCounts: Map<string, number>;
  countsFailed?: boolean;
  loading: boolean;
  selectedId: string | null;
  onSelect(id: string): void;
  filters: LibraryFilters;
  onFiltersChange(next: LibraryFilters): void;
}

export function LibraryListPane({
  sets,
  cardCounts,
  countsFailed = false,
  loading,
  selectedId,
  onSelect,
  filters,
  onFiltersChange,
}: LibraryListPaneProps) {
  const { sets: mySets } = useMySets();
  const inMySets = useMemo(() => new Set(mySets.map((s) => s.id)), [mySets]);

  // Options come from the selected sport so every choice can match something.
  const sportSets = useMemo(() => sets.filter((s) => s.sport === filters.sport), [sets, filters.sport]);
  const years = useMemo(() => [...new Set(sportSets.map((s) => s.year))].sort((a, b) => b - a), [sportSets]);
  const brands = useMemo(() => [...new Set(sportSets.map((s) => s.brand))].sort(), [sportSets]);

  const groups = useMemo(() => groupSetsByYear(filterLibrarySets(sets, filters)), [sets, filters]);

  function update(patch: Partial<LibraryFilters>) {
    onFiltersChange({ ...filters, ...patch });
  }

  return (
    <div className="space-y-3 px-2 pb-4">
      <div className="flex flex-wrap gap-0.5 rounded-md border bg-muted p-0.5" role="group" aria-label="Sport">
        {SPORTS.map((sport) => (
          <button
            key={sport}
            type="button"
            aria-pressed={filters.sport === sport}
            // A year or brand from another sport would leave the list empty.
            onClick={() => update({ sport, year: "all", brand: "all" })}
            className={cn(
              "rounded px-2 py-1 text-xs font-medium transition-colors",
              filters.sport === sport
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {SPORT_LABELS[sport]}
          </button>
        ))}
      </div>

      <Input
        placeholder="Search library"
        value={filters.search}
        onChange={(e) => update({ search: e.target.value })}
        className="h-8"
      />

      <div className="grid grid-cols-3 gap-1">
        <Select
          value={String(filters.year)}
          onValueChange={(v) => update({ year: v === "all" ? "all" : Number(v) })}
        >
          <SelectTrigger className="h-8 px-2 text-xs" aria-label="Year">
            <SelectValue placeholder="Year" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.brand} onValueChange={(v) => update({ brand: v })}>
          <SelectTrigger className="h-8 px-2 text-xs" aria-label="Brand">
            <SelectValue placeholder="Brand" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All brands</SelectItem>
            {brands.map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.type} onValueChange={(v) => update({ type: v as LibraryFilters["type"] })}>
          <SelectTrigger className="h-8 px-2 text-xs" aria-label="Type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="base">Base</SelectItem>
            <SelectItem value="insert">Insert</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <nav aria-label="Library sets" className="space-y-3">
        {loading && sets.length === 0 ? (
          <p className="px-2 text-sm text-muted-foreground">Loading...</p>
        ) : groups.length === 0 ? (
          <p className="px-2 text-sm text-muted-foreground">No sets match these filters.</p>
        ) : (
          groups.map((group) => (
            <section key={group.key}>
              <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.label}
              </h3>
              <div className="space-y-0.5">
                {/* Sets gather by product so the product name is said once and each row names only what differs. */}
                {groupSetsByProduct(group.sets, /^\d{4}$/.test(group.key) ? Number(group.key) : undefined).map(
                  (product) => (
                    <div key={product.key}>
                      {product.label && (
                        <p className="truncate px-2 pb-0.5 pt-1.5 text-sm font-semibold">{product.label}</p>
                      )}
                      {product.rows.map(({ set, label }) => {
                        const selected = set.id === selectedId;
                        const nested = product.label !== null;
                        const count = cardCounts.get(set.id) ?? 0;
                        return (
                          <button
                            key={set.id}
                            type="button"
                            onClick={() => onSelect(set.id)}
                            aria-current={selected ? "true" : undefined}
                            className={cn(
                              "flex w-full items-start gap-2 rounded-md py-1.5 pr-2 text-left",
                              nested ? "pl-5" : "pl-2",
                              selected ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              <span className={cn("block truncate text-sm", !nested && "font-medium")}>{label}</span>
                              <span
                                className={cn(
                                  "block text-xs",
                                  selected ? "text-accent-foreground/80" : "text-muted-foreground",
                                )}
                              >
                                {countsFailed ? "— cards" : `${count} ${count === 1 ? "card" : "cards"}`}
                              </span>
                            </span>
                            {inMySets.has(set.id) && (
                              <span
                                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-green-600"
                                title="In my sets"
                                aria-label="In my sets"
                                role="img"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ),
                )}
              </div>
            </section>
          ))
        )}
      </nav>
    </div>
  );
}
