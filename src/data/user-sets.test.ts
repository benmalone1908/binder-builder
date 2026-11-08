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

  it("removeSetFromMySets deletes statuses before the user_sets row", async () => {
    mock.resolveWith({ data: [{ id: "i1" }, { id: "i2" }] });
    const result = await removeSetFromMySets("u1", "s1");
    expect(result.error).toBeNull();

    const deletes = mock.calls.filter((c) => c.op === "delete");
    expect(deletes.map((c) => c.table)).toEqual(["user_card_status", "user_sets"]);

    const statusIn = mock.calls.find(
      (c) => c.table === "user_card_status" && c.op === "in",
    );
    expect(statusIn?.args).toEqual(["library_checklist_item_id", ["i1", "i2"]]);
    expect(mock.calls.indexOf(deletes[0])).toBeLessThan(mock.calls.indexOf(deletes[1]));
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
