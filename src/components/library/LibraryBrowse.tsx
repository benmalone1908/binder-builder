import { Check, Plus } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SetCard } from "@/components/sets/SetCard";

interface LibraryBrowseProps {
  sets: Tables<"library_sets">[];
  cardCounts: Map<string, number>;
  countsFailed?: boolean;
  onOpen(id: string): void;
  onAdd(id: string): void;
  inMySets: Set<string>;
  addingId?: string | null;
}

export function LibraryBrowse({
  sets,
  cardCounts,
  countsFailed = false,
  onOpen,
  onAdd,
  inMySets,
  addingId,
}: LibraryBrowseProps) {
  if (sets.length === 0) {
    return (
      <div className="rounded-lg border bg-muted/20 py-12 text-center">
        <p className="text-muted-foreground">No sets match these filters.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {sets.map((set) => (
        <SetCard
          key={set.id}
          set={set}
          // Library browsing has no ownership yet; only the card count is meaningful.
          stats={{ total: cardCounts.get(set.id) ?? 0, owned: 0, pending: 0, percentage: 0 }}
          showSport={false}
          onOpen={onOpen}
          hideProgress={countsFailed}
          footer={
            <>
              {countsFailed && <span className="mr-auto text-xs text-muted-foreground">— cards</span>}
              {inMySets.has(set.id) ? (
              <Badge variant="outline" className="border-green-300 bg-green-50 text-xs text-green-700">
                <Check className="mr-1 h-3 w-3" />
                In my sets
              </Badge>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                disabled={addingId === set.id}
                onClick={() => onAdd(set.id)}
              >
                <Plus className="mr-1 h-3 w-3" />
                {addingId === set.id ? "Adding..." : "Add"}
              </Button>
              )}
            </>
          }
        />
      ))}
    </div>
  );
}
