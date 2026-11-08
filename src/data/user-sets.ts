import { supabase } from "@/integrations/supabase/client";
import type { WriteResult } from "./card-status";

const UNIQUE_VIOLATION = "23505";

export async function addSetToMySets(
  userId: string,
  librarySetId: string,
): Promise<WriteResult & { alreadyAdded: boolean }> {
  const { error } = await supabase
    .from("user_sets")
    .insert({ user_id: userId, library_set_id: librarySetId });

  if (error?.code === UNIQUE_VIOLATION) return { error: null, alreadyAdded: true };
  return { error, alreadyAdded: false };
}

// Card statuses go first: they reference library items, not user_sets, so nothing cascades them.
export async function removeSetFromMySets(
  userId: string,
  librarySetId: string,
): Promise<WriteResult> {
  const { data: items, error: itemsError } = await supabase
    .from("library_checklist_items")
    .select("id")
    .eq("library_set_id", librarySetId);
  if (itemsError) return { error: itemsError };

  const itemIds = (items ?? []).map((i) => i.id);
  if (itemIds.length > 0) {
    const { error: statusError } = await supabase
      .from("user_card_status")
      .delete()
      .in("library_checklist_item_id", itemIds)
      .eq("user_id", userId);
    if (statusError) return { error: statusError };
  }

  const { error } = await supabase
    .from("user_sets")
    .delete()
    .eq("user_id", userId)
    .eq("library_set_id", librarySetId);
  return { error };
}

export async function updateMySetNotes(
  userId: string,
  librarySetId: string,
  notes: string | null,
): Promise<WriteResult> {
  const { error } = await supabase
    .from("user_sets")
    .update({ notes })
    .eq("user_id", userId)
    .eq("library_set_id", librarySetId);
  return { error };
}
