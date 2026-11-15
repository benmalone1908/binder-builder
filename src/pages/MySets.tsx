import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMySets } from "@/contexts/MySetsContext";
import type { GroupBy } from "@/lib/set-grouping";
import { TwoPane } from "@/components/layout/TwoPane";
import { SetListPane } from "@/components/sets/SetListPane";
import { Checklist } from "@/components/checklist/Checklist";
import { SetNotInCollection } from "@/components/sets/SetNotInCollection";
import { SetOverview } from "@/components/sets/SetOverview";
import { LoadErrorPanel } from "@/components/sets/LoadErrorPanel";

const COLLAPSED_KEY = "bindered.setPaneCollapsed";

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

export default function MySets() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setsById, loading, error, reload } = useMySets();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [groupBy, setGroupBy] = useState<GroupBy>("year");

  const selectedId = id ?? null;

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    writeCollapsed(next);
  }

  let right;
  if (!selectedId) {
    right = (
      <SetOverview
        groupBy={groupBy}
        onOpenSet={(setId) => navigate(`/sets/${setId}`)}
        onOpenCard={(setId, itemId) => navigate(`/sets/${setId}?card=${encodeURIComponent(itemId)}`)}
      />
    );
  } else if (setsById.has(selectedId)) {
    right = <Checklist key={selectedId} setId={selectedId} highlightItemId={searchParams.get("card")} />;
  } else if (error) {
    // A failed load proves nothing about membership, so don't offer to add the set.
    right = <LoadErrorPanel message={error} onRetry={() => void reload()} />;
  } else if (loading) {
    // Until My Sets has loaded, an absent id doesn't mean the set isn't the user's.
    right = <p className="text-muted-foreground">Loading...</p>;
  } else {
    right = (
      <SetNotInCollection
        setId={selectedId}
        onAdded={() => void reload()}
        onMissing={() => navigate("/sets", { replace: true })}
      />
    );
  }

  return (
    <TwoPane
      collapsed={collapsed}
      onToggleCollapsed={toggleCollapsed}
      left={
        <SetListPane
          selectedId={selectedId}
          onSelect={(setId) => navigate(`/sets/${setId}`)}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
        />
      }
      right={right}
    />
  );
}
