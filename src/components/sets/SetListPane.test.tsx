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
    expect(screen.getByText("Prospects")).toBeInTheDocument();
    expect(screen.getByText("Rookie Rainbow")).toBeInTheDocument();
  });

  it("calls onSelect with the set id when a row is clicked", async () => {
    const onSelect = renderPane();
    await userEvent.click(screen.getByText("Bowman"));
    expect(onSelect).toHaveBeenCalledWith("s2");
  });

  it("filters rows by the filter box", async () => {
    renderPane();
    await userEvent.type(screen.getByPlaceholderText("Filter sets"), "2023");
    expect(screen.getByText("Bowman")).toBeInTheDocument();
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
    expect(screen.getByRole("menuitem", { name: /Add to collection/ })).toHaveAttribute("data-disabled");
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
});
