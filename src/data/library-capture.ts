import { supabase } from "@/integrations/supabase/client";
import type { CapturedCard } from "@/capture/reader";
import type { SetDetails } from "@/capture/set-details";

export interface LibraryRef {
  id: string;
  name: string;
  source_ref: string | null;
}

export interface ImportResult {
  setId: string;
  created: boolean;
  added: number;
  skipped: number;
}

const REF_COLUMNS = "id, name, source_ref";

// Brands only help the reader guess a set's details; a failed lookup just means no guess.
export async function listBrands(): Promise<string[]> {
  const { data, error } = await supabase.from("brands").select("name").order("name");
  if (error || !data) return [];
  return data.map((row) => row.name);
}

export async function findSetsBySourceRefs(refs: string[]): Promise<Map<string, LibraryRef>> {
  const found = new Map<string, LibraryRef>();
  if (refs.length === 0) return found;
  const { data, error } = await supabase.from("library_sets").select(REF_COLUMNS).in("source_ref", refs);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    if (row.source_ref) found.set(row.source_ref, row);
  }
  return found;
}

// Mirrors the library's uniqueness rule, where a missing insert set name is the same as none.
export async function findSetByDetails(details: SetDetails): Promise<LibraryRef | null> {
  let query = supabase
    .from("library_sets")
    .select(REF_COLUMNS)
    .eq("name", details.name)
    .eq("year", details.year)
    .eq("brand", details.brand)
    .eq("product_line", details.product_line)
    .eq("set_type", details.set_type);
  query = details.insert_set_name === null
    ? query.is("insert_set_name", null)
    : query.eq("insert_set_name", details.insert_set_name);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function countCardsInSet(setId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from("library_checklist_items")
    .select("id", { count: "exact", head: true })
    .eq("library_set_id", setId);
  if (error) return null;
  return count ?? null;
}

interface ImportInput {
  details: SetDetails;
  sourceRef: string | null;
  sourceUrl: string;
  cards: CapturedCard[];
  addToMySets: boolean;
}

interface ImportJson {
  set_id: string;
  created: boolean;
  added: number;
  skipped: number;
}

export async function importCapturedSet(
  input: ImportInput,
): Promise<{ data: ImportResult | null; error: { message: string } | null }> {
  const { data, error } = await supabase.rpc("import_library_set", {
    p_set: { ...input.details, source_ref: input.sourceRef, source_url: input.sourceUrl },
    // The `variation` flag is a reading detail; the database only stores these four fields.
    p_cards: input.cards.map(({ card_number, player_name, team, notes }) => ({
      card_number,
      player_name,
      team,
      notes,
    })),
    p_add_to_my_sets: input.addToMySets,
  });
  if (error) return { data: null, error: { message: error.message } };
  const result = data as unknown as ImportJson | null;
  if (!result) return { data: null, error: { message: "The import returned nothing" } };
  return {
    data: { setId: result.set_id, created: result.created, added: result.added, skipped: result.skipped },
    error: null,
  };
}
