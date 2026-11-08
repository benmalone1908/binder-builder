import type { Tables } from "@/integrations/supabase/types";
import type { Sport } from "@/lib/sports";

export interface LibraryFilters {
  sport: Sport;
  search: string;
  year: number | "all";
  brand: string | "all";
  type: "all" | "base" | "insert";
}

export const DEFAULT_LIBRARY_FILTERS: LibraryFilters = {
  sport: "baseball",
  search: "",
  year: "all",
  brand: "all",
  type: "all",
};

export function filterLibrarySets<T extends Tables<"library_sets">>(sets: T[], filters: LibraryFilters): T[] {
  const term = filters.search.trim().toLowerCase();
  return sets.filter((s) => {
    if (s.sport !== filters.sport) return false;
    if (filters.year !== "all" && s.year !== filters.year) return false;
    if (filters.brand !== "all" && s.brand !== filters.brand) return false;
    if (filters.type !== "all" && s.set_type !== filters.type) return false;
    if (!term) return true;
    return [s.name, s.brand, s.product_line, s.insert_set_name ?? ""].some((f) => f.toLowerCase().includes(term));
  });
}
