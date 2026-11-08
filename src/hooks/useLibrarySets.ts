import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isStandaloneType } from "@/lib/set-types";

type LibrarySet = Tables<"library_sets">;

export interface UseLibrarySetsResult {
  sets: LibrarySet[];
  cardCounts: Map<string, number>;
  loading: boolean;
  reload(): Promise<void>;
}

const PAGE_SIZE = 1000;

// Rainbow and multi-year sets are built per collector, not browsed as catalog products.
export function useLibrarySets(): UseLibrarySetsResult {
  const [sets, setSets] = useState<LibrarySet[]>([]);
  const [cardCounts, setCardCounts] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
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
      if (error) console.error("Library sets query error:", error);
      const listed = (data ?? []).filter((s) => !isStandaloneType(s.set_type));
      const ids = listed.map((s) => s.id);

      const counts = new Map<string, number>();
      if (ids.length > 0) {
        // Supabase caps a response at 1000 rows, so page until a short page comes back.
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const page = await supabase
            .from("library_checklist_items")
            .select("id, library_set_id")
            .in("library_set_id", ids)
            .order("id")
            .range(offset, offset + PAGE_SIZE - 1);
          if (page.error || !page.data) {
            if (page.error) console.error("Library card count query error:", page.error);
            break;
          }
          for (const row of page.data) {
            counts.set(row.library_set_id, (counts.get(row.library_set_id) ?? 0) + 1);
          }
          if (page.data.length < PAGE_SIZE) break;
        }
      }

      if (token !== loadToken.current) return;
      setSets(listed);
      setCardCounts(counts);
    } catch (err) {
      console.error("Library load error:", err);
    }
    if (token === loadToken.current) setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { sets, cardCounts, loading, reload };
}
