import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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

vi.mock("@/components/sets/SetDetailContent", () => ({
  SetDetailContent: ({ setId }: { setId: string }) => <div>detail:{setId}</div>,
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
        <Route path="/" element={<MySets />} />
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
      collections: [],
      joins: [],
      loading: false,
      reload: vi.fn(),
    };
  });

  it("shows the placeholder when nothing is selected", () => {
    renderAt("/");
    expect(screen.getByText("Select a set")).toBeInTheDocument();
  });

  it("selecting a row updates the URL and right pane, keeping the left filter", async () => {
    renderAt("/");
    await userEvent.type(screen.getByPlaceholderText("Filter sets"), "bow");
    await userEvent.click(screen.getByText("Bowman"));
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

  it("deep link to a set missing from the library returns to /", async () => {
    mock.resolveFor("library_sets", { data: null });
    renderAt("/sets/gone");
    expect(await screen.findByText("Select a set")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });

  it("persists the collapsed pane flag", async () => {
    renderAt("/");
    await userEvent.click(screen.getByRole("button", { name: "Collapse set list" }));
    expect(localStorage.getItem("bindered.setPaneCollapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Expand set list" })).toBeInTheDocument();
  });
});
