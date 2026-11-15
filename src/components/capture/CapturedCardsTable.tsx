import type { CapturedCard } from "@/capture/reader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const MAX_ROWS = 500;

// Every cell is a text child, so nothing from the captured page is ever read as markup.
export function CapturedCardsTable({ cards }: { cards: CapturedCard[] }) {
  const shown = cards.slice(0, MAX_ROWS);
  return (
    <div className="space-y-2">
      <div className="max-h-96 overflow-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Player</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>Notes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((card, i) => (
              <TableRow key={`${card.card_number}-${i}`}>
                <TableCell>{card.card_number}</TableCell>
                <TableCell>{card.player_name}</TableCell>
                <TableCell>{card.team}</TableCell>
                <TableCell>{card.notes}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {cards.length > MAX_ROWS && (
        <p className="text-xs text-muted-foreground">
          Showing the first {MAX_ROWS} of {cards.length} cards. All of them are saved.
        </p>
      )}
    </div>
  );
}
