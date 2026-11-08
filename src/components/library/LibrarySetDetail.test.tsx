import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Tables } from "@/integrations/supabase/types";
import type { ChecklistItem } from "@/lib/checklist";
import { STATUS_LABELS } from "@/lib/status";
import { makeSet } from "@/test/fixtures";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, isAdmin: auth.isAdmin }),
}));

const mySets = vi.hoisted(() => ({ sets: [] as unknown[], reload: vi.fn(), applyStatus: vi.fn() }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets }));

const addSet = vi.hoisted(() => vi.fn());
vi.mock("@/data/user-sets", () => ({ addSetToMySets: addSet }));

const toastFn = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastFn }));

// Stand-in whose Save fires onSuccess, the path a real edit takes after the row is written.
vi.mock("@/components/sets/SetFormDialog", () => ({
  SetFormDialog: ({ open, onSuccess }: { open: boolean; onSuccess(): void }) =>
    open ? (
      <button type="button" onClick={onSuccess}>
        Save set
      </button>
    ) : null,
}));

const checklist = vi.hoisted(() => ({
  set: {
    id: "s1",
    brand: "Topps",
    cover_image_url: null,
    created_at: "2026-01-01",
    insert_set_name: null,
    name: "Topps Chrome",
    notes: null,
    parent_set_id: null,
    product_line: "Chrome",
    set_type: "base",
    sport: "baseball",
    updated_at: "2026-01-01",
    year: 2024,
  } as unknown as Tables<"library_sets">,
  items: [
    {
      id: "i1",
      card_number: "1",
      created_at: "2026-01-01",
      display_order: null,
      library_set_id: "s1",
      parallel: null,
      parallel_print_run: null,
      player_name: "Mike Trout",
      serial_owned: null,
      status: "need",
      team: "Angels",
      year: null,
    } as unknown as ChecklistItem,
  ],
}));

vi.mock("@/hooks/useChecklist", () => ({
  useChecklist: () => ({
    set: checklist.set,
    userSet: null,
    items: checklist.items,
    loading: false,
    notFound: false,
    reload: async () => {},
    updateStatus: vi.fn(),
    patchItems: vi.fn(),
  }),
}));

import { LibrarySetDetail } from "./LibrarySetDetail";

function renderDetail(onLibraryChanged?: () => void) {
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <LibrarySetDetail setId="s1" onLibraryChanged={onLibraryChanged} />
    </MemoryRouter>,
  );
}

describe("LibrarySetDetail", () => {
  beforeEach(() => {
    auth.isAdmin = false;
    mySets.sets = [];
    mySets.reload.mockReset();
    addSet.mockReset();
    toastFn.success.mockReset();
  });

  it("shows the checklist with no status buttons, checkboxes, or Notes", () => {
    renderDetail();
    expect(screen.getByText("Mike Trout")).toBeInTheDocument();
    for (const name of Object.values(STATUS_LABELS)) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /Notes/ })).not.toBeInTheDocument();
  });

  it("offers Add to my sets when the set is not in My Sets, and adds it", async () => {
    addSet.mockResolvedValue({ error: null, alreadyAdded: false });
    renderDetail();
    await userEvent.click(screen.getByRole("button", { name: "Add to my sets" }));
    expect(addSet).toHaveBeenCalledWith("u1", "s1");
    expect(toastFn.success).toHaveBeenCalled();
    expect(mySets.reload).toHaveBeenCalled();
  });

  it("shows In my sets with a link to the set when it is already added", () => {
    mySets.sets = [makeSet({ id: "s1" })];
    renderDetail();
    expect(screen.queryByRole("button", { name: "Add to my sets" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /In my sets/ })).toHaveAttribute("href", "/sets/s1");
  });

  it("hides Edit set from non-admins", () => {
    renderDetail();
    expect(screen.queryByRole("button", { name: /Edit set/ })).not.toBeInTheDocument();
  });

  it("shows Edit set to admins", () => {
    auth.isAdmin = true;
    renderDetail();
    expect(screen.getByRole("button", { name: /Edit set/ })).toBeInTheDocument();
  });

  it("tells the page the library changed after an admin edits the set", async () => {
    auth.isAdmin = true;
    const onLibraryChanged = vi.fn();
    renderDetail(onLibraryChanged);
    await userEvent.click(screen.getByRole("button", { name: /Edit set/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save set" }));
    await waitFor(() => expect(onLibraryChanged).toHaveBeenCalledTimes(1));
  });
});
