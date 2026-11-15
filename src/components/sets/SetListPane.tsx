import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Settings2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import {
  collectionSummary,
  filterSets,
  groupSetsByCollection,
  groupSetsByProduct,
  groupSetsByYear,
  type GroupBy,
} from "@/lib/set-grouping";
import { setRowName } from "@/lib/set-display";
import type { MySet } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { ManageCollectionsDialog } from "@/components/collections/ManageCollectionsDialog";
import { SetFormDialog } from "@/components/sets/SetFormDialog";
import { CoverImageDialog } from "@/components/sets/CoverImageDialog";
import { RemoveSetDialog } from "@/components/sets/RemoveSetDialog";
import { DeleteLibrarySetDialog } from "@/components/sets/DeleteLibrarySetDialog";
import { SetListRow, type SetRowAction } from "@/components/sets/SetListRow";

interface SetListPaneProps {
  selectedId: string | null;
  onSelect(id: string): void;
  groupBy: GroupBy;
  onGroupByChange(g: GroupBy): void;
}

const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: "year", label: "Year" },
  { value: "collection", label: "Collection" },
];

export function SetListPane({ selectedId, onSelect, groupBy, onGroupByChange }: SetListPaneProps) {
  const { isAdmin } = useAuth();
  const { sets, statsMap, collections, joins, loading, reload } = useMySets();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [manageOpen, setManageOpen] = useState(false);
  const [dialog, setDialog] = useState<{ action: SetRowAction; set: MySet } | null>(null);

  const hasCollections = collections.length > 0;
  // A stale "collection" choice falls back once the last collection is gone.
  const effectiveGroupBy: GroupBy = hasCollections ? groupBy : "year";

  const groups = useMemo(() => {
    const visible = filterSets(sets, statsMap, { search, sport: "all", completion: "all" });
    return effectiveGroupBy === "collection"
      ? groupSetsByCollection(visible, collections, joins)
      : groupSetsByYear(visible);
  }, [sets, statsMap, search, effectiveGroupBy, collections, joins]);

  function renderRow(set: MySet, label: string, nested: boolean) {
    return (
      <SetListRow
        key={set.id}
        set={set}
        label={label}
        nested={nested}
        stats={statsMap.get(set.id)}
        selected={set.id === selectedId}
        isAdmin={isAdmin}
        onSelect={onSelect}
        onAction={(action, s) => setDialog({ action, set: s })}
        onManageCollections={() => setManageOpen(true)}
      />
    );
  }

  function closeDialog(open: boolean) {
    if (!open) setDialog(null);
  }

  function handleGone(setId: string) {
    void reload();
    if (setId === selectedId) navigate("/sets");
  }

  return (
    <div className="space-y-3 px-2 pb-4">
      {hasCollections ? (
        <div className="flex items-center gap-1">
          <div className="flex flex-1 rounded-md border bg-muted p-0.5" role="group" aria-label="Group sets by">
            {GROUP_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={effectiveGroupBy === opt.value}
                onClick={() => onGroupByChange(opt.value)}
                className={cn(
                  "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                  effectiveGroupBy === opt.value
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Manage collections"
            title="Manage collections"
            onClick={() => setManageOpen(true)}
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="px-2 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          New collection…
        </button>
      )}

      <Input
        placeholder="Filter sets"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-8"
      />

      {loading && sets.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">Loading...</p>
      ) : sets.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">
          No sets yet.{" "}
          <Link to="/library" className="underline underline-offset-2 hover:text-foreground">
            Browse Library
          </Link>
        </p>
      ) : groups.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">No sets match.</p>
      ) : (
        groups.map((group) => (
          <section key={group.key}>
            <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.label}
              {effectiveGroupBy === "collection" && group.key !== "uncollected" && (
                <span className="font-normal normal-case tracking-normal">
                  {" · "}
                  {collectionSummary(group.sets, statsMap)}
                </span>
              )}
            </h3>
            <div className="space-y-0.5">
              {/* Under a year, sets gather by product so the product name is said once. Collections and
                  the standalone group mix products, so their rows keep the whole name. */}
              {effectiveGroupBy === "year" && /^\d{4}$/.test(group.key)
                ? groupSetsByProduct(group.sets, Number(group.key)).map((product) => (
                    <div key={product.key}>
                      {product.label && (
                        <p className="truncate px-2 pb-0.5 pt-1.5 text-sm font-semibold">{product.label}</p>
                      )}
                      {product.rows.map(({ set, label }) => renderRow(set, label, product.label !== null))}
                    </div>
                  ))
                : group.sets.map((set) => renderRow(set, setRowName(set), false))}
            </div>
          </section>
        ))
      )}

      <ManageCollectionsDialog open={manageOpen} onOpenChange={setManageOpen} />
      <RemoveSetDialog
        open={dialog?.action === "remove"}
        onOpenChange={closeDialog}
        set={dialog?.action === "remove" ? dialog.set : null}
        onRemoved={handleGone}
      />
      {isAdmin && (
        <>
          <SetFormDialog
            open={dialog?.action === "edit"}
            onOpenChange={closeDialog}
            set={dialog?.action === "edit" ? dialog.set : null}
            onSuccess={() => void reload()}
          />
          <CoverImageDialog
            open={dialog?.action === "cover"}
            onOpenChange={closeDialog}
            set={dialog?.action === "cover" ? dialog.set : null}
            onSuccess={() => void reload()}
          />
          <DeleteLibrarySetDialog
            open={dialog?.action === "delete"}
            onOpenChange={closeDialog}
            set={dialog?.action === "delete" ? dialog.set : null}
            onDeleted={handleGone}
          />
        </>
      )}
    </div>
  );
}
