import { describe, it, expect, vi, beforeEach } from "vitest";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

import {
  addSetToCollection,
  createCollection,
  deleteCollection,
  removeSetFromCollection,
  renameCollection,
} from "./collections";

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

  it("addSetToCollection inserts one join row", async () => {
    const result = await addSetToCollection("s1", "c2");
    expect(result.error).toBeNull();
    expect(mock.calls).toEqual([
      {
        table: "user_collection_sets",
        op: "insert",
        args: [{ library_set_id: "s1", user_collection_id: "c2" }],
      },
    ]);
  });

  it("addSetToCollection treats an existing membership as success", async () => {
    mock.resolveWith({ error: { code: "23505", message: "duplicate key" } });
    expect((await addSetToCollection("s1", "c2")).error).toBeNull();
  });

  it("removeSetFromCollection deletes the one join matching both ids", async () => {
    const result = await removeSetFromCollection("s1", "c2");
    expect(result.error).toBeNull();
    expect(mock.calls.map((c) => [c.table, c.op, c.args])).toEqual([
      ["user_collection_sets", "delete", []],
      ["user_collection_sets", "eq", ["library_set_id", "s1"]],
      ["user_collection_sets", "eq", ["user_collection_id", "c2"]],
    ]);
  });

  it("removeSetFromCollection surfaces errors", async () => {
    mock.resolveWith({ error: { message: "boom" } });
    expect((await removeSetFromCollection("s1", "c2")).error?.message).toBe("boom");
  });
});
