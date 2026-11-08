import { useState, type ReactNode } from "react";
import { FileText, ImageOff, Pencil } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ChecklistItem, ChecklistStats } from "@/lib/checklist";
import { SET_TYPE_LABELS, isMultiYear, isRainbow } from "@/lib/set-types";
import { SPORT_LABELS, type Sport } from "@/lib/sports";

interface ChecklistHeaderProps {
  set: Tables<"library_sets">;
  items: ChecklistItem[];
  stats: ChecklistStats;
  isAdmin: boolean;
  onNotes(): void;
  onEditSet(): void;
  headerActions?: ReactNode;
  showNotes?: boolean;
}

function yearLabel(set: Tables<"library_sets">, items: ChecklistItem[]): string {
  if (!isMultiYear(set.set_type)) return String(set.year);
  const years = items.map((i) => i.year).filter((y): y is number => y !== null);
  if (years.length === 0) return String(set.year);
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? String(min) : `${min}–${max}`;
}

export function ChecklistHeader({
  set,
  items,
  stats,
  isAdmin,
  onNotes,
  onEditSet,
  headerActions,
  showNotes = true,
}: ChecklistHeaderProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  // A rainbow set is one card in many parallels, so the card itself is part of the title.
  const rainbowCard = isRainbow(set.set_type) ? items[0] : undefined;

  return (
    <div className="flex items-start gap-4">
      <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md border bg-muted">
        {set.cover_image_url ? (
          <button
            type="button"
            aria-label="Enlarge cover"
            className="h-full w-full cursor-zoom-in"
            onClick={() => setZoomOpen(true)}
          >
            <img src={set.cover_image_url} alt={`${set.name} cover`} className="h-full w-full object-cover" />
          </button>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <ImageOff className="h-6 w-6 text-muted-foreground/30" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold">{set.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{yearLabel(set, items)}</span>
          <span>{set.brand}</span>
          <span>{set.product_line}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{SET_TYPE_LABELS[set.set_type] ?? set.set_type}</Badge>
          {set.sport && (
            <Badge variant="outline">{SPORT_LABELS[set.sport as Sport] ?? set.sport}</Badge>
          )}
          {set.insert_set_name && <Badge variant="outline">{set.insert_set_name}</Badge>}
        </div>
        {set.notes && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{set.notes}</p>}
        {rainbowCard && (
          <p className="mt-2 text-sm">
            <span className="font-medium">
              #{rainbowCard.card_number} {rainbowCard.player_name}
            </span>
            {rainbowCard.team && <span className="ml-2 text-muted-foreground">· {rainbowCard.team}</span>}
          </p>
        )}
        <p className="mt-2 text-sm font-medium">
          {stats.percentage}% · {stats.owned} / {stats.total} · {stats.pending} pending
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {showNotes && (
          <Button variant="outline" size="sm" onClick={onNotes}>
            <FileText className="mr-1.5 h-3.5 w-3.5" />
            Notes
          </Button>
        )}
        {isAdmin && (
          <Button variant="outline" size="sm" onClick={onEditSet}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" />
            Edit set
          </Button>
        )}
        {headerActions}
      </div>

      {set.cover_image_url && (
        <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
          <DialogContent className="w-auto max-w-[90vw] p-2">
            <DialogTitle className="sr-only">{set.name} cover image</DialogTitle>
            <img src={set.cover_image_url} alt={`${set.name} cover`} className="h-[500px] w-auto rounded" />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
