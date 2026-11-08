import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

const auth = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: auth.user, isAdmin: false }),
}));

import { MySetsProvider, useMySets } from "./MySetsContext";

type MySetsValue = ReturnType<typeof useMySets>;
let latest: MySetsValue;

function Probe() {
  latest = useMySets();
  return <div data-testid="state">{latest.loading ? "loading" : "ready"}</div>;
}

const renderProvider = () =>
  render(
    <MySetsProvider>
      <Probe />
    </MySetsProvider>,
  );

const item = (id: string, setId = "s1") => ({
  id,
  library_set_id: setId,
  card_number: id,
  player_name: "P",
  team: null,
  parallel: null,
  parallel_print_run: null,
  year: 2024,
});

function seed() {
  mock.resolveFor("user_sets", {
    data: [
      { library_set_id: "s1", added_at: "2026-01-01", notes: "hi", library_sets: { id: "s1", name: "One" } },
      { library_set_id: "s2", added_at: "2026-01-02", notes: null, library_sets: { id: "s2", name: "Empty" } },
    ],
  });
  mock.resolveFor("library_checklist_items", { data: [item("i1"), item("i2"), item("i3")] });
  mock.resolveFor("user_card_status", {
    data: [
      { library_checklist_item_id: "i1", status: "owned", serial_owned: null, updated_at: "t" },
      { library_checklist_item_id: "i2", status: "pending", serial_owned: null, updated_at: "t" },
    ],
  });
  mock.resolveFor("user_collections", { data: [{ id: "c1", name: "A" }] });
  mock.resolveFor("user_collection_sets", {
    data: [{ library_set_id: "s1", user_collection_id: "c1" }],
  });
}

const ready = () => waitFor(() => expect(screen.getByTestId("state").textContent).toBe("ready"));

describe("MySetsProvider", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    auth.user = { id: "u1" };
    seed();
  });

  it("throws outside the provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/MySetsProvider/);
    spy.mockRestore();
  });

  it("loads sets and derives stats, including empty sets", async () => {
    renderProvider();
    await ready();
    expect(latest.sets.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(latest.sets[0].added_at).toBe("2026-01-01");
    expect(latest.sets[0].user_notes).toBe("hi");
    expect(latest.setsById.get("s2")?.name).toBe("Empty");
    expect(latest.statsMap.get("s1")).toEqual({ total: 3, owned: 1, pending: 1, percentage: 33 });
    expect(latest.statsMap.get("s2")).toEqual({ total: 0, owned: 0, pending: 0, percentage: 0 });
    expect(latest.collections).toHaveLength(1);
    expect(latest.joins).toEqual([{ library_set_id: "s1", user_collection_id: "c1" }]);
  });

  it("applyStatus updates statusMap and statsMap without a network call", async () => {
    renderProvider();
    await ready();
    const before = mock.calls.length;
    act(() => latest.applyStatus(["i3"], "owned", "5/10"));
    expect(latest.statusMap.get("i3")).toMatchObject({ status: "owned", serial_owned: "5/10" });
    expect(latest.statsMap.get("s1")).toEqual({ total: 3, owned: 2, pending: 1, percentage: 67 });
    expect(mock.calls.length).toBe(before);
  });

  it("no-ops without a user", async () => {
    auth.user = null;
    renderProvider();
    await ready();
    expect(latest.sets).toEqual([]);
    expect(latest.statsMap.size).toBe(0);
    expect(mock.calls).toEqual([]);
  });

  it("reports a failed load and keeps the previous good data", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    renderProvider();
    await ready();
    expect(latest.error).toBeNull();

    mock.resolveFor("user_card_status", { error: { message: "timeout" } });
    await act(async () => {
      await latest.reload();
    });
    expect(latest.error).toBe("Couldn't load your sets.");
    expect(latest.statsMap.get("s1")).toEqual({ total: 3, owned: 1, pending: 1, percentage: 33 });

    mock.resolveFor("user_card_status", { data: [] });
    await act(async () => {
      await latest.reload();
    });
    expect(latest.error).toBeNull();
    expect(latest.statsMap.get("s1")?.owned).toBe(0);
    spy.mockRestore();
  });

  it("treats a failed user_sets query as an error, not an empty collection", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mock.resolveFor("user_sets", { error: { message: "down" } });
    renderProvider();
    await ready();
    expect(latest.error).toBe("Couldn't load your sets.");
    spy.mockRestore();
  });

  it("skips the joins query when the user has no collections", async () => {
    mock.resolveFor("user_collections", { data: [] });
    renderProvider();
    await ready();
    expect(mock.calls.some((c) => c.table === "user_collection_sets")).toBe(false);
    expect(latest.joins).toEqual([]);
  });
});
