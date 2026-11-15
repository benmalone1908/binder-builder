import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { makeSet, makeStats } from "@/test/fixtures";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, isAdmin: false }),
}));

const mySets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets.value }));

vi.mock("@/components/checklist/Checklist", () => ({
  Checklist: ({ setId }: { setId: string }) => <div>detail:{setId}</div>,
}));

import MySets from "./MySets";

const sets = [makeSet({ id: "s1", name: "Topps Series 1" }), makeSet({ id: "s2", name: "Bowman" })];

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/sets" element={<MySets />} />
        <Route path="/sets/:id" element={<MySets />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("MySets", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    try {
      localStorage.clear();
    } catch {
      // storage unavailable
    }
    mySets.value = {
      sets,
      setsById: new Map(sets.map((s) => [s.id, s])),
      statsMap: new Map(sets.map((s) => [s.id, makeStats(4, 1)])),
      items: [],
      statusMap: new Map(),
      collections: [],
      joins: [],
      loading: false,
      error: null,
      reload: vi.fn(),
    };
  });

  it("shows the load error, not the not-in-collection prompt, for an unknown id after a failed load", async () => {
    const reload = vi.fn();
    mySets.value = { ...mySets.value, setsById: new Map(), error: "Couldn't load your sets.", reload };
    renderAt("/sets/zzz");
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load your sets.");
    expect(screen.queryByText(/isn't in your collection/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(reload).toHaveBeenCalled();
  });

  it("shows the collection overview when nothing is selected", () => {
    renderAt("/sets");
    expect(screen.getByRole("group", { name: "Cards" })).toBeInTheDocument();
  });

  it("opening a card from the overview deep-links to it", async () => {
    mySets.value = {
      ...mySets.value,
      items: [
        {
          id: "i1",
          library_set_id: "s1",
          card_number: "1",
          player_name: "Aaron Judge",
          team: null,
          parallel: null,
          parallel_print_run: null,
          year: null,
        },
      ],
      statusMap: new Map([["i1", { status: "owned", serial_owned: null, updated_at: "2026-11-01T00:00:00Z" }]]),
    };
    renderAt("/sets");
    await userEvent.click(screen.getByRole("button", { name: /have$/ }));
    await userEvent.click(within(screen.getByRole("dialog")).getByText(/#1 Aaron Judge/));
    expect(screen.getByTestId("location")).toHaveTextContent("/sets/s1");
    expect(screen.getByText("detail:s1")).toBeInTheDocument();
  });

  it("selecting a row updates the URL and right pane, keeping the left filter", async () => {
    renderAt("/sets");
    await userEvent.type(screen.getByPlaceholderText("Filter sets"), "bow");
    // The overview's set grid also shows "Bowman"; click the left-pane row.
    await userEvent.click(within(screen.getByRole("complementary")).getByText("Bowman"));
    expect(screen.getByTestId("location")).toHaveTextContent("/sets/s2");
    expect(screen.getByText("detail:s2")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Filter sets")).toHaveValue("bow");
  });

  it("deep link to a library set not in My Sets offers Add to my sets", async () => {
    mock.resolveFor("library_sets", { data: makeSet({ id: "unknown-id", name: "Stadium Club" }) });
    renderAt("/sets/unknown-id");
    expect(await screen.findByRole("button", { name: "Add to my sets" })).toBeInTheDocument();
    expect(screen.getByText("This set isn't in your collection")).toBeInTheDocument();
    expect(mock.calls).toContainEqual({ table: "library_sets", op: "eq", args: ["id", "unknown-id"] });
  });

  it("deep link to a set missing from the library returns to All sets", async () => {
    mock.resolveFor("library_sets", { data: null });
    renderAt("/sets/gone");
    expect(await screen.findByRole("group", { name: "Cards" })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/sets$/);
  });

  it("persists the collapsed pane flag", async () => {
    renderAt("/sets");
    await userEvent.click(screen.getByRole("button", { name: "Collapse set list" }));
    expect(localStorage.getItem("bindered.setPaneCollapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Expand set list" })).toBeInTheDocument();
  });
});
