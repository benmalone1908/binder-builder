import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { addSetToMySets } from "@/data/user-sets";

export function useAddToMySets() {
  const { user } = useAuth();
  const { reload } = useMySets();
  const [addingId, setAddingId] = useState<string | null>(null);

  async function add(librarySetId: string) {
    if (!user) return;
    setAddingId(librarySetId);
    try {
      const { error, alreadyAdded } = await addSetToMySets(user.id, librarySetId);
      if (alreadyAdded) {
        toast.info("Set already in your collection");
      } else if (error) {
        toast.error("Failed to add set");
        console.error(error);
      } else {
        toast.success("Set added to your collection!");
      }
      // "Already added" reloads too: it means the local My Sets list was stale.
      if (!error) await reload();
    } finally {
      // Cleared after the reload so the Add button doesn't flash back before the badge appears.
      setAddingId(null);
    }
  }

  return { add, addingId };
}
