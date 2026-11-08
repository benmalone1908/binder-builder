import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { useLibrarySets } from "@/hooks/useLibrarySets";
import { useAddToMySets } from "@/hooks/useAddToMySets";
import { DEFAULT_LIBRARY_FILTERS, filterLibrarySets, type LibraryFilters } from "@/lib/library-filters";
import { Button } from "@/components/ui/button";
import { TwoPane } from "@/components/layout/TwoPane";
import { SetWizard } from "@/components/admin/SetWizard";
import { LibraryListPane } from "@/components/library/LibraryListPane";
import { LibraryBrowse } from "@/components/library/LibraryBrowse";
import { LibrarySetDetail } from "@/components/library/LibrarySetDetail";
import { LoadErrorPanel } from "@/components/sets/LoadErrorPanel";

// Separate from My Sets so collapsing one list doesn't collapse the other.
const COLLAPSED_KEY = "bindered.libraryPaneCollapsed";

// Storage can throw in private windows or with site data blocked; the pane just starts expanded.
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, String(value));
  } catch {
    // Not persisting is acceptable; the toggle still works for this session.
  }
}

export default function Library() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { sets: mySets } = useMySets();
  const { sets, cardCounts, countsFailed, loading, error, reload } = useLibrarySets();
  const { add, addingId } = useAddToMySets();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [filters, setFilters] = useState<LibraryFilters>(DEFAULT_LIBRARY_FILTERS);
  const [formOpen, setFormOpen] = useState(false);

  const selectedId = id ?? null;
  const filtered = useMemo(() => filterLibrarySets(sets, filters), [sets, filters]);
  const inMySets = useMemo(() => new Set(mySets.map((s) => s.id)), [mySets]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    writeCollapsed(next);
  }

  const openSet = (setId: string) => navigate(`/library/${setId}`);

  let body;
  if (selectedId) {
    body = <LibrarySetDetail key={selectedId} setId={selectedId} onLibraryChanged={() => void reload()} />;
  } else if (error) {
    body = <LoadErrorPanel message={error} onRetry={() => void reload()} />;
  } else if (loading && sets.length === 0) {
    body = <p className="text-muted-foreground">Loading library...</p>;
  } else {
    body = (
      <LibraryBrowse
        sets={filtered}
        cardCounts={cardCounts}
        countsFailed={countsFailed}
        onOpen={openSet}
        onAdd={(setId) => void add(setId)}
        inMySets={inMySets}
        addingId={addingId}
      />
    );
  }

  return (
    <>
      <TwoPane
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        left={
          <LibraryListPane
            sets={sets}
            cardCounts={cardCounts}
            countsFailed={countsFailed}
            loading={loading}
            selectedId={selectedId}
            onSelect={openSet}
            filters={filters}
            onFiltersChange={setFilters}
          />
        }
        right={
          <div className="space-y-4">
            {isAdmin && (
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setFormOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  New set
                </Button>
              </div>
            )}
            {body}
          </div>
        }
      />
      {isAdmin && (
        <SetWizard
          open={formOpen}
          onOpenChange={setFormOpen}
          set={null}
          onDone={(setId) => {
            void reload();
            openSet(setId);
          }}
        />
      )}
    </>
  );
}
