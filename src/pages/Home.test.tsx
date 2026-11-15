import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { makeSet, makeStats } from "@/test/fixtures";
import type { LiteItem, MySet, SetStats, UserStatus } from "@/lib/types";

const mySets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets.value }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, isAdmin: false }) }));

const cardStatus = vi.hoisted(() => ({ setCardStatus: vi.fn() }));
vi.mock("@/data/card-status", () => cardStatus);

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import Home from "./Home";

const item = (o: Partial<LiteItem> & { id: string; library_set_id: string }): LiteItem => ({
  card_number: "1",
  player_name: "Someone",
  team: null,
  parallel: null,
  parallel_print_run: null,
  year: null,
  ...o,
});

const series1 = makeSet({ id: "s1", name: "2025 Topps Series 1", year: 2025, product_line: "Series 1" });
const anniversary = makeSet({
  id: "s2",
  name: "2026 Topps Series 1 - 1991",
  year: 2026,
  product_line: "Series 1",
  set_type: "insert",
  insert_set_name: "35th Anniversary",
});
const finished = makeSet({ id: "s3", name: "2024 Stadium Club", year: 2024 });

const items = [
  item({ id: "i1", library_set_id: "s1", card_number: "212", player_name: "Paul Skenes" }),
  item({ id: "i2", library_set_id: "s2", card_number: "91-7", player_name: "Paul Skenes" }),
  item({ id: "i3", library_set_id: "s1", card_number: "45", player_name: "Bobby Witt Jr." }),
];

function provide(overrides: Record<string, unknown> = {}) {
  const sets: MySet[] = [series1, anniversary, finished];
  const stats: Record<string, SetStats> = { s1: makeStats(349, 347), s2: makeStats(25, 10, 1), s3: makeStats(5, 5) };
  mySets.value = {
    sets,
    setsById: new Map(sets.map((s) => [s.id, s])),
    items,
    statusMap: new Map<string, UserStatus>([
      ["i2", { status: "pending", serial_owned: null, updated_at: "2026-11-10T00:00:00Z" }],
      ["i3", { status: "owned", serial_owned: "7", updated_at: "2026-11-01T00:00:00Z" }],
    ]),
    statsMap: new Map(Object.entries(stats)),
    loading: false,
    error: null,
    reload: vi.fn(),
    applyStatus: vi.fn(),
    ...overrides,
  };
}

function Probe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

function renderHome() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="*" element={null} />
      </Routes>
      <Probe />
    </MemoryRouter>,
  );
}

const search = () => screen.getByRole("textbox", { name: "Find a card" });

