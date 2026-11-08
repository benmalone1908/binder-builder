import { Check, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useMySets } from "@/contexts/MySetsContext";
import { useAddToMySets } from "@/hooks/useAddToMySets";
import { Button } from "@/components/ui/button";
import { Checklist } from "@/components/checklist/Checklist";

interface LibrarySetDetailProps {
  setId: string;
  onLibraryChanged?: () => void;
}

export function LibrarySetDetail({ setId, onLibraryChanged }: LibrarySetDetailProps) {
  const { sets } = useMySets();
  const { add, addingId } = useAddToMySets();
  const inMySets = sets.some((s) => s.id === setId);

  const headerActions = inMySets ? (
    <Button asChild variant="outline" size="sm">
      <Link to={`/sets/${setId}`}>
        <Check className="mr-1.5 h-3.5 w-3.5" />
        In my sets · Open
      </Link>
    </Button>
  ) : (
    <Button size="sm" disabled={addingId === setId} onClick={() => void add(setId)}>
      <Plus className="mr-1.5 h-3.5 w-3.5" />
      Add to my sets
    </Button>
  );

  // No Notes: notes live on the user's copy of the set, which may not exist yet.
  return (
    <Checklist
      setId={setId}
      readOnly
      showNotes={false}
      headerActions={headerActions}
      onLibraryChanged={onLibraryChanged}
    />
  );
}
