import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Tables } from "@/integrations/supabase/types";
import type { ChecklistItem } from "@/lib/checklist";
import type { CardStatus } from "@/lib/status";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, isAdmin: auth.isAdmin }),
}));

const mySets = vi.hoisted(() => ({ applyStatus: vi.fn(), reload: vi.fn() }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets }));

const toastFn = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
);
vi.mock("sonner", () => ({ toast: toastFn }));

const fake = vi.hoisted(() => ({
  set: null as unknown,
  items: [] as unknown[],
  loadError: false,
  updateStatus: vi.fn(),
}));
vi.mock("@/hooks/useChecklist", () => ({ useChecklist: () => useFakeChecklist() }));

// Stateful stand-in so status changes re-render the component like the real hook.
function useFakeChecklist() {
  const [items, setItems] = useState(fake.items as ChecklistItem[]);
  fake.updateStatus.mockImplementation(async (ids: string[], status: CardStatus, serial?: string | null) => {
    setItems((prev) =>
      prev.map((i) =>
        ids.includes(i.id) ? { ...i, status, ...(serial !== undefined ? { serial_owned: serial } : {}) } : i,
      ),
    );
    return true;
  });
  return {
    set: fake.set as Tables<"library_sets">,
    userSet: null,
    items,
    loading: false,
    notFound: false,
    loadError: fake.loadError,
    reload: async () => {},
    updateStatus: fake.updateStatus,
    patchItems: (patch: (i: ChecklistItem[]) => ChecklistItem[]) => setItems(patch),
  };
}

import { Checklist } from "./Checklist";

function makeLibrarySet(overrides: Partial<Tables<"library_sets">> = {}): Tables<"library_sets"> {
  return {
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
    ...overrides,
  } as Tables<"library_sets">;
}

function makeItem(overrides: Partial<ChecklistItem> & { id: string }): ChecklistItem {
  return {
    card_number: overrides.id,
    created_at: "2026-01-01",
    display_order: null,
    library_set_id: "s1",
    parallel: null,
    parallel_print_run: null,
    player_name: `Player ${overrides.id}`,
    serial_owned: null,
    status: "need",
    subset_name: null,
    team: null,
    updated_at: "2026-01-01",
    year: 2024,
    ...overrides,
  };
}

function setup(set: Tables<"library_sets">, items: ChecklistItem[]) {
  fake.set = set;
  fake.items = items;
}

function rowStatus(name: string) {
  const row = screen.getByText(name).closest("tr")!;
  return within(row)
    .getAllByRole("button")
    .find((b) => b.getAttribute("aria-pressed") === "true")?.textContent;
}

const trout = makeItem({ id: "1", player_name: "Mike Trout" });
const ohtani = makeItem({ id: "2", player_name: "Shohei Ohtani", status: "owned" });

