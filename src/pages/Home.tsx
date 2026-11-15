import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useMySets } from "@/contexts/MySetsContext";
import { useQuickStatus } from "@/hooks/useQuickStatus";
import { pendingCards, recentlyWorkedSets } from "@/lib/dashboard";
import { searchCards, searchSets } from "@/lib/search";
import { setDisplayName } from "@/lib/set-display";
import { Input } from "@/components/ui/input";
import { CardResultRow } from "@/components/home/CardResultRow";
import { PendingDialog } from "@/components/home/PendingDialog";
import { LoadErrorPanel } from "@/components/sets/LoadErrorPanel";

const MIN_QUERY = 2;
const SECTION_LABEL = "text-[11px] font-bold uppercase tracking-wider text-muted-foreground";

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Home serves the two ways in: a quick "do I have it?" check, and picking up a set already in progress.
// The full list of sets lives on its own tab so this screen never has to show everything.
export default function Home() {
  const navigate = useNavigate();
  const { sets, setsById, items, statusMap, statsMap, loading, error, reload } = useMySets();
  const changeStatus = useQuickStatus();
  const [query, setQuery] = useState("");
  const [mailOpen, setMailOpen] = useState(false);

  const searching = query.trim().length >= MIN_QUERY;
  const cardHits = useMemo(
    () => (searching ? searchCards(items, setsById, statusMap, query, 25) : []),
    [searching, items, setsById, statusMap, query],
  );
  const setHits = useMemo(() => (searching ? searchSets(sets, query, 5) : []), [searching, sets, query]);
  const worked = useMemo(
    () => recentlyWorkedSets(sets, items, statusMap, statsMap),
    [sets, items, statusMap, statsMap],
  );
  const inTheMail = useMemo(() => pendingCards(items, statusMap, setsById), [items, statusMap, setsById]);

  const openSet = (setId: string) => navigate(`/sets/${setId}`);
  const openCard = (setId: string, itemId: string) => navigate(`/sets/${setId}?card=${encodeURIComponent(itemId)}`);

  if (error) return <LoadErrorPanel message={error} onRetry={() => void reload()} />;
  if (loading && sets.length === 0) return <p className="text-muted-foreground">Loading…</p>;
  if (sets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
        <p className="text-lg font-semibold">No sets yet</p>
        <p className="text-sm text-muted-foreground">Add sets from the library to start tracking.</p>
        <Link to="/library" className="text-sm font-medium underline underline-offset-4">
          Browse Library
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 pt-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Find a card"
          placeholder="Do I have it? Player, card number, year, or set…"
          className="h-12 rounded-xl border-primary pl-12 text-base"
        />
      </div>

      {searching ? (
        <div className="space-y-5">
          {cardHits.length === 0 && setHits.length === 0 && (
            <p className="text-sm text-muted-foreground">No matches.</p>
          )}
          {cardHits.length > 0 && (
            <section aria-label="Cards" className="space-y-2">
              <h2 className={SECTION_LABEL}>Cards</h2>
              <div className="rounded-lg border bg-card">
                {cardHits.map(({ item, set, status }) => (
                  <CardResultRow
                    key={item.id}
                    item={item}
                    set={set}
                    status={status}
                    onOpen={openCard}
                    onStatus={(itemId, next) => void changeStatus(itemId, next)}
                  />
                ))}
              </div>
            </section>
          )}
          {setHits.length > 0 && (
            <section aria-label="Sets" className="space-y-2">
              <h2 className={SECTION_LABEL}>Sets</h2>
              <div className="rounded-lg border bg-card">
                {setHits.map((set) => (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => openSet(set.id)}
                    className="flex w-full items-center justify-between gap-3 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
                  >
                    <span className="truncate font-medium">{setDisplayName(set)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {statsMap.get(set.id)?.percentage ?? 0}%
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <>
          <section aria-label="Picked up recently" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 className={SECTION_LABEL}>Picked up recently</h2>
              <Link to="/sets" className="text-xs font-medium underline underline-offset-4">
                All {sets.length} sets
              </Link>
            </div>
            {worked.length === 0 ? (
              <p className="text-sm text-muted-foreground">Every set you track is complete.</p>
            ) : (
              <div className="space-y-1.5">
                {worked.map(({ set, remaining, lastTouched }) => (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => openSet(set.id)}
                    className="flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left text-sm hover:bg-muted"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{setDisplayName(set)}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{remaining.toLocaleString()} to go</span>
                    <span className="w-14 shrink-0 text-right text-xs text-muted-foreground">
                      {shortDate(lastTouched)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {inTheMail.length > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-dashed px-3 py-2.5 text-sm">
              <span>
                {inTheMail.length.toLocaleString()} {inTheMail.length === 1 ? "card" : "cards"} in the mail
              </span>
              <button
                type="button"
                onClick={() => setMailOpen(true)}
                className="font-semibold underline underline-offset-4"
              >
                Check them in
              </button>
            </div>
          )}
        </>
      )}

      <PendingDialog
        open={mailOpen}
        onOpenChange={setMailOpen}
        cards={inTheMail}
        onOpenCard={openCard}
        onStatus={(itemId, next) => void changeStatus(itemId, next)}
      />
    </div>
  );
}
