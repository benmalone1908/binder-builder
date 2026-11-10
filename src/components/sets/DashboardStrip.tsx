import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUS_CLASSES, STATUS_LABELS } from "@/lib/status";
import type { CollectionTotals, RecentCard } from "@/lib/dashboard";
import { cardLabel } from "@/lib/search";
import { setDisplayName } from "@/lib/set-display";
import type { MySet, SetStats } from "@/lib/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface DashboardStripProps {
  totals: CollectionTotals;
  recentCards: RecentCard[];
  pendingCards: RecentCard[];
  recentSets: MySet[];
  nearlyComplete: MySet[];
  statsMap: Map<string, SetStats>;
  onOpenSet(id: string): void;
  onOpenCard(setId: string, itemId: string): void;
}

type ListKey = "recent-sets" | "nearly-complete" | "recent-cards" | "pending-cards";

const TITLES: Record<ListKey, string> = {
  "recent-sets": "Recently added sets",
  "nearly-complete": "More than 90% complete",
  "recent-cards": "Recently updated cards",
  "pending-cards": "Pending cards",
};

const have = STATUS_LABELS.owned.toLowerCase();
const pending = STATUS_LABELS.pending.toLowerCase();
const need = STATUS_LABELS.need.toLowerCase();

// One figure on the summary line. Figures with a list behind them are buttons;
// the rest are plain text so the line stays quiet.
function Stat({ value, label, onClick }: { value: string; label: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="text-sm font-bold tabular-nums text-foreground">{value}</span> {label}
    </>
  );
  if (!onClick) return <span>{content}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm underline decoration-border underline-offset-4 hover:decoration-foreground"
    >
      {content}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
      {children}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

const ROW =
  "flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-muted";

function CardRows({ cards, onPick }: { cards: RecentCard[]; onPick(setId: string, itemId: string): void }) {
  return (
    <ul className="space-y-0.5">
      {cards.map(({ item, set, status, updatedAt }) => (
        <li key={item.id}>
          <button type="button" className={ROW} onClick={() => onPick(set.id, item.id)}>
            <span>{cardLabel(item, set)}</span>
            <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <span className="text-xs text-muted-foreground">{new Date(updatedAt).toLocaleDateString()}</span>
              <span className={cn("rounded border px-1.5 text-[10px] font-medium", STATUS_CLASSES[status].active)}>
                {STATUS_LABELS[status]}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SetRows({ sets, meta, onPick }: { sets: MySet[]; meta(set: MySet): string; onPick(id: string): void }) {
  return (
    <ul className="space-y-0.5">
      {sets.map((set) => (
        <li key={set.id}>
          <button type="button" className={ROW} onClick={() => onPick(set.id)}>
            <span>{setDisplayName(set)}</span>
            <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{meta(set)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DashboardStrip({
  totals,
  recentCards,
  pendingCards,
  recentSets,
  nearlyComplete,
  statsMap,
  onOpenSet,
  onOpenCard,
}: DashboardStripProps) {
  const [openList, setOpenList] = useState<ListKey | null>(null);
  const close = () => setOpenList(null);

  function pickSet(id: string) {
    close();
    onOpenSet(id);
  }

  function pickCard(setId: string, itemId: string) {
    close();
    onOpenCard(setId, itemId);
  }

  function progress(set: MySet) {
    const s = statsMap.get(set.id);
    return s ? `${s.owned}/${s.total} · ${s.percentage}%` : "";
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 border-b pb-3 text-xs text-muted-foreground">
        <Group label="Sets">
          <Stat value={totals.sets.toLocaleString()} label="total" onClick={() => setOpenList("recent-sets")} />
          <Stat value={totals.completed.toLocaleString()} label="complete" />
          <Stat
            value={totals.nearlyComplete.toLocaleString()}
            label="over 90%"
            onClick={() => setOpenList("nearly-complete")}
          />
        </Group>
        <Group label="Cards">
          <Stat value={totals.owned.toLocaleString()} label={have} onClick={() => setOpenList("recent-cards")} />
          <Stat value={totals.pending.toLocaleString()} label={pending} onClick={() => setOpenList("pending-cards")} />
          <Stat value={totals.need.toLocaleString()} label={need} />
          <Stat value={`${totals.percentage}%`} label="complete" />
        </Group>
      </div>

      <Dialog open={openList !== null} onOpenChange={(open) => !open && close()}>
        {/* Shrink-to-fit so long card labels widen the modal instead of being clipped;
            the viewport cap makes text wrap rather than scroll sideways. */}
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[80vh] w-auto min-w-[20rem] max-w-[min(90vw,72rem)] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>{openList ? TITLES[openList] : ""}</DialogTitle>
          </DialogHeader>

          {openList === "recent-sets" &&
            (recentSets.length === 0 ? (
              <Empty>No sets added yet.</Empty>
            ) : (
              <SetRows sets={recentSets} meta={(set) => new Date(set.added_at).toLocaleDateString()} onPick={pickSet} />
            ))}

          {openList === "nearly-complete" &&
            (nearlyComplete.length === 0 ? (
              <Empty>No open sets are past 90% yet.</Empty>
            ) : (
              <SetRows sets={nearlyComplete} meta={progress} onPick={pickSet} />
            ))}

          {openList === "recent-cards" &&
            (recentCards.length === 0 ? (
              <Empty>No cards marked yet.</Empty>
            ) : (
              <CardRows cards={recentCards} onPick={pickCard} />
            ))}

          {openList === "pending-cards" &&
            (pendingCards.length === 0 ? (
              <Empty>Nothing pending.</Empty>
            ) : (
              <CardRows cards={pendingCards} onPick={pickCard} />
            ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
