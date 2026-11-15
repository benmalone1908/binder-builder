import type { Tables } from "@/integrations/supabase/types";
import type { MySet, SetStats } from "@/lib/types";
import { SET_TYPE_LABELS, isStandaloneType } from "@/lib/set-types";
import { setNameInYearGroup, setRowName } from "@/lib/set-display";
import type { Sport } from "@/lib/sports";

type LibrarySet = Tables<"library_sets">;

export interface SetGroup<T extends LibrarySet = MySet> {
  key: string;
  label: string;
  sets: T[];
}

export type GroupBy = "year" | "collection";
export type CompletionFilter = "all" | "open" | "completed";

type CollectionRef = { id: string; name: string };
type CollectionJoin = { library_set_id: string; user_collection_id: string };

const byName = (a: LibrarySet, b: LibrarySet) => a.name.localeCompare(b.name);

// Generic so the library (plain library sets) and My Sets (with user fields) share one grouping.
export function groupSetsByYear<T extends LibrarySet>(sets: T[]): SetGroup<T>[] {
  const byYear = new Map<number, T[]>();
  const standalone: T[] = [];
  for (const set of sets) {
    if (isStandaloneType(set.set_type)) {
      standalone.push(set);
      continue;
    }
    const list = byYear.get(set.year);
    if (list) list.push(set);
    else byYear.set(set.year, [set]);
  }

  const groups: SetGroup<T>[] = [...byYear.keys()]
    .sort((a, b) => b - a)
    .map((year) => ({ key: String(year), label: String(year), sets: byYear.get(year)!.sort(byName) }));
  if (standalone.length > 0) {
    groups.push({ key: "standalone", label: "Multi-year & rainbows", sets: standalone.sort(byName) });
  }
  return groups;
}

// A set in several collections appears under each one.
export function groupSetsByCollection(
  sets: MySet[],
  collections: CollectionRef[],
  joins: CollectionJoin[],
): SetGroup[] {
  const visible = new Map(sets.map((s) => [s.id, s]));
  const known = new Set(collections.map((c) => c.id));
  const members = new Map<string, Set<string>>();
  const collected = new Set<string>();
  for (const join of joins) {
    if (!known.has(join.user_collection_id) || !visible.has(join.library_set_id)) continue;
    let ids = members.get(join.user_collection_id);
    if (!ids) members.set(join.user_collection_id, (ids = new Set()));
    ids.add(join.library_set_id);
    collected.add(join.library_set_id);
  }

  const groups: SetGroup[] = [...collections]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((c) => members.has(c.id))
    .map((c) => ({
      key: c.id,
      label: c.name,
      sets: [...members.get(c.id)!].map((id) => visible.get(id)!).sort(byName),
    }));

  const uncollected = sets.filter((s) => !collected.has(s.id));
  if (uncollected.length > 0) {
    groups.push({ key: "uncollected", label: "Uncollected", sets: [...uncollected].sort(byName) });
  }
  return groups;
}

export function filterSets(
  sets: MySet[],
  statsMap: Map<string, SetStats>,
  opts: { search: string; sport: Sport | "all"; completion: CompletionFilter },
): MySet[] {
  const term = opts.search.trim().toLowerCase();
  return sets.filter((s) => {
    if (opts.sport !== "all" && s.sport !== opts.sport) return false;

    if (opts.completion !== "all") {
      const { total, owned } = statsMap.get(s.id) ?? { total: 0, owned: 0 };
      const completed = total > 0 && owned === total;
      if (opts.completion === "completed" ? !completed : completed) return false;
    }

    if (!term) return true;
    return [s.name, s.brand, s.product_line, s.insert_set_name ?? "", String(s.year)].some((field) =>
      field.toLowerCase().includes(term),
    );
  });
}

// Percentage comes from the summed totals so big sets weigh more than small ones.
export function collectionSummary(sets: MySet[], statsMap: Map<string, SetStats>): string {
  let owned = 0;
  let total = 0;
  let pending = 0;
  for (const s of sets) {
    const stats = statsMap.get(s.id);
    if (!stats) continue;
    owned += stats.owned;
    total += stats.total;
    pending += stats.pending;
  }
  const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
  return `${pct}% · ${owned} / ${total} · ${pending} pending`;
}

export interface ProductRow<T extends LibrarySet = MySet> {
  set: T;
  label: string;
}

export interface ProductGroup<T extends LibrarySet = MySet> {
  key: string;
  // null when the product has a single set: the row then carries the whole name.
  label: string | null;
  rows: ProductRow<T>[];
}

const PRODUCT_SEPARATOR = " - ";

// Set names follow "Product - Insert" ("Topps Series 1 - Stars of MLB"). Grouping on the
// part before the dash shows the product once and lets each row say only what differs.
export function groupSetsByProduct<T extends LibrarySet>(sets: T[], groupYear?: number): ProductGroup<T>[] {
  const buckets = new Map<string, { product: string; members: Array<{ set: T; suffix: string | null }> }>();
  for (const set of sets) {
    const name = groupYear === undefined ? set.name : setNameInYearGroup(set, groupYear);
    const at = name.indexOf(PRODUCT_SEPARATOR);
    const product = at === -1 ? name : name.slice(0, at);
    const suffix = at === -1 ? null : name.slice(at + PRODUCT_SEPARATOR.length);
    const key = product.toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = { product, members: [] }));
    bucket.members.push({ set, suffix });
  }

  return [...buckets.entries()]
    .sort(([, a], [, b]) => a.product.localeCompare(b.product))
    .map(([key, { product, members }]) => {
      if (members.length === 1) {
        const { set } = members[0];
        return { key, label: null, rows: [{ set, label: setRowName(set, groupYear) }] };
      }
      const rows = members
        .map(({ set, suffix }) => ({
          set,
          label: suffix ?? (set.insert_set_name?.trim() || SET_TYPE_LABELS[set.set_type]),
        }))
        // The base set leads its product; the inserts follow alphabetically.
        .sort(
          (a, b) =>
            Number(b.set.set_type === "base") - Number(a.set.set_type === "base") || a.label.localeCompare(b.label),
        );
      return { key, label: product, rows };
    });
}
