import type { MySet, SetStats } from "@/lib/types";

export function makeSet(overrides: Partial<MySet> & { id: string }): MySet {
  return {
    brand: "Topps",
    cover_image_url: null,
    created_at: "2026-01-01",
    insert_set_name: null,
    name: `Set ${overrides.id}`,
    notes: null,
    parent_set_id: null,
    product_line: "Chrome",
    set_type: "base",
    sport: "baseball",
    updated_at: "2026-01-01",
    year: 2024,
    added_at: "2026-01-01",
    user_notes: null,
    ...overrides,
  };
}

export function makeStats(total: number, owned: number, pending = 0): SetStats {
  return {
    total,
    owned,
    pending,
    percentage: total ? Math.round((owned / total) * 100) : 0,
  };
}
