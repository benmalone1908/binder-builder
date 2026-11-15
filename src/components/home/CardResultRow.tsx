import { Image } from "lucide-react";
import { StatusButtons } from "@/components/checklist/StatusButtons";
import { imageSearchContext, imageSearchUrl } from "@/lib/image-search";
import { setDisplayName } from "@/lib/set-display";
import type { CardStatus } from "@/lib/status";
import type { LiteItem, MySet } from "@/lib/types";

interface CardResultRowProps {
  item: LiteItem;
  set: MySet;
  status: CardStatus;
  onOpen(setId: string, itemId: string): void;
  onStatus(itemId: string, next: CardStatus): void;
}

// One card outside its checklist: the status is visible before any click, and can be changed in place.
export function CardResultRow({ item, set, status, onOpen, onStatus }: CardResultRowProps) {
  const year = item.year ?? set.year;
  return (
    <div className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(set.id, item.id)}
        title="Open in its set"
        className="min-w-0 flex-1 rounded-sm text-left hover:underline"
      >
        <span className="block truncate text-sm">
          <span className="font-semibold">#{item.card_number}</span> {item.player_name}
          {item.parallel ? ` · ${item.parallel}` : ""}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{setDisplayName(set, year)}</span>
      </button>
      {/* The same insert across Series 1, Series 2 and Update looks alike by name; the picture settles which it is. */}
      <a
        href={imageSearchUrl(item, imageSearchContext(set, year))}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Search images"
        title="Search images"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Image className="h-4 w-4" />
      </a>
      <StatusButtons size="sm" value={status} onChange={(next) => onStatus(item.id, next)} />
    </div>
  );
}
