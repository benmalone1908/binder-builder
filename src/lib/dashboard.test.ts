import { describe, it, expect } from "vitest";
import { makeSet, makeStats } from "@/test/fixtures";
import type { LiteItem, UserStatus } from "@/lib/types";
import {
  nearlyCompleteSets,
  pendingCards,
  recentlyAddedSets,
  recentlyUpdatedCards,
  recentlyWorkedSets,
  totals,
} from "./dashboard";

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
  it("counts sets, complete and nearly complete sets, and cards by status", () => {
    const sets = ["a", "b", "c", "d"].map((id) => makeSet({ id }));
    const statsMap = new Map([
      ["a", makeStats(10, 10)],
      ["b", makeStats(0, 0)],
      ["c", makeStats(10, 4, 3)],
      ["d", makeStats(20, 19)],
    ]);
    expect(totals(sets, statsMap)).toEqual({
      sets: 4,
      completed: 1,
      nearlyComplete: 1,
      owned: 33,
      pending: 3,
      need: 4,
      percentage: 83,
    });
  });

  it("treats a set without stats as empty", () => {
    expect(totals([makeSet({ id: "a" })], new Map())).toEqual({
      sets: 1,
      completed: 0,
      nearlyComplete: 0,
      owned: 0,
      pending: 0,
      need: 0,
      percentage: 0,
    });
  });
});

describe("nearlyCompleteSets", () => {
  it("keeps open sets strictly over 90%, closest first", () => {
    const sets = ["full", "empty", "exact", "close", "closer", "mid"].map((id) => makeSet({ id }));
    const statsMap = new Map([
      ["full", makeStats(10, 10)],
      ["empty", makeStats(0, 0)],
      ["exact", makeStats(10, 9)],
      ["close", makeStats(100, 93)],
      ["closer", makeStats(100, 99)],
      ["mid", makeStats(10, 5)],
    ]);
    expect(nearlyCompleteSets(sets, statsMap).map((s) => s.id)).toEqual(["closer", "close"]);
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

  it("pendingCards keeps only pending cards, newest first", () => {
    const map = new Map(statusMap).set("i4", {
      status: "pending",
      serial_owned: null,
      updated_at: "2026-11-04T00:00:00Z",
    });
    expect(pendingCards(items, map, setsById).map((r) => r.item.id)).toEqual(["i4", "i3"]);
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

describe("recentlyWorkedSets", () => {
  it("orders open sets by their latest status change and skips finished or empty ones", () => {
    const sets = [
      makeSet({ id: "old", added_at: "2026-01-01T00:00:00Z" }),
      makeSet({ id: "fresh", added_at: "2026-01-01T00:00:00Z" }),
      makeSet({ id: "done", added_at: "2026-01-01T00:00:00Z" }),
      makeSet({ id: "empty", added_at: "2026-01-01T00:00:00Z" }),
      makeSet({ id: "untouched", added_at: "2026-06-01T00:00:00Z" }),
    ];
    const statsMap = new Map([
      ["old", makeStats(10, 4)],
      ["fresh", makeStats(10, 9)],
      ["done", makeStats(5, 5)],
      ["empty", makeStats(0, 0)],
      ["untouched", makeStats(8, 0)],
    ]);
    const items = [makeItem("o1", "old"), makeItem("f1", "fresh"), makeItem("d1", "done")];
    const statusMap = new Map<string, UserStatus>([
      ["o1", { status: "owned", serial_owned: null, updated_at: "2026-03-01T00:00:00Z" }],
      ["f1", { status: "pending", serial_owned: null, updated_at: "2026-11-10T00:00:00Z" }],
      ["d1", { status: "owned", serial_owned: null, updated_at: "2026-11-12T00:00:00Z" }],
    ]);
    const result = recentlyWorkedSets(sets, items, statusMap, statsMap);
    // A set never touched falls back to the day it was added.
    expect(result.map((r) => r.set.id)).toEqual(["fresh", "untouched", "old"]);
    expect(result[0]).toMatchObject({ remaining: 1, lastTouched: "2026-11-10T00:00:00Z" });
    expect(recentlyWorkedSets(sets, items, statusMap, statsMap, 1)).toHaveLength(1);
  });
});
