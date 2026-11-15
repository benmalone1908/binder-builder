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

// An empty list here means "unknown" after a failed lookup, never "no brands exist"; the reader
// only uses brands to guess a set's details, so no guess is the safe fallback.
export async function listBrands(): Promise<string[]> {
  const { data, error } = await supabase.from("brands").select("name").order("name");
  if (error || !data) return [];
  return data.map((row) => row.name);
}

// Keeps the request address short enough for a long product list.
const REF_CHUNK_SIZE = 200;

export async function findSetsBySourceRefs(refs: string[]): Promise<Map<string, LibraryRef>> {
  const found = new Map<string, LibraryRef>();
  const unique = [...new Set(refs)];
  for (let start = 0; start < unique.length; start += REF_CHUNK_SIZE) {
    const chunk = unique.slice(start, start + REF_CHUNK_SIZE);
    const { data, error } = await supabase.from("library_sets").select(REF_COLUMNS).in("source_ref", chunk);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      if (row.source_ref) found.set(row.source_ref, row);
    }
  }
  return found;
}

// Mirrors the library's uniqueness rule, which compares insert_set_name with COALESCE(..., ''):
// a null, missing or blank insert set name matches rows stored as either null or "".
export async function findSetByDetails(details: SetDetails): Promise<LibraryRef | null> {
  const insertName = details.insert_set_name?.trim() ?? "";
  let query = supabase
    .from("library_sets")
    .select(REF_COLUMNS)
    .eq("name", details.name)
    .eq("year", details.year)
    .eq("brand", details.brand)
    .eq("product_line", details.product_line)
    .eq("set_type", details.set_type);
  query = insertName === ""
    ? query.or("insert_set_name.is.null,insert_set_name.eq.")
    : query.eq("insert_set_name", insertName);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

// null means "unknown" after a failed count, never zero cards; callers must not treat it as an empty set.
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
