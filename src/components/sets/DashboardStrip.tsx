import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUS_CLASSES, STATUS_LABELS } from "@/lib/status";
import type { RecentCard } from "@/lib/dashboard";
import { cardLabel } from "@/lib/search";
import type { MySet, SetStats } from "@/lib/types";
import { setDisplayName } from "@/lib/set-display";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface DashboardStripProps {
  totals: { sets: number; completed: number; owned: number; pending: number };
  recentCards: RecentCard[];
  recentSets: MySet[];
  closest: MySet[];
  statsMap: Map<string, SetStats>;
  onOpenSet(id: string): void;
  onOpenCard(setId: string, itemId: string): void;
}

type TileKey = "totals" | "recent-cards" | "recent-sets" | "closest";

const TITLES: Record<TileKey, string> = {
  totals: "Totals",
  "recent-cards": "Recently updated cards",
  "recent-sets": "Recently added sets",
  closest: "Closest to completion",
};

// The strip shows one number per tile; the detail lives behind a click so the
// overview reads as a glance, not a wall of text.
function Tile({
  tileKey,
  value,
  caption,
  onClick,
}: {
  tileKey: TileKey;
  value: string;
  caption: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-label={TITLES[tileKey]}
      onClick={onClick}
      className="flex min-w-0 flex-col items-start gap-0.5 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {TITLES[tileKey]}
      </span>
      <span className="text-2xl font-bold leading-tight tabular-nums">{value}</span>
      <span className="w-full truncate text-xs text-muted-foreground">{caption}</span>
    </button>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

const ROW =
  "flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-muted";

const setLabel = (set: MySet) => setDisplayName(set);

export function DashboardStrip({
  totals,
  recentCards,
  recentSets,
  closest,
  statsMap,
  onOpenSet,
  onOpenCard,
}: DashboardStripProps) {
  const [openTile, setOpenTile] = useState<TileKey | null>(null);
  const close = () => setOpenTile(null);

  const newestCard = recentCards[0];
  const newestSet = recentSets[0];
  const top = closest[0];
  const topStats = top ? statsMap.get(top.id) : undefined;

  const totalRows: Array<[string, number]> = [
    ["Sets", totals.sets],
    ["Completed", totals.completed],
    ["Have", totals.owned],
    ["Pending", totals.pending],
  ];

  function pickSet(id: string) {
    close();
    onOpenSet(id);
  }

  function pickCard(setId: string, itemId: string) {
    close();
    onOpenCard(setId, itemId);
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          tileKey="totals"
          value={totals.sets.toLocaleString()}
          caption={`${totals.completed} complete · ${totals.owned.toLocaleString()} have · ${totals.pending} pending`}
          onClick={() => setOpenTile("totals")}
        />
        <Tile
          tileKey="recent-cards"
          value={recentCards.length.toLocaleString()}
          caption={newestCard ? cardLabel(newestCard.item, newestCard.set) : "No cards marked yet."}
          onClick={() => setOpenTile("recent-cards")}
        />
        <Tile
          tileKey="recent-sets"
          value={recentSets.length.toLocaleString()}
          caption={newestSet ? setLabel(newestSet) : "No sets added yet."}
          onClick={() => setOpenTile("recent-sets")}
        />
        <Tile
          tileKey="closest"
          value={topStats ? `${topStats.percentage}%` : "—"}
          caption={top ? setLabel(top) : "Nothing in progress."}
          onClick={() => setOpenTile("closest")}
        />
      </div>

      <Dialog open={openTile !== null} onOpenChange={(open) => !open && close()}>
        {/* Shrink-to-fit so long card labels widen the modal instead of being clipped;
            the viewport cap makes text wrap rather than scroll sideways. */}
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[80vh] w-auto min-w-[20rem] max-w-[min(90vw,72rem)] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>{openTile ? TITLES[openTile] : ""}</DialogTitle>
          </DialogHeader>

          {openTile === "totals" && (
            <dl className="grid grid-cols-2 gap-4">
              {totalRows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-bold tabular-nums">{value.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
          )}

          {openTile === "recent-cards" &&
            (recentCards.length === 0 ? (
              <Empty>No cards marked yet.</Empty>
            ) : (
              <ul className="space-y-0.5">
                {recentCards.map(({ item, set, status, updatedAt }) => (
                  <li key={item.id}>
                    <button type="button" className={ROW} onClick={() => pickCard(set.id, item.id)}>
                      <span>{cardLabel(item, set)}</span>
                      <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                        <span className="text-xs text-muted-foreground">
                          {new Date(updatedAt).toLocaleDateString()}
                        </span>
                        <span
                          className={cn(
                            "rounded border px-1.5 text-[10px] font-medium",
                            STATUS_CLASSES[status].active,
                          )}
                        >
                          {STATUS_LABELS[status]}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {openTile === "recent-sets" &&
            (recentSets.length === 0 ? (
              <Empty>No sets added yet.</Empty>
            ) : (
              <ul className="space-y-0.5">
                {recentSets.map((set) => (
                  <li key={set.id}>
                    <button type="button" className={ROW} onClick={() => pickSet(set.id)}>
                      <span>{setLabel(set)}</span>
                      <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(set.added_at).toLocaleDateString()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {openTile === "closest" &&
            (closest.length === 0 ? (
              <Empty>Nothing in progress.</Empty>
            ) : (
              <ul className="space-y-0.5">
                {closest.map((set) => {
                  const s = statsMap.get(set.id);
                  return (
                    <li key={set.id}>
                      <button type="button" className={ROW} onClick={() => pickSet(set.id)}>
                        <span>{setLabel(set)}</span>
                        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {s ? `${s.owned}/${s.total} · ${s.percentage}%` : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
