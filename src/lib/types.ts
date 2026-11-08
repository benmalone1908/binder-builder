import type { Tables } from "@/integrations/supabase/types";
import type { CardStatus } from "@/lib/status";

export interface SetStats {
  total: number;
  owned: number;
  pending: number;
  percentage: number;
}

export interface MySet extends Tables<"library_sets"> {
  added_at: string;
  user_notes: string | null;
}

export interface LiteItem {
  id: string;
  library_set_id: string;
  card_number: string;
  player_name: string;
  team: string | null;
  parallel: string | null;
  parallel_print_run: string | null;
  year: number | null;
}

export interface UserStatus {
  status: CardStatus;
  serial_owned: string | null;
  updated_at: string;
}
