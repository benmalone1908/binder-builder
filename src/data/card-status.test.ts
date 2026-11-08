import { describe, it, expect, vi, beforeEach } from "vitest";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

import { setCardStatus, setCardStatuses, setSerialOwned } from "./card-status";

const CONFLICT = { onConflict: "user_id,library_checklist_item_id" };

describe("card-status data layer", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    mock.resolveWith({ data: null, error: null });
  });

  it("setCardStatus upserts one row with the conflict target", async () => {
    const result = await setCardStatus("u1", "i1", "owned");
    expect(result.error).toBeNull();
    expect(mock.calls).toEqual([
      {
        table: "user_card_status",
        op: "upsert",
        args: [
          { user_id: "u1", library_checklist_item_id: "i1", status: "owned" },
          CONFLICT,
        ],
      },
    ]);
  });

  it("setCardStatus includes the serial when provided", async () => {
    await setCardStatus("u1", "i1", "owned", "17");
    expect(mock.calls[0].args[0]).toMatchObject({ serial_owned: "17" });
  });

  it("setCardStatuses sends a single upsert with N rows", async () => {
    await setCardStatuses("u1", ["a", "b", "c"], "pending");
    expect(mock.calls).toHaveLength(1);
    const [rows, opts] = mock.calls[0].args as [unknown[], unknown];
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual({ user_id: "u1", library_checklist_item_id: "b", status: "pending" });
    expect(opts).toEqual(CONFLICT);
  });

  it("setCardStatuses is a no-op for an empty list", async () => {
    const result = await setCardStatuses("u1", [], "owned");
    expect(result.error).toBeNull();
    expect(mock.calls).toHaveLength(0);
  });

  it("setSerialOwned upserts the serial as owned", async () => {
    await setSerialOwned("u1", "i1", null);
    expect(mock.calls[0].args).toEqual([
      { user_id: "u1", library_checklist_item_id: "i1", status: "owned", serial_owned: null },
      CONFLICT,
    ]);
  });

  it("surfaces errors", async () => {
    mock.resolveWith({ error: new Error("boom") });
    const result = await setCardStatus("u1", "i1", "need");
    expect(result.error?.message).toBe("boom");
  });
});