describe("Home", () => {
  beforeEach(() => {
    cardStatus.setCardStatus.mockReset().mockResolvedValue({ error: null });
    toast.mockClear();
    toast.error.mockClear();
    provide();
  });

  it("lists open sets by most recent activity and leaves finished ones out", () => {
    renderHome();
    const recent = within(screen.getByRole("region", { name: "Picked up recently" }));
    const rows = recent.getAllByRole("button");
    // s2 was touched Nov 10, s1 Nov 1; the finished set never appears.
    expect(rows[0]).toHaveTextContent("2026 Topps Series 1 - 1991");
    expect(rows[0]).toHaveTextContent("15 to go");
    expect(rows[1]).toHaveTextContent("2025 Topps Series 1");
    expect(rows[1]).toHaveTextContent("2 to go");
    expect(recent.queryByText(/Stadium Club/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All 3 sets" })).toHaveAttribute("href", "/sets");
  });

  it("opens a set's checklist from the recent list", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("button", { name: /2025 Topps Series 1.*2 to go/ }));
    expect(screen.getByTestId("location")).toHaveTextContent("/sets/s1");
  });

  it("shows every matching card with its status before any click", async () => {
    renderHome();
    await userEvent.type(search(), "skenes");
    const cards = within(screen.getByRole("region", { name: "Cards" }));
    expect(cards.getByText("2025 Topps Series 1")).toBeInTheDocument();
    expect(cards.getByText("2026 Topps Series 1 - 1991")).toBeInTheDocument();
    const pressed = cards.getAllByRole("button", { pressed: true }).map((b) => b.textContent);
    // Results come newest year first: the 2026 card is Pending, the 2025 one has no status yet.
    expect(pressed).toEqual(["Pending", "Need"]);
    // The recent list steps aside while searching.
    expect(screen.queryByRole("region", { name: "Picked up recently" })).not.toBeInTheDocument();
  });

  it("narrows by player, year and insert name typed together", async () => {
    renderHome();
    await userEvent.type(search(), "skenes 2026 1991");
    const cards = within(screen.getByRole("region", { name: "Cards" }));
    expect(cards.getAllByRole("link", { name: "Search images" })).toHaveLength(1);
    expect(cards.getByText("2026 Topps Series 1 - 1991")).toBeInTheDocument();
    expect(cards.queryByText("2025 Topps Series 1")).not.toBeInTheDocument();
  });

  it("gives each result an image search for that exact card", async () => {
    renderHome();
    await userEvent.type(search(), "skenes 2026");
    const link = screen.getByRole("link", { name: "Search images" });
    const query = decodeURIComponent(link.getAttribute("href")!.split("q=")[1]);
    expect(query).toContain("2026 Topps Series 1");
    expect(query).toContain("Paul Skenes");
    expect(query).toContain("#91-7");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("marks a result Pending in place and keeps My Sets in step", async () => {
    const applyStatus = vi.fn();
    provide({ applyStatus });
    renderHome();
    await userEvent.type(search(), "skenes 2025");
    await userEvent.click(screen.getByRole("button", { name: "Pending" }));
    expect(cardStatus.setCardStatus).toHaveBeenCalledWith("u1", "i1", "pending", undefined);
    expect(applyStatus).toHaveBeenCalledWith(["i1"], "pending", undefined);
    expect(toast).toHaveBeenCalledWith("Marked Pending", expect.objectContaining({ action: expect.anything() }));
  });

  it("clears the serial when a Have card is moved back, and does not sync on a failed write", async () => {
    const applyStatus = vi.fn();
    provide({ applyStatus });
    renderHome();
    await userEvent.type(search(), "witt");
    await userEvent.click(screen.getByRole("button", { name: "Need" }));
    expect(cardStatus.setCardStatus).toHaveBeenCalledWith("u1", "i3", "need", null);
    expect(applyStatus).toHaveBeenCalledWith(["i3"], "need", null);

    cardStatus.setCardStatus.mockResolvedValue({ error: new Error("nope") });
    applyStatus.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Pending" }));
    expect(applyStatus).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Failed to update status");
  });

  it("opens the card in its set from a result", async () => {
    renderHome();
    await userEvent.type(search(), "skenes 2025");
    await userEvent.click(screen.getByRole("button", { name: /#212 Paul Skenes/ }));
    expect(screen.getByTestId("location")).toHaveTextContent("/sets/s1?card=i1");
  });

  it("checks in the mail from one place", async () => {
    renderHome();
    expect(screen.getByText("1 card in the mail")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Check them in" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "In the mail" })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Have" }));
    expect(cardStatus.setCardStatus).toHaveBeenCalledWith("u1", "i2", "owned", undefined);
  });

  it("says so when nothing matches", async () => {
    renderHome();
    await userEvent.type(search(), "zzzz");
    expect(screen.getByText("No matches.")).toBeInTheDocument();
  });

  it("shows loading, a retryable error, and the empty state", async () => {
    provide({ sets: [], loading: true });
    const { unmount } = render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    unmount();

    const reload = vi.fn();
    provide({ error: "Couldn't load your sets.", reload });
    const second = render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(reload).toHaveBeenCalled();
    second.unmount();

    provide({ sets: [] });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Browse Library" })).toHaveAttribute("href", "/library");
  });
});
