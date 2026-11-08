import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { makeSet } from "@/test/fixtures";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, isAdmin: false }),
}));
vi.mock("@/contexts/MySetsContext", () => ({
  useMySets: () => ({ sets: [], reload: vi.fn() }),
}));

import { useLibrarySets } from "./useLibrarySets";
import { LibraryListPane } from "@/components/library/LibraryListPane";
import { DEFAULT_LIBRARY_FILTERS } from "@/lib/library-filters";

const librarySets = [
  makeSet({ id: "base", name: "Chrome Base", set_type: "base" }),
  makeSet({ id: "ins", name: "Chrome Insert", set_type: "insert", insert_set_name: "Future Stars" }),
  makeSet({ id: "rb", name: "Trout Rainbow", set_type: "rainbow" }),
  makeSet({ id: "my", name: "Multi Year", set_type: "multi_year_insert" }),
  makeSet({ id: "bk", name: "Hoops", sport: "basketball" }),
];

describe("useLibrarySets", () => {
  beforeEach(() => {
    mock.resolveFor("library_sets", { data: librarySets });
    mock.resolveFor("library_checklist_items", {
      data: [
        { id: "a", library_set_id: "base" },
        { id: "b", library_set_id: "base" },
        { id: "c", library_set_id: "ins" },
      ],
    });
  });

  it("excludes rainbow and multi-year sets and counts cards per set", async () => {
    const { result } = renderHook(() => useLibrarySets());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.sets.map((s) => s.id).sort()).toEqual(["base", "bk", "ins"]);
    expect(result.current.cardCounts.get("base")).toBe(2);
    expect(result.current.cardCounts.get("ins")).toBe(1);
  });

  it("lists only baseball sets under the default filters", async () => {
    const { result } = renderHook(() => useLibrarySets());
    await waitFor(() => expect(result.current.loading).toBe(false));
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LibraryListPane
          sets={result.current.sets}
          cardCounts={result.current.cardCounts}
          loading={false}
          selectedId={null}
          onSelect={() => {}}
          filters={DEFAULT_LIBRARY_FILTERS}
          onFiltersChange={() => {}}
        />
      </MemoryRouter>,
    );
    const list = within(screen.getByRole("navigation", { name: "Library sets" }));
    expect(list.getByText("Chrome Base")).toBeInTheDocument();
    expect(list.getByText("Chrome Insert")).toBeInTheDocument();
    expect(list.queryByText("Hoops")).not.toBeInTheDocument();
    expect(list.queryByText("Trout Rainbow")).not.toBeInTheDocument();
  });
});
