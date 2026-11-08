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

// Single-row writes, so two quick toggles can't rebuild the membership list from stale state.
// Ownership is enforced by the join table's RLS, which checks the collection's user_id.
export async function addSetToCollection(librarySetId: string, collectionId: string): Promise<WriteResult> {
  const { error } = await supabase
    .from("user_collection_sets")
    .insert({ library_set_id: librarySetId, user_collection_id: collectionId });
  // Already a member (e.g. a second tab added it) is the state the user asked for.
  if (error?.code === UNIQUE_VIOLATION) return { error: null };
  return { error: toError(error) };
}

export async function removeSetFromCollection(librarySetId: string, collectionId: string): Promise<WriteResult> {
  const { error } = await supabase
    .from("user_collection_sets")
    .delete()
    .eq("library_set_id", librarySetId)
    .eq("user_collection_id", collectionId);
  return { error: toError(error) };
}
