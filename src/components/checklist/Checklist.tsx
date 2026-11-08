import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { arrayMove } from "@dnd-kit/sortable";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { useChecklist } from "@/hooks/useChecklist";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SetFormDialog } from "@/components/sets/SetFormDialog";
import { NotesDialog } from "@/components/sets/NotesDialog";
import { exportChecklistToCSV } from "@/lib/csv-export";
import {
  computeStats,
  filterChecklistItems,
  groupByYear,
  sortChecklistItems,
  type ChecklistItem,
  type YearGroup,
} from "@/lib/checklist";
import { isMultiYear as isMultiYearType, isRainbow as isRainbowType } from "@/lib/set-types";
import { STATUS_LABELS, type CardStatus, type StatusFilter } from "@/lib/status";
import { ChecklistHeader } from "./ChecklistHeader";
import { ChecklistToolbar } from "./ChecklistToolbar";
import { ChecklistRow } from "./ChecklistRow";
import { YearGroupSection } from "./YearGroupSection";
import { ParallelList } from "./ParallelList";
import { ImportChecklistDialog } from "./ImportChecklistDialog";
import { EditChecklistItemDialog } from "./EditChecklistItemDialog";
import { AddCardDialog } from "./AddCardDialog";
import { AddParallelDialog } from "./AddParallelDialog";
import { SerialNumberDialog } from "./SerialNumberDialog";
import { BulkStatusDialog } from "./BulkStatusDialog";
import { ChangeYearDialog } from "./ChangeYearDialog";

export interface ChecklistProps {
  setId: string;
  readOnly?: boolean;
  highlightItemId?: string | null;
  headerActions?: ReactNode;
  showNotes?: boolean;
  // Lets a page holding its own copy of library data (the Library list) refresh after an admin edit.
  onLibraryChanged?: () => void;
}

const LEAVE_MS = 500;
const HIGHLIGHT_MS = 3000;
const CARD_COLUMNS = 6;

