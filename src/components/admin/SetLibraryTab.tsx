import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import { useMySets } from "@/contexts/MySetsContext";
import { useLibrarySets } from "@/hooks/useLibrarySets";
import { SET_TYPE_LABELS } from "@/lib/set-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeleteLibrarySetDialog } from "@/components/sets/DeleteLibrarySetDialog";
import { SetWizard } from "./SetWizard";
import { CaptureButtonPanel } from "./CaptureButtonPanel";

type LibrarySet = Tables<"library_sets">;

type DialogState =
  | { kind: "wizard"; set: LibrarySet | null }
  | { kind: "delete"; set: LibrarySet }
  | null;

export function SetLibraryTab() {
  const { sets, cardCounts, countsFailed, loading, reload } = useLibrarySets({ includeAll: true });
  const { reload: reloadMySets } = useMySets();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sets;
    return sets.filter((s) =>
      [s.name, s.brand, s.product_line, s.insert_set_name ?? "", String(s.year)].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [sets, query]);

  const closeDialog = () => setDialog(null);

  return (
    <div className="space-y-4">
      <CaptureButtonPanel />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search library sets"
            aria-label="Search library sets"
            className="pl-8"
          />
        </div>
        <Button size="sm" onClick={() => setDialog({ kind: "wizard", set: null })}>
          <Plus className="mr-2 h-4 w-4" />
          New set
        </Button>
      </div>

      {loading && sets.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border bg-muted/20 py-12 text-center text-muted-foreground">
          {sets.length === 0 ? "No library sets yet." : "No sets match your search."}
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="w-20">Year</TableHead>
                <TableHead className="w-28">Type</TableHead>
                <TableHead className="w-20 text-right">Cards</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => {
                const count = cardCounts.get(s.id);
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.year}</TableCell>
                    <TableCell>{SET_TYPE_LABELS[s.set_type]}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {countsFailed ? "—" : (count ?? 0)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Edit ${s.name}`}
                          onClick={() => setDialog({ kind: "wizard", set: s })}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          aria-label={`Delete ${s.name}`}
                          onClick={() => setDialog({ kind: "delete", set: s })}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <SetWizard
        open={dialog?.kind === "wizard"}
        onOpenChange={(o) => !o && closeDialog()}
        set={dialog?.kind === "wizard" ? dialog.set : null}
        onDone={() => void reload()}
      />
      <DeleteLibrarySetDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(o) => !o && closeDialog()}
        set={dialog?.kind === "delete" ? dialog.set : null}
        onDeleted={() => {
          void reload();
          // The deleted set may have been in the admin's own My Sets.
          void reloadMySets();
        }}
      />
    </div>
  );
}
