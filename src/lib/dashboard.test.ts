import { describe, it, expect } from "vitest";
import { makeSet, makeStats } from "@/test/fixtures";
import type { LiteItem, UserStatus } from "@/lib/types";
import { closestToCompletion, recentlyAddedSets, recentlyUpdatedCards, totals } from "./dashboard";

function makeItem(id: string, setId: string): LiteItem {
  return {
    id,
    library_set_id: setId,
    card_number: id,
    player_name: `Player ${id}`,
    team: null,
    parallel: null,
    parallel_print_run: null,
    year: null,
  };
}

describe("totals", () => {
  it("counts completed only when total > 0 and owned === total", () => {
    const sets = [makeSet({ id: "a" }), makeSet({ id: "b" }), makeSet({ id: "c" })];
    const statsMap = new Map([
      ["a", makeStats(10, 10)],
      ["b", makeStats(0, 0)],
      ["c", makeStats(10, 4, 3)],
    ]);
    expect(totals(sets, statsMap)).toEqual({ sets: 3, completed: 1, owned: 14, pending: 3 });
  });

  it("treats a set without stats as empty", () => {
    expect(totals([makeSet({ id: "a" })], new Map())).toEqual({ sets: 1, completed: 0, owned: 0, pending: 0 });
  });
});

describe("closestToCompletion", () => {
  it("excludes complete and zero-card sets and sorts by percentage desc", () => {
    const sets = ["full", "empty", "low", "high", "mid"].map((id) => makeSet({ id }));
    const statsMap = new Map([
      ["full", makeStats(10, 10)],
      ["empty", makeStats(0, 0)],
      ["low", makeStats(10, 1)],
      ["high", makeStats(10, 9)],
      ["mid", makeStats(10, 5)],
    ]);
    expect(closestToCompletion(sets, statsMap).map((s) => s.id)).toEqual(["high", "mid", "low"]);
  });

  it("limits to n, defaulting to 5", () => {
    const sets = Array.from({ length: 7 }, (_, i) => makeSet({ id: `s${i}` }));
    const statsMap = new Map(sets.map((s, i) => [s.id, makeStats(10, i + 1)]));
    expect(closestToCompletion(sets, statsMap)).toHaveLength(5);
    expect(closestToCompletion(sets, statsMap, 2).map((s) => s.id)).toEqual(["s6", "s5"]);
  });
});

describe("recentlyUpdatedCards", () => {
  const set = makeSet({ id: "s1" });
  const setsById = new Map([[set.id, set]]);
  const items = [makeItem("i1", "s1"), makeItem("i2", "s1"), makeItem("i3", "s1"), makeItem("i4", "s1")];
  const statusMap = new Map<string, UserStatus>([
    ["i1", { status: "owned", serial_owned: null, updated_at: "2026-11-01T00:00:00Z" }],
    ["i2", { status: "need", serial_owned: null, updated_at: "2026-11-05T00:00:00Z" }],
    ["i3", { status: "pending", serial_owned: null, updated_at: "2026-11-03T00:00:00Z" }],
  ]);

  it("excludes need and orders by updated_at desc", () => {
    const result = recentlyUpdatedCards(items, statusMap, setsById);
    expect(result.map((r) => r.item.id)).toEqual(["i3", "i1"]);
    expect(result[0]).toEqual({ item: items[2], set, status: "pending", updatedAt: "2026-11-03T00:00:00Z" });
  });

  it("skips items whose set is not in My Sets and respects n", () => {
    const orphan = makeItem("i5", "gone");
    const map = new Map(statusMap).set("i5", {
      status: "owned",
      serial_owned: null,
      updated_at: "2026-11-06T00:00:00Z",
    });
    expect(recentlyUpdatedCards([...items, orphan], map, setsById, 1).map((r) => r.item.id)).toEqual(["i3"]);
  });
});

describe("recentlyAddedSets", () => {
  it("orders by added_at desc and limits to n", () => {
    const sets = [
      makeSet({ id: "a", added_at: "2026-10-01" }),
      makeSet({ id: "b", added_at: "2026-11-01" }),
      makeSet({ id: "c", added_at: "2026-09-01" }),
    ];
    expect(recentlyAddedSets(sets, 2).map((s) => s.id)).toEqual(["b", "a"]);
  });
});