describe("Checklist", () => {
  beforeEach(() => {
    auth.isAdmin = false;
    fake.loadError = false;
    fake.updateStatus = vi.fn();
    toastFn.mockClear();
    mySets.applyStatus.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults to the Need filter and hides owned rows", () => {
    setup(makeLibrarySet(), [trout, ohtani]);
    render(<Checklist setId="s1" />);
    const filter = screen.getByRole("group", { name: "Filter by status" });
    expect(within(filter).getByRole("button", { name: /Need/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Mike Trout")).toBeInTheDocument();
    expect(screen.queryByText("Shohei Ohtani")).not.toBeInTheDocument();
  });

  it("lets a marked row leave after the timeout and offers Undo", async () => {
    vi.useFakeTimers();
    setup(makeLibrarySet(), [trout, ohtani]);
    render(<Checklist setId="s1" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Have" }));
    });
    expect(screen.getByText("Mike Trout")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByText("Mike Trout")).not.toBeInTheDocument();
    expect(screen.getByText("Nothing left to find in this view.")).toBeInTheDocument();

    expect(toastFn).toHaveBeenCalledWith(
      "Marked Have",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );
    const options = toastFn.mock.calls[0][1] as { action: { onClick(): void } };
    await act(async () => {
      options.action.onClick();
    });
    expect(fake.updateStatus).toHaveBeenLastCalledWith(["1"], "need");
  });

  it("hides admin-only actions from non-admins", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet(), [trout, makeItem({ id: "3", player_name: "Aaron Judge" })]);
    render(<Checklist setId="s1" />);

    await user.click(screen.getByRole("button", { name: /^Actions/ }));
    expect(screen.getByRole("menuitem", { name: "Export CSV" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Import cards" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("checkbox", { name: "Select Mike Trout" }));
    await user.click(screen.getByRole("button", { name: /^Selected/ }));
    expect(screen.getByRole("menuitem", { name: "Mark Have" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete selected" })).not.toBeInTheDocument();
  });

  it("renders no checkboxes, status buttons, or Actions menu when readOnly", () => {
    setup(makeLibrarySet(), [trout, ohtani]);
    render(<Checklist setId="s1" readOnly />);
    expect(screen.getByText("Mike Trout")).toBeInTheDocument();
    // Browsing defaults to All so owned cards are not hidden.
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Have" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Actions/ })).not.toBeInTheDocument();
  });

  it("collapses a fully owned year under Need and expands it under All", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet({ set_type: "multi_year_insert" }), [
      makeItem({ id: "a", year: 2023, status: "owned" }),
      makeItem({ id: "b", year: 2023, status: "owned" }),
      makeItem({ id: "c", year: 2024 }),
    ]);
    render(<Checklist setId="s1" />);

    expect(screen.getByRole("button", { name: /2023 · 2 \/ 2 · 0 need/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /2024 · 0 \/ 1 · 1 need/ })).toHaveAttribute("aria-expanded", "true");

    const filter = screen.getByRole("group", { name: "Filter by status" });
    await user.click(within(filter).getByRole("button", { name: /All/ }));
    expect(screen.getByRole("button", { name: /2023 ·/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Player a")).toBeInTheDocument();
  });

  it("tells users an empty set has no cards yet", () => {
    setup(makeLibrarySet(), []);
    render(<Checklist setId="s1" />);
    expect(screen.getByText("No cards in this set yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import cards" })).not.toBeInTheDocument();
  });

  it("lets a rainbow row's checkbox enable Selected, without bulk paste in Actions", async () => {
    auth.isAdmin = true;
    const user = userEvent.setup();
    setup(makeLibrarySet({ set_type: "rainbow" }), [
      makeItem({ id: "r1", card_number: "7", parallel: "Gold", display_order: 0 }),
      makeItem({ id: "r2", card_number: "7", parallel: "Blue", display_order: 1 }),
    ]);
    render(<Checklist setId="s1" />);

    await user.click(screen.getByRole("button", { name: /^Actions/ }));
    expect(screen.queryByRole("menuitem", { name: /Bulk status/ })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("checkbox", { name: "Select Gold" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Selected/ }));
    expect(screen.getByRole("menuitem", { name: "Mark Have" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete selected" })).toBeInTheDocument();
  });

  it("clears the selection when the status filter changes", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet(), [trout, ohtani]);
    render(<Checklist setId="s1" />);
    await user.click(screen.getByRole("checkbox", { name: "Select Mike Trout" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    const filter = screen.getByRole("group", { name: "Filter by status" });
    await user.click(within(filter).getByRole("button", { name: /All/ }));
    expect(screen.queryByText("1 selected")).not.toBeInTheDocument();
  });

  it("says Serial saved, with no Undo, when only an owned card's serial changes", async () => {
    const user = userEvent.setup();
    const owned = makeItem({
      id: "5",
      player_name: "Mike Trout",
      status: "owned",
      parallel_print_run: "50",
      serial_owned: "7",
    });
    setup(makeLibrarySet(), [owned]);
    render(<Checklist setId="s1" />);
    await user.type(screen.getByRole("textbox", { name: "Search cards" }), "Trout");
    await user.click(screen.getByText("/ 50 · #7"));
    await user.type(screen.getByLabelText("Which serial number did you get?"), "9");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(fake.updateStatus).toHaveBeenCalledWith(["5"], "owned", "9");
    expect(toastFn.success).toHaveBeenCalledWith("Serial saved");
    expect(toastFn).not.toHaveBeenCalled();
  });

  it("undoes Mark all shown by restoring each card's prior status and serial", async () => {
    const user = userEvent.setup();
    const judge = makeItem({ id: "3", player_name: "Aaron Judge", status: "pending" });
    const soto = makeItem({ id: "4", player_name: "Juan Soto", status: "owned", serial_owned: "12" });
    setup(makeLibrarySet(), [trout, judge, soto]);
    render(<Checklist setId="s1" />);
    const filter = screen.getByRole("group", { name: "Filter by status" });
    await user.click(within(filter).getByRole("button", { name: /All/ }));

    await user.click(screen.getByRole("button", { name: /^Actions/ }));
    act(() => screen.getByRole("menuitem", { name: "Mark all shown as" }).focus());
    await user.keyboard("{ArrowRight}");
    await user.click(await screen.findByRole("menuitem", { name: "Need" }));
    expect(fake.updateStatus).toHaveBeenLastCalledWith(["1", "3", "4"], "need", null);
    expect(rowStatus("Aaron Judge")).toBe("Need");
    expect(rowStatus("Juan Soto")).toBe("Need");

    expect(toastFn).toHaveBeenCalledWith(
      "Marked 3 cards Need",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );
    const options = toastFn.mock.calls[0][1] as { action: { onClick(): void } };
    await act(async () => {
      options.action.onClick();
    });
    expect(fake.updateStatus).toHaveBeenCalledWith(["1"], "need", null);
    expect(fake.updateStatus).toHaveBeenCalledWith(["3"], "pending", null);
    expect(fake.updateStatus).toHaveBeenCalledWith(["4"], "owned", "12");
    expect(rowStatus("Mike Trout")).toBe("Need");
    expect(rowStatus("Aaron Judge")).toBe("Pending");
    expect(rowStatus("Juan Soto")).toBe("Have");
  });

  it("offers Undo after marking selected cards", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet(), [trout, makeItem({ id: "3", player_name: "Aaron Judge" })]);
    render(<Checklist setId="s1" />);
    await user.click(screen.getByRole("checkbox", { name: "Select Mike Trout" }));
    await user.click(screen.getByRole("button", { name: /^Selected/ }));
    await user.click(screen.getByRole("menuitem", { name: "Mark Pending" }));
    const options = toastFn.mock.calls[0][1] as { action: { label: string; onClick(): void } };
    expect(options.action.label).toBe("Undo");
    await act(async () => {
      options.action.onClick();
    });
    expect(fake.updateStatus).toHaveBeenLastCalledWith(["1"], "need", null);
  });

  it("clears the serial when an owned card is marked Need", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet(), [makeItem({ id: "5", player_name: "Mike Trout", status: "owned", serial_owned: "7" })]);
    render(<Checklist setId="s1" />);
    const filter = screen.getByRole("group", { name: "Filter by status" });
    await user.click(within(filter).getByRole("button", { name: /All/ }));
    const row = screen.getByText("Mike Trout").closest("tr")!;
    await user.click(within(row).getByRole("button", { name: "Need" }));
    expect(fake.updateStatus).toHaveBeenCalledWith(["5"], "need", null);
  });

  it("drops a marked card from the selection when it leaves the view", async () => {
    const user = userEvent.setup();
    setup(makeLibrarySet(), [trout, makeItem({ id: "3", player_name: "Aaron Judge" })]);
    render(<Checklist setId="s1" />);
    await user.click(screen.getByRole("checkbox", { name: "Select Mike Trout" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    const row = screen.getByText("Mike Trout").closest("tr")!;
    await user.click(within(row).getByRole("button", { name: "Have" }));
    expect(screen.queryByText("1 selected")).not.toBeInTheDocument();
  });

  it("says the set couldn't load instead of calling it empty", () => {
    auth.isAdmin = true;
    fake.loadError = true;
    setup(makeLibrarySet(), []);
    render(<Checklist setId="s1" />);
    expect(screen.getByText("Couldn't load this set.")).toBeInTheDocument();
    expect(screen.queryByText("No cards in this set yet.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import cards" })).not.toBeInTheDocument();
  });

  it("switches the filter to All when the highlighted item is owned", () => {
    setup(makeLibrarySet(), [trout, ohtani]);
    render(<Checklist setId="s1" highlightItemId="2" />);
    const filter = screen.getByRole("group", { name: "Filter by status" });
    expect(within(filter).getByRole("button", { name: /All/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();
  });
});
