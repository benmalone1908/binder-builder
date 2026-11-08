import { setDisplayName } from "@/lib/set-display";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";
import { addSetToMySets } from "@/data/user-sets";
import { Button } from "@/components/ui/button";

interface SetNotInCollectionProps {
  setId: string;
  onAdded(): void;
  onMissing(): void;
}

// Deep links (shared URLs, search results) can point at library sets the user hasn't added yet.
export function SetNotInCollection({ setId, onAdded, onMissing }: SetNotInCollectionProps) {
  const { user } = useAuth();
  const [set, setSet] = useState<Tables<"library_sets"> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSet(null);
    void (async () => {
      const { data, error } = await supabase.from("library_sets").select("*").eq("id", setId).maybeSingle();
      if (cancelled) return;
      if (error) console.error("Library set lookup error:", error);
      if (data) setSet(data);
      else onMissing();
    })();
    return () => {
      cancelled = true;
    };
    // onMissing is a navigation callback; re-running the lookup when its identity changes would refetch for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId]);

  async function handleAdd() {
    if (!user) return;
    setBusy(true);
    const { error } = await addSetToMySets(user.id, setId);
    setBusy(false);
    if (error) {
      toast.error("Couldn't add set: " + error.message);
      return;
    }
    onAdded();
  }

  if (!set) return <p className="text-muted-foreground">Loading...</p>;

  return (
    <div className="mx-auto max-w-md space-y-3 py-12 text-center">
      <h2 className="text-lg font-semibold">
        {setDisplayName(set)}
      </h2>
      <p className="text-muted-foreground">This set isn't in your collection</p>
      <Button onClick={() => void handleAdd()} disabled={busy}>
        Add to my sets
      </Button>
    </div>
  );
}
