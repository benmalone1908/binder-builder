import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUS_CLASSES, STATUS_LABELS } from "@/lib/status";
import type { RecentCard } from "@/lib/dashboard";
import { cardLabel } from "@/lib/search";
import type { MySet, SetStats } from "@/lib/types";

interface DashboardStripProps {
  totals: { sets: number; completed: number; owned: number; pending: number };
  recentCards: RecentCard[];
  recentSets: MySet[];
  closest: MySet[];
  statsMap: Map<string, SetStats>;
  onOpenSet(id: string): void;
  onOpenCard(setId: string, itemId: string): void;
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const headingId = `dashboard-${id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-lg border bg-card p-3">
      <h3 id={headingId} className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

const ROW = "flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted";

function setLabel(set: MySet) {
  return `${set.name} ${set.year}`;
}

export function DashboardStrip({
  totals,
  recentCards,
  recentSets,
  closest,
  statsMap,
  onOpenSet,
  onOpenCard,
}: DashboardStripProps) {
  const stats: Array<[string, number]> = [
    ["Sets", totals.sets],
    ["Completed", totals.completed],
    ["Have", totals.owned],
    ["Pending", totals.pending],
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Panel id="totals" title="Totals">
        <dl className="grid grid-cols-2 gap-2">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="text-lg font-bold tabular-nums">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel id="recent-cards" title="Recently updated cards">
        {recentCards.length === 0 ? (
          <Empty>No cards marked yet.</Empty>
        ) : (
          <ul className="space-y-0.5">
            {recentCards.map(({ item, set, status, updatedAt }) => (
              <li key={item.id}>
                <button type="button" className={ROW} onClick={() => onOpenCard(set.id, item.id)}>
                  <span className="truncate">{cardLabel(item, set)}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground">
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
        )}
      </Panel>

      <Panel id="recent-sets" title="Recently added sets">
        {recentSets.length === 0 ? (
          <Empty>No sets added yet.</Empty>
        ) : (
          <ul className="space-y-0.5">
            {recentSets.map((set) => (
              <li key={set.id}>
                <button type="button" className={ROW} onClick={() => onOpenSet(set.id)}>
                  <span className="truncate">{setLabel(set)}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {new Date(set.added_at).toLocaleDateString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="closest" title="Closest to completion">
        {closest.length === 0 ? (
          <Empty>Nothing in progress.</Empty>
        ) : (
          <ul className="space-y-0.5">
            {closest.map((set) => {
              const s = statsMap.get(set.id);
              return (
                <li key={set.id}>
                  <button type="button" className={ROW} onClick={() => onOpenSet(set.id)}>
                    <span className="truncate">{setLabel(set)}</span>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {s ? `${s.owned}/${s.total} · ${s.percentage}%` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
