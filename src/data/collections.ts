import { supabase } from "@/integrations/supabase/client";
import type { WriteResult } from "@/data/card-status";

const UNIQUE_VIOLATION = "23505";
const DUPLICATE_NAME = "You already have a collection with that name";

function toError(error: { code?: string; message: string } | null): Error | null {
  if (!error) return null;
  return new Error(error.code === UNIQUE_VIOLATION ? DUPLICATE_NAME : error.message);
}

export async function createCollection(
  userId: string,
  name: string,
): Promise<WriteResult & { id: string | null }> {
  const { data, error } = await supabase
    .from("user_collections")
    .insert({ user_id: userId, name })
    .select("id")
    .single();
  return { error: toError(error), id: error ? null : (data?.id ?? null) };
}

export async function renameCollection(id: string, name: string): Promise<WriteResult> {
  const { error } = await supabase.from("user_collections").update({ name }).eq("id", id);
  return { error: toError(error) };
}

// Join rows cascade with the collection; library sets are untouched.
export async function deleteCollection(id: string): Promise<WriteResult> {
  const { error } = await supabase.from("user_collections").delete().eq("id", id);
  return { error: toError(error) };
}

export async function setSetCollections(
  userId: string,
  librarySetId: string,
  collectionIds: string[],
): Promise<WriteResult> {
  const { data: mine, error: listError } = await supabase
    .from("user_collections")
    .select("id")
    .eq("user_id", userId);
  if (listError) return { error: toError(listError) };

  // Scoped to the user's own collections so other users' joins on the shared set survive.
  const myIds = (mine ?? []).map((c) => c.id);
  if (myIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("user_collection_sets")
      .delete()
      .eq("library_set_id", librarySetId)
      .in("user_collection_id", myIds);
    if (deleteError) return { error: toError(deleteError) };
  }

  const allowed = collectionIds.filter((id) => myIds.includes(id));
  if (allowed.length === 0) return { error: null };
  const { error } = await supabase
    .from("user_collection_sets")
    .insert(allowed.map((id) => ({ library_set_id: librarySetId, user_collection_id: id })));
  return { error: toError(error) };
}
