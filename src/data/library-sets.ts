import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import type { SetFormValues } from "@/lib/schemas";
import type { Sport } from "@/lib/sports";

type LibrarySet = Tables<"library_sets">;

export function setFormDefaults(set?: LibrarySet | null): SetFormValues {
  if (!set) {
    return {
      sport: "baseball",
      name: "",
      year: new Date().getFullYear(),
      brand: "",
      product_line: "",
      set_type: "base",
      insert_set_name: "",
      cover_image_url: "",
      notes: "",
    };
  }
  return {
    sport: (set.sport as Sport) || "baseball",
    name: set.name,
    year: set.year,
    brand: set.brand,
    product_line: set.product_line,
    set_type: set.set_type,
    insert_set_name: set.insert_set_name || "",
    cover_image_url: set.cover_image_url || "",
    notes: set.notes || "",
  };
}

// Zod's inferred type marks every field optional under this project's tsconfig; spell the row out for the client.
function toRow(values: SetFormValues): TablesInsert<"library_sets"> {
  return {
    sport: values.sport,
    name: values.name,
    year: values.year,
    brand: values.brand,
    product_line: values.product_line,
    set_type: values.set_type,
    insert_set_name: values.insert_set_name || null,
    cover_image_url: values.cover_image_url ?? null,
    notes: values.notes ?? "",
  };
}

export async function createLibrarySet(
  values: SetFormValues,
): Promise<{ id: string | null; error: { message: string } | null }> {
  const { data, error } = await supabase.from("library_sets").insert(toRow(values)).select("id").single();
  if (error || !data) return { id: null, error: error ?? { message: "Unknown error" } };
  return { id: data.id, error: null };
}

export async function updateLibrarySet(
  id: string,
  values: SetFormValues,
): Promise<{ error: { message: string } | null }> {
  const { error } = await supabase.from("library_sets").update(toRow(values)).eq("id", id);
  return { error };
}
