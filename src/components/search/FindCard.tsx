import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useMySets } from "@/contexts/MySetsContext";
import { searchCards, searchSets } from "@/lib/search";
import { STATUS_CLASSES, STATUS_LABELS } from "@/lib/status";
import { cn } from "@/lib/utils";

export function FindCard() {
  const { sets, setsById, items, statusMap, statsMap } = useMySets();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const active = query.trim().length >= 2;
  const open = active && !dismissed;

  const cards = useMemo(
    () => (active ? searchCards(items, setsById, statusMap, query) : []),
    [active, items, setsById, statusMap, query],
  );
  const matchedSets = useMemo(() => (active ? searchSets(sets, query) : []), [active, sets, query]);

  function go(path: string) {
    navigate(path);
    setQuery("");
  }

  return (
    <Popover open={open} onOpenChange={(o) => setDismissed(!o)}>
      <PopoverAnchor asChild>
        <Input
          ref={inputRef}
          type="search"
          value={query}
          placeholder="Find a card across all my sets…"
          aria-label="Find a card"
          className="max-w-md"
          onChange={(e) => {
            setQuery(e.target.value);
            setDismissed(false);
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-[28rem] max-w-[90vw] p-1"
        // Keep focus in the input so typing continues while results are shown.
        onOpenAutoFocus={(e) => e.preventDefault()}
        // Radix treats the anchor as "outside"; clicking back into the box must not close the results.
        onInteractOutside={(e) => {
          if (e.target instanceof Node && inputRef.current?.contains(e.target)) e.preventDefault();
        }}
      >
        {cards.length === 0 && matchedSets.length === 0 && (
          <p className="px-3 py-2 text-sm text-muted-foreground">No matches</p>
        )}
        {cards.length > 0 && (
          <div>
            <p className="px-3 py-1 text-xs font-semibold uppercase text-muted-foreground">Cards</p>
            {cards.map(({ item, set, status }) => (
              <button
                key={item.id}
                type="button"
                className="flex w-full items-center justify-between gap-2 rounded-sm px-3 py-1.5 text-left text-sm hover:bg-accent"
                onClick={() => go(`/sets/${set.id}?card=${item.id}`)}
              >
                <span className="truncate">
                  #{item.card_number} {item.player_name} · {set.name} {set.year}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded border px-1.5 py-0.5 text-xs",
                    STATUS_CLASSES[status].active,
                  )}
                >
                  {STATUS_LABELS[status]}
                </span>
              </button>
            ))}
          </div>
        )}
        {matchedSets.length > 0 && (
          <div>
            <p className="px-3 py-1 text-xs font-semibold uppercase text-muted-foreground">Sets</p>
            {matchedSets.map((set) => (
              <button
                key={set.id}
                type="button"
                className="flex w-full items-center rounded-sm px-3 py-1.5 text-left text-sm hover:bg-accent"
                onClick={() => go(`/sets/${set.id}`)}
              >
                {set.name} {set.year} · {statsMap.get(set.id)?.percentage ?? 0}%
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
