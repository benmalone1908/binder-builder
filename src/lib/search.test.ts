import { describe, it, expect } from "vitest";
import { cardLabel, searchCards, searchSets } from "./search";
import { makeSet } from "@/test/fixtures";
import type { LiteItem, UserStatus } from "./types";

const item = (o: Partial<LiteItem> & { id: string; library_set_id: string }): LiteItem => ({
  card_number: "1",
  player_name: "Someone",
  team: null,
  parallel: null,
  parallel_print_run: null,
  year: null,
  ...o,
});

const bowman = makeSet({ id: "s1", name: "Bowman Chrome", brand: "Bowman", year: 2024 });
const topps = makeSet({ id: "s2", name: "Topps Series 1", brand: "Topps", product_line: "Series 1", year: 2023 });
const setsById = new Map([bowman, topps].map((s) => [s.id, s]));
const noStatus = new Map<string, UserStatus>();

describe("searchCards", () => {
  it("matches every token across card and set fields", () => {
    const items = [
      item({ id: "a", library_set_id: "s1", player_name: "Jordan Holliday" }),
      item({ id: "b", library_set_id: "s2", player_name: "Jordan Holliday" }),
    ];
    const hits = searchCards(items, setsById, noStatus, "holliday bowman");
    expect(hits.map((h) => h.item.id)).toEqual(["a"]);
    expect(hits[0].set.id).toBe("s1");
    expect(hits[0].status).toBe("need");
  });

  it("narrows by player, year and insert name together", () => {
    const anniversary = makeSet({
      id: "a26",
      name: "2026 Topps Series 1 - 1991",
      year: 2026,
      insert_set_name: "35th Anniversary",
    });
    const base = makeSet({ id: "b26", name: "2026 Topps Series 1", year: 2026 });
    const older = makeSet({ id: "a25", name: "2025 Topps Series 2 - 1990", year: 2025, insert_set_name: "35th Anniversary" });
    const byId = new Map([anniversary, base, older].map((s) => [s.id, s]));
    const items = [
      item({ id: "want", library_set_id: "a26", player_name: "Paul Skenes" }),
      item({ id: "base", library_set_id: "b26", player_name: "Paul Skenes" }),
      item({ id: "old", library_set_id: "a25", player_name: "Paul Skenes" }),
    ];
    expect(searchCards(items, byId, noStatus, "skenes 2026 1991").map((h) => h.item.id)).toEqual(["want"]);
    expect(searchCards(items, byId, noStatus, "skenes anniversary").map((h) => h.item.id).sort()).toEqual([
      "old",
      "want",
    ]);
  });

  it("matches a multi-year card by its own year", () => {
    const multi = makeSet({ id: "m", name: "Beam Team", year: 2019, set_type: "multi_year_insert" });
    const byId = new Map([[multi.id, multi]]);
    const items = [
      item({ id: "y24", library_set_id: "m", player_name: "Paul Skenes", year: 2024 }),
      item({ id: "y26", library_set_id: "m", player_name: "Paul Skenes", year: 2026 }),
    ];
    expect(searchCards(items, byId, noStatus, "skenes 2026").map((h) => h.item.id)).toEqual(["y26"]);
  });

  it("uses the status map when present", () => {
    const statusMap = new Map<string, UserStatus>([
      ["a", { status: "owned", serial_owned: null, updated_at: "x" }],
    ]);
    const hits = searchCards([item({ id: "a", library_set_id: "s1" })], setsById, statusMap, "someone");
    expect(hits[0].status).toBe("owned");
  });

  it("ranks exact card number above player-name matches", () => {
    const items = [
      item({ id: "p", library_set_id: "s1", card_number: "5", player_name: "Hol Smith" }),
      item({ id: "n", library_set_id: "s1", card_number: "hol", player_name: "Zed" }),
      item({ id: "r", library_set_id: "s1", card_number: "9", player_name: "Zed Hol" }),
    ];
    const ids = searchCards(items, setsById, noStatus, "hol").map((h) => h.item.id);
    expect(ids).toEqual(["n", "p", "r"]);
  });

  it("skips items whose set is missing and respects the limit", () => {
    const items = [
      item({ id: "x", library_set_id: "gone" }),
      ...Array.from({ length: 12 }, (_, i) =>
        item({ id: `i${i}`, library_set_id: "s1", card_number: String(i + 1) }),
      ),
    ];
    const hits = searchCards(items, setsById, noStatus, "someone", 8);
    expect(hits).toHaveLength(8);
    expect(hits.some((h) => h.item.id === "x")).toBe(false);
  });

  it("orders ties by set year desc then card number", () => {
    const items = [
      item({ id: "old", library_set_id: "s2", card_number: "1" }),
      item({ id: "n10", library_set_id: "s1", card_number: "10" }),
      item({ id: "n2", library_set_id: "s1", card_number: "2" }),
    ];
    const ids = searchCards(items, setsById, noStatus, "someone").map((h) => h.item.id);
    expect(ids).toEqual(["n2", "n10", "old"]);
  });

  it("breaks ties on a multi-year card's own year before the set's", () => {
    const items = [
      item({ id: "y2021", library_set_id: "s1", card_number: "1", year: 2021 }),
      item({ id: "set2023", library_set_id: "s2", card_number: "1" }),
      item({ id: "y2025", library_set_id: "s1", card_number: "1", year: 2025 }),
    ];
    const ids = searchCards(items, setsById, noStatus, "someone").map((h) => h.item.id);
    expect(ids).toEqual(["y2025", "set2023", "y2021"]);
  });
});

describe("cardLabel", () => {
  it("includes the parallel and prefers the card's own year", () => {
    const gold = item({ id: "a", library_set_id: "s1", card_number: "7", parallel: "Gold", year: 2021 });
    expect(cardLabel(gold, bowman)).toBe("#7 Someone · Gold · Bowman Chrome 2021");
    expect(cardLabel(item({ id: "b", library_set_id: "s1", card_number: "7" }), bowman)).toBe(
      "#7 Someone · Bowman Chrome 2024",
    );
  });
});

describe("searchSets", () => {
  it("matches all tokens, orders by year desc then name, honors limit", () => {
    const sets = [
      makeSet({ id: "a", name: "Alpha", year: 2020 }),
      makeSet({ id: "b", name: "Beta", year: 2024 }),
      makeSet({ id: "c", name: "Aardvark", year: 2024 }),
    ];
    expect(searchSets(sets, "chrome").map((s) => s.id)).toEqual(["c", "b", "a"]);
    expect(searchSets(sets, "chrome 2024").map((s) => s.id)).toEqual(["c", "b"]);
    expect(searchSets(sets, "chrome", 1)).toHaveLength(1);
    expect(searchSets(sets, "zzz")).toEqual([]);
  });
});
