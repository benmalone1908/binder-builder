import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Tables } from "@/integrations/supabase/types";
import type { CardStatus } from "@/lib/status";
import type { LiteItem, MySet, SetStats, UserStatus } from "@/lib/types";

export type CollectionJoin = { library_set_id: string; user_collection_id: string };

interface MySetsContextType {
  sets: MySet[];
  setsById: Map<string, MySet>;
  items: LiteItem[];
  statusMap: Map<string, UserStatus>;
  statsMap: Map<string, SetStats>;
  collections: Tables<"user_collections">[];
  joins: CollectionJoin[];
  loading: boolean;
  // Set when the last load failed; the previous good data stays in place.
  error: string | null;
  reload(): Promise<void>;
  applyStatus(itemIds: string[], status: CardStatus, serialOwned?: string | null): void;
  applyJoins(patch: (joins: CollectionJoin[]) => CollectionJoin[]): void;
}

const MySetsContext = createContext<MySetsContextType | undefined>(undefined);

const PAGE_SIZE = 1000;
const ITEM_COLUMNS =
  "id, library_set_id, card_number, player_name, team, parallel, parallel_print_run, year";

const LOAD_ERROR = "Couldn't load your sets.";

// Pages a query in PAGE_SIZE ranges until a short page comes back. A failed page fails the whole
// fetch: publishing the pages before it would show wrong counts as if they were real.
async function fetchAllPages<T>(
  label: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ rows: T[]; failed: boolean }> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await page(offset, offset + PAGE_SIZE - 1);
    if (error || !data) {
      console.error(`${label} query error:`, error ?? "no data");
      return { rows, failed: true };
    }
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return { rows, failed: false };
}

export function MySetsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [sets, setSets] = useState<MySet[]>([]);
  const [items, setItems] = useState<LiteItem[]>([]);
  const [statusMap, setStatusMap] = useState<Map<string, UserStatus>>(new Map());
  const [collections, setCollections] = useState<Tables<"user_collections">[]>([]);
  const [joins, setJoins] = useState<CollectionJoin[]>([]);
  const [loading, setLoading] = useState(!!userId);
  const [error, setError] = useState<string | null>(null);
  // Guards against a slow load for a previous user overwriting a newer one.
  const loadToken = useRef(0);

  const reload = useCallback(async () => {
    const token = ++loadToken.current;
    if (!userId) {
      setSets([]);
      setItems([]);
      setStatusMap(new Map());
      setCollections([]);
      setJoins([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [userSetsResult, collectionsResult] = await Promise.all([
        supabase
          .from("user_sets")
          .select("library_set_id, added_at, notes, library_sets!inner(*)")
          .eq("user_id", userId),
        supabase.from("user_collections").select("*").eq("user_id", userId).order("name"),
      ]);
      if (userSetsResult.error || collectionsResult.error) {
        if (userSetsResult.error) console.error("User sets query error:", userSetsResult.error);
        if (collectionsResult.error) console.error("Collections query error:", collectionsResult.error);
        if (token === loadToken.current) {
          setError(LOAD_ERROR);
          setLoading(false);
        }
        return;
      }

      const mySets: MySet[] = (userSetsResult.data ?? []).map((r) => ({
        ...(r.library_sets as unknown as Tables<"library_sets">),
        added_at: r.added_at,
        user_notes: r.notes,
      }));
      const myCollections = collectionsResult.data ?? [];
      const setIds = mySets.map((s) => s.id);
      const collectionIds = myCollections.map((c) => c.id);

      const [itemsPage, statusPage, joinsResult] = await Promise.all([
        setIds.length === 0
          ? Promise.resolve({ rows: [] as LiteItem[], failed: false })
          : fetchAllPages<LiteItem>("Checklist items", (from, to) =>
              supabase
                .from("library_checklist_items")
                .select(ITEM_COLUMNS)
                .in("library_set_id", setIds)
                .order("id")
                .range(from, to),
            ),
        fetchAllPages<{
          library_checklist_item_id: string;
          status: CardStatus;
          serial_owned: string | null;
          updated_at: string;
        }>("User card status", (from, to) =>
          supabase
            .from("user_card_status")
            .select("library_checklist_item_id, status, serial_owned, updated_at")
            .eq("user_id", userId)
            .order("library_checklist_item_id")
            .range(from, to),
        ),
        collectionIds.length === 0
          ? Promise.resolve({ rows: [] as CollectionJoin[], failed: false })
          : supabase
              .from("user_collection_sets")
              .select("library_set_id, user_collection_id")
              .in("user_collection_id", collectionIds)
              .then(({ data, error: joinsError }) => {
                if (joinsError) console.error("Collection sets query error:", joinsError);
                return { rows: (data ?? []) as CollectionJoin[], failed: !!joinsError };
              }),
      ]);

      if (token !== loadToken.current) return;
      if (itemsPage.failed || statusPage.failed || joinsResult.failed) {
        setError(LOAD_ERROR);
        setLoading(false);
        return;
      }
      const map = new Map<string, UserStatus>();
      for (const row of statusPage.rows) {
        map.set(row.library_checklist_item_id, {
          status: row.status,
          serial_owned: row.serial_owned,
          updated_at: row.updated_at,
        });
      }
      setSets(mySets);
      setCollections(myCollections);
      setItems(itemsPage.rows);
      setStatusMap(map);
      setJoins(joinsResult.rows);
      setError(null);
    } catch (err) {
      console.error("MySets load error:", err);
      if (token === loadToken.current) setError(LOAD_ERROR);
    }
    if (token === loadToken.current) setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const applyStatus = useCallback(
    (itemIds: string[], status: CardStatus, serialOwned?: string | null) => {
      const now = new Date().toISOString();
      setStatusMap((prev) => {
        const next = new Map(prev);
        for (const id of itemIds) {
          next.set(id, {
            status,
            serial_owned: serialOwned !== undefined ? serialOwned : (prev.get(id)?.serial_owned ?? null),
            updated_at: now,
          });
        }
        return next;
      });
    },
    [],
  );

  const applyJoins = useCallback((patch: (joins: CollectionJoin[]) => CollectionJoin[]) => {
    setJoins(patch);
  }, []);

  const setsById = useMemo(() => new Map(sets.map((s) => [s.id, s])), [sets]);

  const statsMap = useMemo(() => {
    const map = new Map<string, SetStats>();
    for (const s of sets) map.set(s.id, { total: 0, owned: 0, pending: 0, percentage: 0 });
    for (const item of items) {
      const stats = map.get(item.library_set_id);
      if (!stats) continue;
      stats.total++;
      const status = statusMap.get(item.id)?.status;
      if (status === "owned") stats.owned++;
      else if (status === "pending") stats.pending++;
    }
    for (const stats of map.values()) {
      stats.percentage = stats.total ? Math.round((stats.owned / stats.total) * 100) : 0;
    }
    return map;
  }, [sets, items, statusMap]);

  const value = useMemo(
    () => ({
      sets,
      setsById,
      items,
      statusMap,
      statsMap,
      collections,
      joins,
      loading,
      error,
      reload,
      applyStatus,
      applyJoins,
    }),
    [sets, setsById, items, statusMap, statsMap, collections, joins, loading, error, reload, applyStatus, applyJoins],
  );

  return <MySetsContext.Provider value={value}>{children}</MySetsContext.Provider>;
}

export function useMySets(): MySetsContextType {
  const ctx = useContext(MySetsContext);
  if (!ctx) throw new Error("useMySets must be used within MySetsProvider");
  return ctx;
}
