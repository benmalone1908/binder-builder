import { describe, it, expect, vi, beforeEach } from "vitest";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

import { addSetToMySets, removeSetFromMySets, updateMySetNotes } from "./user-sets";

describe("user-sets data layer", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    mock.resolveWith({ data: null, error: null });
  });

  it("addSetToMySets inserts into user_sets", async () => {
    const result = await addSetToMySets("u1", "s1");
    expect(result).toEqual({ error: null, alreadyAdded: false });
    expect(mock.calls[0]).toEqual({
      table: "user_sets",
      op: "insert",
      args: [{ user_id: "u1", library_set_id: "s1" }],
    });
  });

  it("addSetToMySets maps 23505 to alreadyAdded", async () => {
    mock.resolveWith({ error: { code: "23505", message: "duplicate" } });
    const result = await addSetToMySets("u1", "s1");
    expect(result).toEqual({ error: null, alreadyAdded: true });
  });

  it("addSetToMySets returns other errors", async () => {
    mock.resolveWith({ error: { code: "42501", message: "denied" } });
    const result = await addSetToMySets("u1", "s1");
    expect(result.alreadyAdded).toBe(false);
    expect(result.error?.message).toBe("denied");
  });

  it("removeSetFromMySets deletes the user_sets row before the statuses", async () => {
    mock.resolveWith({ data: [{ id: "i1" }, { id: "i2" }] });
    const result = await removeSetFromMySets("u1", "s1");
    expect(result.error).toBeNull();

    const deletes = mock.calls.filter((c) => c.op === "delete");
    expect(deletes.map((c) => c.table)).toEqual(["user_sets", "user_card_status"]);

    const statusIn = mock.calls.find(
      (c) => c.table === "user_card_status" && c.op === "in",
    );
    expect(statusIn?.args).toEqual(["library_checklist_item_id", ["i1", "i2"]]);
    const range = mock.calls.find((c) => c.table === "library_checklist_items" && c.op === "range");
    expect(range?.args).toEqual([0, 999]);
  });

  it("removeSetFromMySets pages item ids in 1000s", async () => {
    const full = Array.from({ length: 1000 }, (_, i) => ({ id: `i${i}` }));
    let page = 0;
    const from = mock.client.from.getMockImplementation()!;
    mock.client.from.mockImplementation((table: string) => {
      const builder = from(table) as Record<string, unknown>;
      if (table === "library_checklist_items") {
        const data = page++ === 0 ? full : [{ id: "last" }];
        builder.then = (onFulfilled: (v: unknown) => unknown) =>
          Promise.resolve({ data, error: null }).then(onFulfilled);
      }
      return builder;
    });
    try {
      await removeSetFromMySets("u1", "s1");
    } finally {
      mock.client.from.mockImplementation(from);
    }
    const ranges = mock.calls.filter((c) => c.table === "library_checklist_items" && c.op === "range");
    expect(ranges.map((c) => c.args)).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(mock.calls.filter((c) => c.table === "user_card_status" && c.op === "delete")).toHaveLength(2);
  });

  it("removeSetFromMySets stops before touching statuses if the user_sets delete fails", async () => {
    mock.resolveWith({ error: { message: "denied" } });
    const result = await removeSetFromMySets("u1", "s1");
    expect(result.error).toEqual({ message: "denied" });
    expect(mock.calls.some((c) => c.table === "user_card_status")).toBe(false);
  });

  it("removeSetFromMySets skips the status delete when the set has no items", async () => {
    mock.resolveWith({ data: [] });
    await removeSetFromMySets("u1", "s1");
    const deletes = mock.calls.filter((c) => c.op === "delete");
    expect(deletes.map((c) => c.table)).toEqual(["user_sets"]);
  });

  it("updateMySetNotes updates the user's row", async () => {
    await updateMySetNotes("u1", "s1", "hi");
    expect(mock.calls.map((c) => [c.table, c.op, c.args])).toEqual([
      ["user_sets", "update", [{ notes: "hi" }]],
      ["user_sets", "eq", ["user_id", "u1"]],
      ["user_sets", "eq", ["library_set_id", "s1"]],
    ]);
  });
});
