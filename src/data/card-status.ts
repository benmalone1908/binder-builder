import { supabase } from "@/integrations/supabase/client";
import type { CardStatus } from "@/lib/status";

export type WriteResult = { error: Error | null };

const CONFLICT_TARGET = "user_id,library_checklist_item_id";

// All card-status writes go to user_card_status so shared library rows are never touched.
export async function setCardStatus(
  userId: string,
  itemId: string,
  status: CardStatus,
  serialOwned?: string | null,
): Promise<WriteResult> {
  const row = {
    user_id: userId,
    library_checklist_item_id: itemId,
    status,
    ...(serialOwned !== undefined ? { serial_owned: serialOwned } : {}),
  };
  const { error } = await supabase
    .from("user_card_status")
    .upsert(row, { onConflict: CONFLICT_TARGET });
  return { error };
}

export async function setCardStatuses(
  userId: string,
  itemIds: string[],
  status: CardStatus,
  serialOwned?: string | null,
): Promise<WriteResult> {
  if (itemIds.length === 0) return { error: null };
  const rows = itemIds.map((id) => ({
    user_id: userId,
    library_checklist_item_id: id,
    status,
    ...(serialOwned !== undefined ? { serial_owned: serialOwned } : {}),
  }));
  const { error } = await supabase
    .from("user_card_status")
    .upsert(rows, { onConflict: CONFLICT_TARGET });
  return { error };
}

export async function setSerialOwned(
  userId: string,
  itemId: string,
  serial: string | null,
): Promise<WriteResult> {
  return setCardStatus(userId, itemId, "owned", serial);
}
