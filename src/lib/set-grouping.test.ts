import { describe, it, expect } from "vitest";
import { makeSet, makeStats } from "@/test/fixtures";
import { filterSets, groupSetsByCollection, groupSetsByYear } from "./set-grouping";

const noFilter = { search: "", sport: "all" as const, completion: "all" as const };

describe("groupSetsByYear", () => {
  it("orders year groups newest first and sorts sets by name within a group", () => {
    const groups = groupSetsByYear([
      makeSet({ id: "a", year: 2022, name: "Zeta" }),
      makeSet({ id: "b", year: 2024, name: "Beta" }),
      makeSet({ id: "c", year: 2024, name: "Alpha" }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(["2024", "2022"]);
    expect(groups[0].sets.map((s) => s.name)).toEqual(["Alpha", "Beta"]);
  });

  it("puts multi-year and rainbow sets in one trailing group", () => {
    const groups = groupSetsByYear([
      makeSet({ id: "r", year: 2025, set_type: "rainbow", name: "Rainbow" }),
      makeSet({ id: "m", year: 2020, set_type: "multi_year_insert", name: "Multi" }),
      makeSet({ id: "b", year: 2023 }),
      makeSet({ id: "i", year: 2023, set_type: "insert" }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2023", "standalone"]);
    const last = groups[groups.length - 1];
    expect(last).toMatchObject({ key: "standalone", label: "Multi-year & rainbows" });
    expect(last.sets.map((s) => s.id)).toEqual(["m", "r"]);
  });

  it("omits the standalone group when there are none", () => {
    expect(groupSetsByYear([makeSet({ id: "a" })]).map((g) => g.key)).toEqual(["2024"]);
  });
});

describe("groupSetsByCollection", () => {
  const sets = [
    makeSet({ id: "a", name: "A" }),
    makeSet({ id: "b", name: "B" }),
    makeSet({ id: "c", name: "C" }),
  ];
  const collections = [
    { id: "c2", name: "Rookies" },
    { id: "c1", name: "Favorites" },
  ];
  const joins = [
    { library_set_id: "b", user_collection_id: "c1" },
    { library_set_id: "a", user_collection_id: "c1" },
    { library_set_id: "a", user_collection_id: "c2" },
  ];

  it("groups by collection name, lists a set under each of its collections, trails Uncollected", () => {
    const groups = groupSetsByCollection(sets, collections, joins);
    expect(groups.map((g) => g.label)).toEqual(["Favorites", "Rookies", "Uncollected"]);
    expect(groups[0].sets.map((s) => s.id)).toEqual(["a", "b"]);
    expect(groups[1].sets.map((s) => s.id)).toEqual(["a"]);
    expect(groups[2]).toMatchObject({ key: "uncollected" });
    expect(groups[2].sets.map((s) => s.id)).toEqual(["c"]);
  });

  it("drops collections with no visible sets", () => {
    const groups = groupSetsByCollection([sets[2]], collections, joins);
    expect(groups.map((g) => g.key)).toEqual(["uncollected"]);
  });
});

describe("filterSets", () => {
  const sets = [makeSet({ id: "empty" }), makeSet({ id: "partial" }), makeSet({ id: "done" })];
  const statsMap = new Map([
    ["empty", makeStats(0, 0)],
    ["partial", makeStats(10, 4)],
    ["done", makeStats(10, 10)],
  ]);

  it("open includes partial sets and sets with no cards", () => {
    const ids = filterSets(sets, statsMap, { ...noFilter, completion: "open" }).map((s) => s.id);
    expect(ids).toEqual(["empty", "partial"]);
  });

  it("completed requires a nonzero total that is fully owned", () => {
    const ids = filterSets(sets, statsMap, { ...noFilter, completion: "completed" }).map((s) => s.id);
    expect(ids).toEqual(["done"]);
  });

  it("search matches the year as a string and the insert set name", () => {
    const pool = [
      makeSet({ id: "old", year: 2019 }),
      makeSet({ id: "new", year: 2024, insert_set_name: "Future Stars" }),
    ];
    expect(filterSets(pool, statsMap, { ...noFilter, search: "2019" }).map((s) => s.id)).toEqual(["old"]);
    expect(filterSets(pool, statsMap, { ...noFilter, search: "future" }).map((s) => s.id)).toEqual(["new"]);
  });

  it("search matches name, brand, and product line case-insensitively", () => {
    const pool = [
      makeSet({ id: "n", name: "Heritage High Number" }),
      makeSet({ id: "b", brand: "Panini" }),
      makeSet({ id: "p", product_line: "Bowman Draft" }),
    ];
    expect(filterSets(pool, statsMap, { ...noFilter, search: "HERITAGE" }).map((s) => s.id)).toEqual(["n"]);
    expect(filterSets(pool, statsMap, { ...noFilter, search: "panini" }).map((s) => s.id)).toEqual(["b"]);
    expect(filterSets(pool, statsMap, { ...noFilter, search: "bowman" }).map((s) => s.id)).toEqual(["p"]);
  });

  it("filters by sport", () => {
    const pool = [makeSet({ id: "bb" }), makeSet({ id: "fb", sport: "football" })];
    expect(filterSets(pool, statsMap, { ...noFilter, sport: "football" }).map((s) => s.id)).toEqual(["fb"]);
  });
});
