import { describe, test, expect } from "vitest";
import {
  compareCardNumbers,
  mergeUserStatus,
  sortChecklistItems,
  filterChecklistItems,
  computeStats,
  groupByYear,
  type ChecklistItem,
} from "./checklist";

let seq = 0;
function item(over: Partial<ChecklistItem> = {}): ChecklistItem {
  seq += 1;
  return {
    id: `id-${seq}`,
    library_set_id: "set-1",
    card_number: String(seq),
    player_name: "Player",
    team: null,
    subset_name: null,
    parallel: null,
    parallel_print_run: null,
    serial_owned: null,
    year: null,
    status: "need",
    display_order: null,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

describe("compareCardNumbers", () => {
  test("compares numeric suffixes numerically", () => {
    expect(compareCardNumbers("BCP-9", "BCP-10")).toBeLessThan(0);
  });
  test("falls back to string compare for lettered suffixes", () => {
    expect(compareCardNumbers("1a", "1b")).toBeLessThan(0);
  });
  test("compares prefixes before numbers", () => {
    expect(compareCardNumbers("US-170", "7")).toBeGreaterThan(0);
  });
});

describe("mergeUserStatus", () => {
  test("defaults to need with no serial when no user row exists", () => {
    const [out] = mergeUserStatus([item({ id: "a" })], []);
    expect(out.status).toBe("need");
    expect(out.serial_owned).toBeNull();
  });
  test("ignores legacy library status and serial_owned", () => {
    const [out] = mergeUserStatus(
      [item({ id: "a", status: "owned", serial_owned: "12/99" })],
      [],
    );
    expect(out.status).toBe("need");
    expect(out.serial_owned).toBeNull();
  });
  test("applies the user's status and serial, not the legacy serial", () => {
    const [out] = mergeUserStatus(
      [item({ id: "a", serial_owned: "legacy" })],
      [{ library_checklist_item_id: "a", status: "pending", serial_owned: null }],
    );
    expect(out.status).toBe("pending");
    expect(out.serial_owned).toBeNull();
  });
});

describe("filterChecklistItems", () => {
  const items = [
    item({ player_name: "Mike Trout", status: "owned", parallel: "Gold" }),
    item({ player_name: "Shohei Ohtani", team: "Dodgers", status: "need" }),
  ];
  test("search overrides status filter", () => {
    const out = filterChecklistItems(items, { search: "trout", status: "need" });
    expect(out.map((i) => i.player_name)).toEqual(["Mike Trout"]);
  });
  test("search matches team and parallel case-insensitively", () => {
    expect(filterChecklistItems(items, { search: "DODGERS", status: "all" })).toHaveLength(1);
    expect(filterChecklistItems(items, { search: "gold", status: "all" })).toHaveLength(1);
  });
  test("empty search applies the status filter", () => {
    expect(filterChecklistItems(items, { search: "", status: "owned" })).toHaveLength(1);
    expect(filterChecklistItems(items, { search: "", status: "all" })).toHaveLength(2);
  });
});

describe("computeStats", () => {
  test("counts statuses and rounds percentage", () => {
    const s = computeStats([
      item({ status: "owned" }),
      item({ status: "pending" }),
      item({ status: "need" }),
    ]);
    expect(s).toEqual({ total: 3, owned: 1, pending: 1, need: 1, percentage: 33 });
  });
  test("is 0 percent for an empty list", () => {
    expect(computeStats([]).percentage).toBe(0);
  });
});

describe("sortChecklistItems", () => {
  test("non-rainbow sorts by card number", () => {
    const out = sortChecklistItems(
      [item({ card_number: "BCP-10" }), item({ card_number: "BCP-9" })],
      "base",
    );
    expect(out.map((i) => i.card_number)).toEqual(["BCP-9", "BCP-10"]);
  });
  test("rainbow puts display_order first, then no print run, then larger runs first", () => {
    const ordered = item({ parallel: "Ordered", display_order: 1, parallel_print_run: "5" });
    const plain = item({ parallel: "Base" });
    const big = item({ parallel: "Big", parallel_print_run: "299" });
    const small = item({ parallel: "Small", parallel_print_run: "10" });
    const out = sortChecklistItems([small, big, plain, ordered], "rainbow");
    expect(out.map((i) => i.parallel)).toEqual(["Ordered", "Base", "Big", "Small"]);
  });
  test("does not mutate the input", () => {
    const input = [item({ card_number: "2" }), item({ card_number: "1" })];
    sortChecklistItems(input, "base");
    expect(input[0].card_number).toBe("2");
  });
});

describe("groupByYear", () => {
  const a1 = item({ year: 2021, status: "owned" });
  const a2 = item({ year: 2021, status: "need" });
  const b = item({ year: 2020, parallel: "Gold" });
  const c = item({ year: 2020, parallel: "Blue" });
  const d = item({ year: 2020, parallel: "Gold" });
  const e = item({ year: 2020 });
  const n = item({ year: null });
  const all = [a1, a2, b, c, d, e, n];

  test("orders years ascending with null last", () => {
    expect(groupByYear(all, all).map((g) => g.year)).toEqual([2020, 2021, null]);
  });
  test("puts the base group first, then parallels by first appearance", () => {
    const g2020 = groupByYear(all, all)[0];
    expect(g2020.groups.map((g) => g.parallel)).toEqual([null, "Gold", "Blue"]);
    expect(g2020.groups[1].items).toEqual([b, d]);
  });
  test("treats an empty-string parallel as the base group", () => {
    const blank = item({ year: 2022, parallel: "" });
    const plain = item({ year: 2022 });
    const [g] = groupByYear([blank, plain], [blank, plain]);
    expect(g.groups).toHaveLength(1);
    expect(g.groups[0]).toEqual({ parallel: null, items: [blank, plain] });
  });
  test("computes stats from all items, not just filtered", () => {
    const out = groupByYear([a1], all);
    expect(out).toHaveLength(1);
    expect(out[0].stats).toMatchObject({ total: 2, owned: 1, need: 1, percentage: 50 });
  });
});
