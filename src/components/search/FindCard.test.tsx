import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { makeSet, makeStats } from "@/test/fixtures";
import type { LiteItem } from "@/lib/types";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

const set = makeSet({ id: "s1", name: "Bowman Chrome", year: 2024 });
const items: LiteItem[] = [
  {
    id: "i1",
    library_set_id: "s1",
    card_number: "7",
    player_name: "Jordan Holliday",
    team: null,
    parallel: null,
    parallel_print_run: null,
    year: null,
  },
];
const mySets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/MySetsContext", () => ({
  useMySets: () => mySets.value,
}));
mySets.value = {
  sets: [set],
  setsById: new Map([[set.id, set]]),
  items,
  statusMap: new Map(),
  statsMap: new Map([[set.id, makeStats(10, 4)]]),
};

import { FindCard } from "./FindCard";

const PLACEHOLDER = "Find a card across all my sets…";

const setup = () =>
  render(
    <MemoryRouter>
      <FindCard />
    </MemoryRouter>,
  );

describe("FindCard", () => {
  beforeEach(() => navigate.mockClear());

  it("shows a Cards group when typing a player prefix", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.type(input, "hol");
    // Guards against the popover stealing focus mid-typing.
    expect(input).toHaveValue("hol");
    expect(input).toHaveFocus();
    expect(await screen.findByText("Cards")).toBeInTheDocument();
    expect(screen.getByText(/#7 Jordan Holliday/)).toBeInTheDocument();
    expect(screen.getByText("Need")).toBeInTheDocument();
  });

  it("navigates to the card and clears the query on click", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.type(input, "hol");
    await user.click(await screen.findByText(/#7 Jordan Holliday/));
    expect(navigate).toHaveBeenCalledWith("/sets/s1?card=i1");
    expect(input).toHaveValue("");
  });

  it("keeps results open when clicking back into the input", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByPlaceholderText(PLACEHOLDER);
    await user.type(input, "hol");
    await user.click(input);
    expect(screen.getByText("Cards")).toBeInTheDocument();
  });

  it("lists matching sets with percentage and navigates on click", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "bowman");
    await user.click(await screen.findByText(/Bowman Chrome 2024 · 40%/));
    expect(navigate).toHaveBeenCalledWith("/sets/s1");
  });

  it("shows No matches when nothing matches", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "zzzz");
    expect(await screen.findByText("No matches")).toBeInTheDocument();
  });
});
