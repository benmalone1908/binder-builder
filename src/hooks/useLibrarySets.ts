import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isStandaloneType } from "@/lib/set-types";

type LibrarySet = Tables<"library_sets">;

export interface UseLibrarySetsResult {
  sets: LibrarySet[];
  cardCounts: Map<string, number>;
  // True when card counts could not be loaded; callers show "—" rather than a misleading 0.
  countsFailed: boolean;
  loading: boolean;
  // Set when the set list itself failed to load, so callers don't show an empty catalog.
  error: string | null;
  reload(): Promise<void>;
}

const PAGE_SIZE = 1000;

export interface UseLibrarySetsOptions {
  // The admin set library manages every row, including the types hidden from browsing.
  includeAll?: boolean;
}

// Rainbow and multi-year sets are built per collector, not browsed as catalog products.
export function useLibrarySets({ includeAll = false }: UseLibrarySetsOptions = {}): UseLibrarySetsResult {
  const [sets, setSets] = useState<LibrarySet[]>([]);
  const [cardCounts, setCardCounts] = useState<Map<string, number>>(new Map());
  const [countsFailed, setCountsFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A slow earlier load must not overwrite a newer one (e.g. after an admin creates a set).
  const loadToken = useRef(0);

  const reload = useCallback(async () => {
    const token = ++loadToken.current;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("library_sets")
        .select("*")
        .order("year", { ascending: false });
      if (error || !data) {
        console.error("Library sets query error:", error);
        if (token === loadToken.current) {
          setError("Couldn't load the library.");
          setLoading(false);
        }
        return;
      }
      const listed = includeAll ? data : data.filter((s) => !isStandaloneType(s.set_type));
      const listedIds = new Set(listed.map((s) => s.id));

      let counts = new Map<string, number>();
      let failed = false;
      if (listedIds.size > 0) {
        // No .in() filter: hundreds of set ids can overflow the request URL. Filter client-side instead.
        // Supabase caps a response at 1000 rows, so page until a short page comes back.
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const page = await supabase
            .from("library_checklist_items")
            .select("library_set_id")
            .order("id")
            .range(offset, offset + PAGE_SIZE - 1);
          if (page.error || !page.data) {
            console.error("Library card count query error:", page.error);
            // Partial counts would show real sets as "0 cards"; show none instead.
            counts = new Map();
            failed = true;
            break;
          }
          for (const row of page.data) {
            if (!listedIds.has(row.library_set_id)) continue;
            counts.set(row.library_set_id, (counts.get(row.library_set_id) ?? 0) + 1);
          }
          if (page.data.length < PAGE_SIZE) break;
        }
      }

      if (token !== loadToken.current) return;
      setSets(listed);
      setCardCounts(counts);
      setCountsFailed(failed);
      setError(null);
    } catch (err) {
      console.error("Library load error:", err);
      if (token === loadToken.current) setError("Couldn't load the library.");
    }
    if (token === loadToken.current) setLoading(false);
  }, [includeAll]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { sets, cardCounts, countsFailed, loading, error, reload };
}