export function Checklist({
  setId,
  readOnly = false,
  highlightItemId,
  headerActions,
  showNotes = true,
  onLibraryChanged,
}: ChecklistProps) {
  const { user, isAdmin } = useAuth();
  const { reload: reloadMySets } = useMySets();
  const { set, userSet, items, loading, notFound, loadError, reload, updateStatus, patchItems } =
    useChecklist(setId);
  const canEdit = isAdmin && !readOnly;

  const [search, setSearch] = useState("");
  // Library browsing shows the whole checklist; "need" only makes sense for the user's own sets.
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(readOnly ? "all" : "need");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [leavingIds, setLeavingIds] = useState<Set<string>>(new Set());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const lastClickedIdRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const leaveTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const handledHighlight = useRef<string | null>(null);

  const [editSetOpen, setEditSetOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [addParallelOpen, setAddParallelOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ChecklistItem | null>(null);
  const [bulkPasteOpen, setBulkPasteOpen] = useState(false);
  const [changeYearOpen, setChangeYearOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [serialItem, setSerialItem] = useState<ChecklistItem | null>(null);

  // Selection is dropped on every view change so bulk actions never hit rows the user can't see.
  const changeView = useCallback((nextSearch: string, nextFilter: StatusFilter) => {
    setSearch(nextSearch);
    setStatusFilter(nextFilter);
    setSelectedIds(new Set());
  }, []);

  useEffect(() => {
    const timers = leaveTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const setType = set?.set_type ?? "base";
  const multiYear = isMultiYearType(setType);
  const rainbow = isRainbowType(setType);

  const stats = useMemo(() => computeStats(items), [items]);
  const sortedAll = useMemo(() => sortChecklistItems(items, setType), [items, setType]);
  const matchingIds = useMemo(
    () => new Set(filterChecklistItems(items, { search, status: statusFilter }).map((i) => i.id)),
    [items, search, statusFilter],
  );
  // Rows that just left the view stay rendered for the fade-out.
  const visible = useMemo(
    () => sortedAll.filter((i) => matchingIds.has(i.id) || leavingIds.has(i.id)),
    [sortedAll, matchingIds, leavingIds],
  );

  // Every year keeps a header (with whole-year stats) even when none of its rows are in view.
  const yearGroups = useMemo<YearGroup[]>(() => {
    if (!multiYear) return [];
    const shown = new Map(groupByYear(visible, items).map((g) => [g.year, g.groups]));
    return groupByYear(sortedAll, items).map((g) => ({ ...g, groups: shown.get(g.year) ?? [] }));
  }, [multiYear, visible, sortedAll, items]);

  // Expansion resets whenever the view changes; manual toggles hold until then.
  const expansionKey = `${statusFilter}|${search}|${set ? "ready" : "waiting"}`;
  const [expansion, setExpansion] = useState({ key: "", years: new Set<number | null>() });
  let expandedYears = expansion.years;
  if (expansion.key !== expansionKey) {
    expandedYears = new Set(items.filter((i) => matchingIds.has(i.id)).map((i) => i.year));
    setExpansion({ key: expansionKey, years: expandedYears });
  }

  const visibleRows = useMemo(
    () =>
      multiYear
        ? yearGroups.flatMap((g) => (expandedYears.has(g.year) ? g.groups.flatMap((pg) => pg.items) : []))
        : visible,
    [multiYear, yearGroups, expandedYears, visible],
  );

  useEffect(() => {
    if (!highlightItemId || !set || handledHighlight.current === highlightItemId) return;
    const target = items.find((i) => i.id === highlightItemId);
    if (!target) return;
    handledHighlight.current = highlightItemId;
    if (!matchingIds.has(target.id)) {
      changeView("", "all");
    } else if (multiYear && !expandedYears.has(target.year)) {
      setExpansion((prev) => ({ ...prev, years: new Set(prev.years).add(target.year) }));
    }
    setHighlightedId(target.id);
  }, [highlightItemId, set, items, matchingIds, multiYear, expandedYears, changeView]);

  useEffect(() => {
    if (!highlightedId) return;
    const row = rootRef.current?.querySelector<HTMLElement>(`[data-item-id="${highlightedId}"]`);
    // jsdom has no scrollIntoView.
    row?.scrollIntoView?.({ block: "center" });
    const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  const stillShown = useCallback(
    (item: ChecklistItem, status: CardStatus) =>
      filterChecklistItems([{ ...item, status }], { search, status: statusFilter }).length > 0,
    [search, statusFilter],
  );

  function markLeaving(ids: string[]) {
    if (ids.length === 0) return;
    setLeavingIds((prev) => new Set([...prev, ...ids]));
    const timer = setTimeout(() => {
      leaveTimers.current.delete(timer);
      setLeavingIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }, LEAVE_MS);
    leaveTimers.current.add(timer);
  }

  async function changeStatus(item: ChecklistItem, next: CardStatus, serial?: string | null) {
    const previous = item.status;
    const previousSerial = item.serial_owned;
    const ok = await updateStatus([item.id], next, serial);
    if (!ok) return false;
    if (previous === next) {
      // Only the serial changed (editing an owned card's serial), so there is no status to undo.
      toast.success("Serial saved");
      return true;
    }
    if (!stillShown(item, next)) {
      markLeaving([item.id]);
      setSelectedIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const nextIds = new Set(prev);
        nextIds.delete(item.id);
        return nextIds;
      });
    }
    toast(`Marked ${STATUS_LABELS[next]}`, {
      action: {
        label: "Undo",
        onClick: () => {
          // A serial written with this change is put back too, or Undo leaves a stray serial on a Need card.
          void (serial === undefined
            ? updateStatus([item.id], previous)
            : updateStatus([item.id], previous, previousSerial));
        },
      },
    });
    return true;
  }

  function handleRowStatus(id: string, next: CardStatus) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (next === "owned" && item.parallel_print_run) {
      setSerialItem(item);
      return;
    }
    // A card that is no longer owned can't keep the serial of the copy the user had.
    void changeStatus(item, next, item.status === "owned" && next !== "owned" ? null : undefined);
  }

  async function markMany(ids: string[], status: CardStatus) {
    if (ids.length === 0) return;
    const byId = new Map(items.map((i) => [i.id, i]));
    const snapshot = ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [{ id, status: item.status, serial: item.serial_owned }] : [];
    });
    const ok = await updateStatus(ids, status, status === "owned" ? undefined : null);
    if (!ok) return;
    markLeaving(ids.filter((id) => byId.has(id) && !stillShown(byId.get(id)!, status)));
    setSelectedIds(new Set());
    toast(`Marked ${ids.length} cards ${STATUS_LABELS[status]}`, {
      action: { label: "Undo", onClick: () => void restoreStatuses(snapshot) },
    });
  }

  // One write per distinct (status, serial) pair, so a bulk Undo is a handful of upserts, not one per card.
  async function restoreStatuses(snapshot: Array<{ id: string; status: CardStatus; serial: string | null }>) {
    const groups = new Map<string, { status: CardStatus; serial: string | null; ids: string[] }>();
    for (const entry of snapshot) {
      const key = JSON.stringify([entry.status, entry.serial]);
      const group = groups.get(key) ?? { status: entry.status, serial: entry.serial, ids: [] };
      group.ids.push(entry.id);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (!(await updateStatus(group.ids, group.status, group.serial))) return;
    }
  }

  async function applyBulkPaste(ids: string[], status: CardStatus) {
    const ok = await updateStatus(ids, status);
    if (ok) {
      const byId = new Map(items.map((i) => [i.id, i]));
      markLeaving(ids.filter((id) => byId.has(id) && !stillShown(byId.get(id)!, status)));
    }
    return ok;
  }

  function handleSelectChange(itemId: string, selected: boolean, shiftKey: boolean) {
    const anchor = lastClickedIdRef.current;
    lastClickedIdRef.current = itemId;
    let ids = [itemId];
    if (shiftKey && anchor) {
      const a = visibleRows.findIndex((i) => i.id === anchor);
      const b = visibleRows.findIndex((i) => i.id === itemId);
      if (a !== -1 && b !== -1) {
        ids = visibleRows.slice(Math.min(a, b), Math.max(a, b) + 1).map((i) => i.id);
      }
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (selected ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  const afterLibraryChange = useCallback(async () => {
    await reload();
    void reloadMySets();
    onLibraryChanged?.();
  }, [reload, reloadMySets, onLibraryChanged]);

  async function handleDeleteSelected() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const { error } = await supabase.from("library_checklist_items").delete().in("id", ids);
    if (error) {
      toast.error("Failed to delete: " + error.message);
      return;
    }
    const removed = new Set(ids);
    patchItems((prev) => prev.filter((i) => !removed.has(i.id)));
    setSelectedIds(new Set());
    toast.success(`Deleted ${ids.length} cards`);
    void reloadMySets();
  }

  async function handleChangeYear(year: number) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const { error } = await supabase.from("library_checklist_items").update({ year }).in("id", ids);
    if (error) {
      toast.error("Failed to update year: " + error.message);
      return;
    }
    const changed = new Set(ids);
    patchItems((prev) => prev.map((i) => (changed.has(i.id) ? { ...i, year } : i)));
    setSelectedIds(new Set());
    toast.success(`Updated ${ids.length} cards to year ${year}`);
    void reloadMySets();
  }

  // Orders the whole set, not just the visible rows, so hidden parallels keep distinct positions.
  async function handleReorder(activeId: string, overId: string) {
    const from = sortedAll.findIndex((i) => i.id === activeId);
    const to = sortedAll.findIndex((i) => i.id === overId);
    if (from === -1 || to === -1) return;
    const reordered = arrayMove(sortedAll, from, to);
    try {
      for (const [index, item] of reordered.entries()) {
        const { error } = await supabase
          .from("library_checklist_items")
          .update({ display_order: index })
          .eq("id", item.id);
        if (error) throw error;
      }
      await reload();
      toast.success("Order updated");
    } catch (error) {
      console.error("Failed to update order:", error);
      toast.error("Failed to update order");
    }
  }

  if (loading && !set) return <p className="text-muted-foreground">Loading...</p>;
  if (loadError) return <p className="text-muted-foreground">Couldn't load this set.</p>;
  if (notFound || !set) return <p className="text-muted-foreground">Set not found.</p>;

  const imageSearchContext = `${set.year} ${set.brand} ${set.product_line}`;

  function renderRow(item: ChecklistItem, dragHandle?: ReactNode) {
    return (
      <ChecklistRow
        key={item.id}
        item={item}
        variant={rainbow ? "parallel" : "card"}
        isAdmin={isAdmin}
        readOnly={readOnly}
        selected={selectedIds.has(item.id)}
        onSelectChange={handleSelectChange}
        onStatusChange={handleRowStatus}
        onFieldChange={
          canEdit
            ? (id, field, value) =>
                patchItems((prev) => prev.map((i) => (i.id === id ? { ...i, [field]: value || null } : i)))
            : undefined
        }
        onEdit={canEdit ? setEditingItem : undefined}
        onSerialClick={readOnly ? undefined : setSerialItem}
        leaving={leavingIds.has(item.id)}
        highlighted={highlightedId === item.id}
        dragHandle={dragHandle}
        imageSearchContext={imageSearchContext}
      />
    );
  }

  const allVisibleSelected = visibleRows.length > 0 && visibleRows.every((i) => selectedIds.has(i.id));
  const cardTableHeader = (
    <TableHeader>
      <TableRow className="bg-muted/30">
        <TableHead className="h-8 w-8 px-2">
          {!readOnly && (
            <Checkbox
              aria-label="Select all shown"
              checked={allVisibleSelected}
              onCheckedChange={(checked) =>
                setSelectedIds(checked ? new Set(visibleRows.map((i) => i.id)) : new Set())
              }
              className="h-4 w-4"
            />
          )}
        </TableHead>
        <TableHead className="h-8 w-20 px-2 text-xs">#</TableHead>
        <TableHead className="h-8 px-2 text-xs">Player</TableHead>
        <TableHead className="h-8 w-28 px-2 text-xs">Serial</TableHead>
        <TableHead className="h-8 w-48 px-2 text-xs">Status</TableHead>
        <TableHead className="h-8 w-20 px-2" />
      </TableRow>
    </TableHeader>
  );

  let body: ReactNode;
  if (items.length === 0) {
    body = (
      <div className="rounded-lg border bg-muted/20 py-16 text-center">
        <p className="mb-4 text-muted-foreground">No cards in this set yet.</p>
        {canEdit && (
          <Button onClick={() => setImportOpen(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import cards
          </Button>
        )}
      </div>
    );
  } else if (visible.length === 0) {
    body = <p className="py-8 text-center text-sm text-muted-foreground">Nothing left to find in this view.</p>;
  } else if (rainbow) {
    body = (
      <ParallelList
        items={visible}
        dragEnabled={canEdit}
        readOnly={readOnly}
        allSelected={allVisibleSelected}
        onSelectAll={(checked) => setSelectedIds(checked ? new Set(visibleRows.map((i) => i.id)) : new Set())}
        onReorder={handleReorder}
        renderRow={renderRow}
      />
    );
  } else if (multiYear) {
    body = (
      <Table>
        {cardTableHeader}
        {yearGroups.map((g) => (
          <YearGroupSection
            key={g.year ?? "none"}
            group={g}
            expanded={expandedYears.has(g.year)}
            onToggle={(year) =>
              setExpansion((prev) => {
                const years = new Set(prev.years);
                if (years.has(year)) years.delete(year);
                else years.add(year);
                return { ...prev, years };
              })
            }
            colSpan={CARD_COLUMNS}
            renderRow={(item) => renderRow(item)}
          />
        ))}
      </Table>
    );
  } else {
    body = (
      <Table>
        {cardTableHeader}
        <TableBody>{visible.map((item) => renderRow(item))}</TableBody>
      </Table>
    );
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <ChecklistHeader
        set={set}
        items={items}
        stats={stats}
        // Read-only hides card editing, but admins still curate the set itself (e.g. from the Library).
        isAdmin={isAdmin}
        onNotes={() => setNotesOpen(true)}
        onEditSet={() => setEditSetOpen(true)}
        headerActions={headerActions}
        showNotes={showNotes}
      />

      {items.length > 0 && (
        <ChecklistToolbar
          search={search}
          onSearchChange={(v) => changeView(v, statusFilter)}
          statusFilter={statusFilter}
          onStatusFilterChange={(v) => changeView(search, v)}
          stats={stats}
          selectedCount={selectedIds.size}
          onClearSelection={() => setSelectedIds(new Set())}
          onMarkSelected={(s) => void markMany(Array.from(selectedIds), s)}
          isAdmin={canEdit}
          isMultiYear={multiYear}
          isRainbow={rainbow}
          readOnly={readOnly}
          onExport={() => exportChecklistToCSV(set.name, sortedAll)}
          onBulkPaste={() => setBulkPasteOpen(true)}
          onMarkAllShown={(s) => void markMany(visibleRows.filter((i) => !leavingIds.has(i.id)).map((i) => i.id), s)}
          onAddCard={() => setAddCardOpen(true)}
          onImport={() => setImportOpen(true)}
          onAddParallel={() => setAddParallelOpen(true)}
          onChangeYear={() => setChangeYearOpen(true)}
          onDeleteSelected={() => setDeleteOpen(true)}
          onExpandAll={() => setExpansion((prev) => ({ ...prev, years: new Set(yearGroups.map((g) => g.year)) }))}
          onCollapseAll={() => setExpansion((prev) => ({ ...prev, years: new Set() }))}
        />
      )}

      {body}

      <NotesDialog
        open={notesOpen}
        onOpenChange={setNotesOpen}
        userId={user?.id ?? null}
        librarySetId={set.id}
        setName={set.name}
        initialNotes={userSet?.notes ?? null}
        onSuccess={() => void afterLibraryChange()}
      />

      {!readOnly && (
        <>
          <BulkStatusDialog
            open={bulkPasteOpen}
            onOpenChange={setBulkPasteOpen}
            items={items}
            onApply={applyBulkPaste}
          />
          <SerialNumberDialog
            open={serialItem !== null}
            onOpenChange={(open) => !open && setSerialItem(null)}
            parallel={serialItem?.parallel ?? null}
            printRun={serialItem?.parallel_print_run ?? null}
            onSave={(serial) => (serialItem ? changeStatus(serialItem, "owned", serial) : Promise.resolve(false))}
            onSkip={() => (serialItem ? changeStatus(serialItem, "owned", null) : Promise.resolve(false))}
          />
        </>
      )}

      {isAdmin && (
        <SetFormDialog
          open={editSetOpen}
          onOpenChange={setEditSetOpen}
          set={set}
          onSuccess={() => void afterLibraryChange()}
        />
      )}

      {canEdit && (
        <>
          <ImportChecklistDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            setId={set.id}
            setType={set.set_type}
            isMultiYear={multiYear}
            onSuccess={() => void afterLibraryChange()}
          />
          <EditChecklistItemDialog
            open={editingItem !== null}
            onOpenChange={(open) => !open && setEditingItem(null)}
            item={editingItem}
            isMultiYear={multiYear}
            onSuccess={() => void afterLibraryChange()}
          />
          {!rainbow && (
            <AddCardDialog
              open={addCardOpen}
              onOpenChange={setAddCardOpen}
              setId={set.id}
              isMultiYear={multiYear}
              onSuccess={() => void afterLibraryChange()}
            />
          )}
          {rainbow && items.length > 0 && (
            <AddParallelDialog
              open={addParallelOpen}
              onOpenChange={setAddParallelOpen}
              setId={set.id}
              cardNumber={items[0].card_number}
              playerName={items[0].player_name}
              team={items[0].team}
              onSuccess={() => void afterLibraryChange()}
            />
          )}
          <ChangeYearDialog
            open={changeYearOpen}
            onOpenChange={setChangeYearOpen}
            selectedCount={selectedIds.size}
            onConfirm={(year) => void handleChangeYear(year)}
          />
          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {selectedIds.size} cards?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes them from the library checklist for everyone. It cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void handleDeleteSelected()}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}
