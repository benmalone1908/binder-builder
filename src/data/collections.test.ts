import { describe, it, expect, vi, beforeEach } from "vitest";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

import { createCollection, deleteCollection, renameCollection, setSetCollections } from "./collections";

describe("collections data layer", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    mock.resolveWith({ data: null, error: null });
  });

  it("createCollection inserts with the user id and returns the new id", async () => {
    mock.resolveWith({ data: { id: "c1" } });
    const result = await createCollection("u1", "Favorites");
    expect(result).toEqual({ error: null, id: "c1" });
    expect(mock.calls[0]).toEqual({
      table: "user_collections",
      op: "insert",
      args: [{ user_id: "u1", name: "Favorites" }],
    });
  });

  it("createCollection maps 23505 to a friendly message", async () => {
    mock.resolveWith({ error: { code: "23505", message: "duplicate key" } });
    const result = await createCollection("u1", "Favorites");
    expect(result.id).toBeNull();
    expect(result.error?.message).toBe("You already have a collection with that name");
  });

  it("renameCollection maps 23505 and updates by id", async () => {
    await renameCollection("c1", "New");
    expect(mock.calls.map((c) => [c.op, c.args])).toEqual([
      ["update", [{ name: "New" }]],
      ["eq", ["id", "c1"]],
    ]);
    mock.resolveWith({ error: { code: "23505", message: "dup" } });
    expect((await renameCollection("c1", "New")).error?.message).toBe(
      "You already have a collection with that name",
    );
  });

  it("deleteCollection deletes the collection row", async () => {
    const result = await deleteCollection("c1");
    expect(result.error).toBeNull();
    expect(mock.calls.map((c) => [c.table, c.op, c.args])).toEqual([
      ["user_collections", "delete", []],
      ["user_collections", "eq", ["id", "c1"]],
    ]);
  });

  it("setSetCollections deletes only joins in the user's collections, then inserts", async () => {
    mock.resolveFor("user_collections", { data: [{ id: "c1" }, { id: "c2" }] });
    const result = await setSetCollections("u1", "s1", ["c2"]);
    expect(result.error).toBeNull();

    const del = mock.calls.find((c) => c.table === "user_collection_sets" && c.op === "delete")!;
    const inCall = mock.calls.find((c) => c.table === "user_collection_sets" && c.op === "in");
    expect(inCall?.args).toEqual(["user_collection_id", ["c1", "c2"]]);
    const insert = mock.calls.find((c) => c.table === "user_collection_sets" && c.op === "insert")!;
    expect(insert.args).toEqual([[{ library_set_id: "s1", user_collection_id: "c2" }]]);
    expect(mock.calls.indexOf(del)).toBeLessThan(mock.calls.indexOf(insert));
  });

  it("setSetCollections skips the insert when no collections are chosen", async () => {
    mock.resolveFor("user_collections", { data: [{ id: "c1" }] });
    await setSetCollections("u1", "s1", []);
    expect(mock.calls.some((c) => c.op === "insert")).toBe(false);
    expect(mock.calls.some((c) => c.op === "delete")).toBe(true);
  });
});
