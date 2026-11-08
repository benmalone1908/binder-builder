import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { setCardStatus, setCardStatuses } from "@/data/card-status";
import { mergeUserStatus, type ChecklistItem } from "@/lib/checklist";
import type { CardStatus } from "@/lib/status";

export interface UseChecklistResult {
  set: Tables<"library_sets"> | null;
  userSet: Tables<"user_sets"> | null;
  items: ChecklistItem[];
  loading: boolean;
  notFound: boolean;
  // The set loaded but its cards didn't; kept apart from an empty set so nobody is offered an Import.
  loadError: boolean;
  reload(): Promise<void>;
  updateStatus(itemIds: string[], status: CardStatus, serialOwned?: string | null): Promise<boolean>;
  patchItems(patch: (items: ChecklistItem[]) => ChecklistItem[]): void;
}

export function useChecklist(setId: string | null): UseChecklistResult {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { applyStatus } = useMySets();
  const [set, setSet] = useState<Tables<"library_sets"> | null>(null);
  const [userSet, setUserSet] = useState<Tables<"user_sets"> | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(!!setId);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // A slow load for a previously selected set must not overwrite the current one.
  const loadToken = useRef(0);

  const reload = useCallback(async () => {
    const token = ++loadToken.current;
    if (!setId) {
      setSet(null);
      setUserSet(null);
      setItems([]);
      setNotFound(false);
      setLoadError(false);
      setLoading(false);
      return;
    }
    setLoading(true);

    const [setResult, itemsResult, userSetResult] = await Promise.all([
      supabase.from("library_sets").select("*").eq("id", setId).single(),
      supabase.from("library_checklist_items").select("*").eq("library_set_id", setId),
      userId
        ? supabase
            .from("user_sets")
            .select("*")
            .eq("user_id", userId)
            .eq("library_set_id", setId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (token !== loadToken.current) return;

    if (setResult.error || !setResult.data) {
      setSet(null);
      setUserSet(null);
      setItems([]);
      setNotFound(true);
      setLoadError(false);
      setLoading(false);
      return;
    }
    if (itemsResult.error) {
      console.error("Checklist items query error:", itemsResult.error);
      setSet(setResult.data);
      setUserSet(userSetResult.data ?? null);
      setItems([]);
      setNotFound(false);
      setLoadError(true);
      setLoading(false);
      return;
    }

    const libraryItems = itemsResult.data ?? [];
    let statuses: Array<{ library_checklist_item_id: string; status: CardStatus; serial_owned: string | null }> = [];
    if (userId && libraryItems.length > 0) {
      const { data, error } = await supabase
        .from("user_card_status")
        .select("library_checklist_item_id, status, serial_owned")
        .eq("user_id", userId)
        .in("library_checklist_item_id", libraryItems.map((i) => i.id));
      if (token !== loadToken.current) return;
      if (error) console.error("User card status query error:", error);
      statuses = data ?? [];
    }

    setSet(setResult.data);
    setUserSet(userSetResult.data ?? null);
    setItems(mergeUserStatus(libraryItems, statuses));
    setNotFound(false);
    setLoadError(false);
    setLoading(false);
  }, [setId, userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const updateStatus = useCallback(
    async (itemIds: string[], status: CardStatus, serialOwned?: string | null) => {
      if (!userId || itemIds.length === 0) return false;
      const { error } =
        itemIds.length === 1
          ? await setCardStatus(userId, itemIds[0], status, serialOwned)
          : await setCardStatuses(userId, itemIds, status, serialOwned);
      if (error) {
        toast.error("Failed to update: " + error.message);
        return false;
      }
      const ids = new Set(itemIds);
      setItems((prev) =>
        prev.map((i) =>
          ids.has(i.id)
            ? { ...i, status, ...(serialOwned !== undefined ? { serial_owned: serialOwned } : {}) }
            : i,
        ),
      );
      applyStatus(itemIds, status, serialOwned);
      return true;
    },
    [userId, applyStatus],
  );

  const patchItems = useCallback((patch: (items: ChecklistItem[]) => ChecklistItem[]) => {
    setItems(patch);
  }, []);

  return { set, userSet, items, loading, notFound, loadError, reload, updateStatus, patchItems };
}
