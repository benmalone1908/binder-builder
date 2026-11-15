import type { RecentCard } from "@/lib/dashboard";
import type { CardStatus } from "@/lib/status";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardResultRow } from "./CardResultRow";

interface PendingDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  cards: RecentCard[];
  onOpenCard(setId: string, itemId: string): void;
  onStatus(itemId: string, next: CardStatus): void;
}

// The mail queue: every paid-for card in one place, so arrivals are checked in without finding each set.
export function PendingDialog({ open, onOpenChange, cards, onOpenCard, onStatus }: PendingDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[80vh] w-auto min-w-[24rem] max-w-[min(90vw,48rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>In the mail</DialogTitle>
        </DialogHeader>
        {cards.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing in the mail.</p>
        ) : (
          <div className="rounded-lg border">
            {cards.map(({ item, set, status }) => (
              <CardResultRow
                key={item.id}
                item={item}
                set={set}
                status={status}
                onOpen={onOpenCard}
                onStatus={onStatus}
              />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
