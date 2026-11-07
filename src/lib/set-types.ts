import type { Database } from "@/integrations/supabase/types";

export type SetType = Database["public"]["Enums"]["set_type"];

export const SET_TYPE_LABELS: Record<SetType, string> = {
  base: "Base",
  insert: "Insert",
  rainbow: "Rainbow",
  multi_year_insert: "Multi-year",
};

export function isMultiYear(t: SetType): boolean {
  return t === "multi_year_insert";
}

export function isRainbow(t: SetType): boolean {
  return t === "rainbow";
}

// These types are not tied to a single product year's checklist.
export function isStandaloneType(t: SetType): boolean {
  return isMultiYear(t) || isRainbow(t);
}
