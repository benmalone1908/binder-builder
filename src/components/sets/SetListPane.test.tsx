import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { makeSet, makeStats } from "@/test/fixtures";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, isAdmin: auth.isAdmin }),
}));

const sets = [
  makeSet({ id: "s1", name: "Topps Series 1", year: 2024 }),
  makeSet({ id: "s2", name: "Bowman", year: 2023, insert_set_name: "Prospects" }),
  makeSet({ id: "s3", name: "Rookie Rainbow", set_type: "rainbow" }),
];
const mySets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets.value }));

const collectionsApi = vi.hoisted(() => ({ addSetToCollection: vi.fn(), removeSetFromCollection: vi.fn() }));
vi.mock("@/data/collections", async (orig) => ({
  ...(await orig<typeof import("@/data/collections")>()),
  addSetToCollection: collectionsApi.addSetToCollection,
  removeSetFromCollection: collectionsApi.removeSetFromCollection,
}));

import { SetListPane } from "./SetListPane";

function renderPane(onSelect = vi.fn()) {
  render(
    <MemoryRouter>
      <SetListPane selectedId={null} onSelect={onSelect} groupBy="year" onGroupByChange={vi.fn()} />
    </MemoryRouter>,
  );
  return onSelect;
}

describe("SetListPane", () => {
  beforeEach(() => {
    auth.isAdmin = false;
    mySets.value = {
      sets,
      setsById: new Map(sets.map((s) => [s.id, s])),
      statsMap: new Map(sets.map((s) => [s.id, makeStats(10, 5)])),
      collections: [],
      joins: [],
      loading: false,
      reload: vi.fn(),
    };
  });

  it("renders year group labels with the trailing standalone group, and rows", () => {
    renderPane();
    expect(screen.getByText("2024")).toBeInTheDocument();
    expect(screen.getByText("2023")).toBeInTheDocument();
    expect(screen.getByText("Multi-year & rainbows")).toBeInTheDocument();
    expect(screen.getByText("Topps Series 1")).toBeInTheDocument();
    expect(screen.getByText("Bowman - Prospects")).toBeInTheDocument();
    expect(screen.getByText("Rookie Rainbow")).toBeInTheDocument();
  });

  it("says a product once and names each set under it by what differs", () => {
    const product = [
      makeSet({ id: "p1", name: "2025 Topps Series 1", year: 2025 }),
      makeSet({
        id: "p2",
        name: "2025 Topps Series 1 - Stars of MLB",
        year: 2025,
        set_type: "insert",
        insert_set_name: "Stars of MLB",
      }),
      makeSet({ id: "p3", name: "2025 Stadium Club", year: 2025 }),
    ];
    mySets.value.sets = product;
    mySets.value.statsMap = new Map(product.map((s) => [s.id, makeStats(10, 5)]));
    renderPane();
    expect(screen.getAllByText("Topps Series 1")).toHaveLength(1);
    expect(screen.getByText("Base")).toBeInTheDocument();
    expect(screen.getByText("Stars of MLB")).toBeInTheDocument();
    // A product with one set stays a single row carrying its own name.
    expect(screen.getByText("Stadium Club")).toBeInTheDocument();
    expect(screen.queryByText(/2025 Topps Series 1/)).not.toBeInTheDocument();
  });

  it("shows a quiet percent per row, and a check for a completed set", () => {
    const [first] = sets;
    mySets.value.statsMap = new Map(sets.map((s) => [s.id, s.id === first.id ? makeStats(10, 10) : makeStats(10, 5)]));
    renderPane();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Complete")).toBeInTheDocument();
    expect(screen.queryByText("100%")).not.toBeInTheDocument();
  });

  it("calls onSelect with the set id when a row is clicked", async () => {
    const onSelect = renderPane();
    await userEvent.click(screen.getByText("Bowman - Prospects"));
    expect(onSelect).toHaveBeenCalledWith("s2");
  });

  it("filters rows by the filter box", async () => {
    renderPane();
    await userEvent.type(screen.getByPlaceholderText("Filter sets"), "2023");
    expect(screen.getByText("Bowman - Prospects")).toBeInTheDocument();
    expect(screen.queryByText("Topps Series 1")).not.toBeInTheDocument();
  });

  it("hides the group-by control when the user has no collections", () => {
    renderPane();
    expect(screen.queryByRole("button", { name: "Collection" })).not.toBeInTheDocument();
  });

  it("non-admin row menu offers Remove but not library actions", async () => {
    renderPane();
    await userEvent.click(screen.getByRole("button", { name: "Actions for Bowman" }));
    expect(await screen.findByRole("menuitem", { name: "Remove from my sets" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Add to collection/ })).not.toHaveAttribute("data-disabled");
    expect(screen.queryByRole("menuitem", { name: "Delete from library" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Edit set" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Change cover" })).not.toBeInTheDocument();
  });

  it("admin row menu includes library actions", async () => {
    auth.isAdmin = true;
    renderPane();
    await userEvent.click(screen.getByRole("button", { name: "Actions for Bowman" }));
    expect(await screen.findByRole("menuitem", { name: "Delete from library" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Edit set" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Change cover" })).toBeInTheDocument();
  });

  it("Remove from my sets opens a confirm dialog", async () => {
    renderPane();
    await userEvent.click(screen.getByRole("button", { name: "Actions for Bowman" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove from my sets" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Bowman");
  });

  it("shows a New collection link when the user has none", () => {
    renderPane();
    expect(screen.getByRole("button", { name: "New collection…" })).toBeInTheDocument();
  });

  it("two quick collection toggles make two single-row writes and patch joins locally", async () => {
    const reload = vi.fn();
    let joins = [{ library_set_id: "s2", user_collection_id: "c1" }];
    const applyJoins = vi.fn((patch: (j: typeof joins) => typeof joins) => {
      joins = patch(joins);
    });
    collectionsApi.addSetToCollection.mockResolvedValue({ error: null });
    collectionsApi.removeSetFromCollection.mockResolvedValue({ error: null });
    mySets.value = {
      ...mySets.value,
      collections: [
        { id: "c1", name: "Favorites" },
        { id: "c2", name: "Rookies" },
      ],
      joins,
      reload,
      applyJoins,
    };
    renderPane();
    await userEvent.click(screen.getByRole("button", { name: "Actions for Bowman" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Add to collection/ }));
    expect(await screen.findByRole("menuitemcheckbox", { name: "Favorites" })).toBeChecked();
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Rookies" }));
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Favorites" }));

    expect(collectionsApi.addSetToCollection).toHaveBeenCalledTimes(1);
    expect(collectionsApi.addSetToCollection).toHaveBeenCalledWith("s2", "c2");
    expect(collectionsApi.removeSetFromCollection).toHaveBeenCalledTimes(1);
    expect(collectionsApi.removeSetFromCollection).toHaveBeenCalledWith("s2", "c1");
    expect(applyJoins).toHaveBeenCalledTimes(2);
    expect(joins).toEqual([{ library_set_id: "s2", user_collection_id: "c2" }]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("collection grouping shows a stats header and an Uncollected group", () => {
    mySets.value = {
      ...mySets.value,
      collections: [{ id: "c1", name: "Favorites" }],
      joins: [{ library_set_id: "s1", user_collection_id: "c1" }],
    };
    render(
      <MemoryRouter>
        <SetListPane selectedId={null} onSelect={vi.fn()} groupBy="collection" onGroupByChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/50% · 5 \/ 10 · /)).toBeInTheDocument();
    expect(screen.getByText("Uncollected")).toBeInTheDocument();
  });
});
