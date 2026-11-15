import { describe, it, expect, vi, beforeEach } from "vitest";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

import {
  countCardsInSet,
  findSetByDetails,
  findSetsBySourceRefs,
  importCapturedSet,
  listBrands,
} from "./library-capture";
import type { SetDetails } from "@/capture/set-details";

const details: SetDetails = {
  name: "2025 Example Heritage - Stars",
  year: 2025,
  sport: "baseball",
  brand: "Example",
  product_line: "Heritage",
  set_type: "insert",
  insert_set_name: "Stars",
};

describe("library capture data layer", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    mock.client.from.mockClear();
    mock.resolveWith({ data: null, error: null });
  });

  describe("importCapturedSet", () => {
    const input = {
      details,
      sourceRef: "123",
      sourceUrl: "https://source.example/Checklist.aspx?id=123",
      cards: [
        { card_number: "1", player_name: "Ann Able", team: "Reds", notes: "RC", variation: false },
        { card_number: "2", player_name: "Bob Baker", team: null, notes: null, variation: true },
      ],
      addToMySets: true,
    };

    it("issues one rpc with trimmed cards and source fields on the set", async () => {
      mock.resolveWith({ data: { set_id: "s1", created: true, added: 2, skipped: 0 } });
      await importCapturedSet(input);
      const rpcs = mock.calls.filter((c) => c.op === "rpc");
      expect(rpcs).toHaveLength(1);
      expect(rpcs[0]).toEqual({
        table: "import_library_set",
        op: "rpc",
        args: [
          {
            p_set: { ...details, source_ref: "123", source_url: input.sourceUrl },
            p_cards: [
              { card_number: "1", player_name: "Ann Able", team: "Reds", notes: "RC" },
              { card_number: "2", player_name: "Bob Baker", team: null, notes: null },
            ],
            p_add_to_my_sets: true,
          },
        ],
      });
    });

    it("maps the JSON result", async () => {
      mock.resolveWith({ data: { set_id: "s1", created: true, added: 2, skipped: 1 } });
      expect(await importCapturedSet(input)).toEqual({
        data: { setId: "s1", created: true, added: 2, skipped: 1 },
        error: null,
      });
    });

    it("returns the error message on failure", async () => {
      mock.resolveWith({ error: { message: "not allowed" } });
      expect(await importCapturedSet(input)).toEqual({ data: null, error: { message: "not allowed" } });
    });
  });

  describe("findSetsBySourceRefs", () => {
    it("issues no query for empty input", async () => {
      const result = await findSetsBySourceRefs([]);
      expect(result.size).toBe(0);
      expect(mock.client.from).not.toHaveBeenCalled();
    });

    it("queries with .in and keys the map by source_ref", async () => {
      mock.resolveWith({
        data: [
          { id: "a", name: "One", source_ref: "1" },
          { id: "b", name: "Two", source_ref: "2" },
        ],
      });
      const result = await findSetsBySourceRefs(["1", "2"]);
      const inCall = mock.calls.find((c) => c.op === "in");
      expect(inCall).toEqual({ table: "library_sets", op: "in", args: ["source_ref", ["1", "2"]] });
      expect([...result.keys()]).toEqual(["1", "2"]);
      expect(result.get("2")).toEqual({ id: "b", name: "Two", source_ref: "2" });
    });

    it("throws on a Supabase error", async () => {
      mock.resolveWith({ error: { message: "boom" } });
      await expect(findSetsBySourceRefs(["1"])).rejects.toThrow("boom");
    });
  });

  describe("listBrands", () => {
    it("returns brand names", async () => {
      mock.resolveWith({ data: [{ name: "Example" }, { name: "Other" }] });
      expect(await listBrands()).toEqual(["Example", "Other"]);
    });

    it("returns [] on error", async () => {
      mock.resolveWith({ error: { message: "boom" } });
      expect(await listBrands()).toEqual([]);
    });
  });

  describe("findSetByDetails", () => {
    it("matches every part of the uniqueness rule", async () => {
      mock.resolveWith({ data: { id: "s1", name: details.name, source_ref: null } });
      const found = await findSetByDetails(details);
      expect(found).toEqual({ id: "s1", name: details.name, source_ref: null });
      const eqs = mock.calls.filter((c) => c.op === "eq").map((c) => c.args);
      expect(eqs).toEqual([
        ["name", details.name],
        ["year", 2025],
        ["brand", "Example"],
        ["product_line", "Heritage"],
        ["set_type", "insert"],
        ["insert_set_name", "Stars"],
      ]);
    });

    it("matches a null insert_set_name with .is, not .eq", async () => {
      await findSetByDetails({ ...details, set_type: "base", insert_set_name: null });
      expect(mock.calls.some((c) => c.op === "is" && c.args[0] === "insert_set_name" && c.args[1] === null)).toBe(true);
      expect(mock.calls.some((c) => c.op === "eq" && c.args[0] === "insert_set_name")).toBe(false);
    });

    it("returns null when nothing matches", async () => {
      expect(await findSetByDetails(details)).toBeNull();
    });

    it("throws on a Supabase error", async () => {
      mock.resolveWith({ error: { message: "boom" } });
      await expect(findSetByDetails(details)).rejects.toThrow("boom");
    });
  });

  describe("countCardsInSet", () => {
    it("returns the head count", async () => {
      mock.resolveWith({ count: 42 });
      expect(await countCardsInSet("s1")).toBe(42);
      expect(mock.calls[0]).toEqual({
        table: "library_checklist_items",
        op: "select",
        args: ["id", { count: "exact", head: true }],
      });
      expect(mock.calls[1]).toEqual({
        table: "library_checklist_items",
        op: "eq",
        args: ["library_set_id", "s1"],
      });
    });

    it("returns null on error", async () => {
      mock.resolveWith({ error: { message: "boom" } });
      expect(await countCardsInSet("s1")).toBeNull();
    });
  });
});
