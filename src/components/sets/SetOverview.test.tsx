import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { makeSet, makeStats } from "@/test/fixtures";
import type { MySet, SetStats } from "@/lib/types";

const mySets = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => mySets.value }));

import { SetOverview } from "./SetOverview";

function provide(sets: MySet[], stats: Record<string, SetStats>) {
  mySets.value = {
    sets,
    setsById: new Map(sets.map((s) => [s.id, s])),
    items: [],
    statusMap: new Map(),
    statsMap: new Map(Object.entries(stats)),
    collections: [],
    joins: [],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
}

function renderOverview() {
  const onOpenSet = vi.fn();
  const onOpenCard = vi.fn();
  render(
    <MemoryRouter>
      <SetOverview onOpenSet={onOpenSet} onOpenCard={onOpenCard} groupBy="year" />
    </MemoryRouter>,
  );
  return { onOpenSet, onOpenCard };
}

const grid = () => within(screen.getByRole("region", { name: "Sets" }));

describe("SetOverview", () => {
  beforeEach(() => {
    provide(
      [
        makeSet({ id: "done", name: "Complete Set" }),
        makeSet({ id: "zero", name: "Empty Set" }),
        makeSet({ id: "part", name: "Partial Set" }),
      ],
      { done: makeStats(5, 5), zero: makeStats(0, 0), part: makeStats(10, 3) },
    );
  });

  it("shows Loading… rather than No sets yet while the first load runs", () => {
    provide([], {});
    mySets.value = { ...mySets.value, loading: true };
    renderOverview();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("No sets yet")).not.toBeInTheDocument();
  });

  it("shows the load error with a Retry that reloads", async () => {
    const reload = vi.fn();
    provide([], {});
    mySets.value = { ...mySets.value, error: "Couldn't load your sets.", reload };
    renderOverview();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load your sets.");
    expect(screen.queryByText("No sets yet")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(reload).toHaveBeenCalled();
  });

  it("summarises sets and cards on one line", () => {
    renderOverview();
    const setsGroup = screen.getByRole("group", { name: "Sets" });
    expect(setsGroup).toHaveTextContent("3 total");
    expect(setsGroup).toHaveTextContent("1 complete");
    expect(setsGroup).toHaveTextContent("0 over 90%");
    const cardsGroup = screen.getByRole("group", { name: "Cards" });
    expect(cardsGroup).toHaveTextContent("8 have");
    expect(cardsGroup).toHaveTextContent("0 pending");
    expect(cardsGroup).toHaveTextContent("7 need");
    expect(cardsGroup).toHaveTextContent("53% complete");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens recently added sets from the total figure", async () => {
    const { onOpenSet } = renderOverview();
    await userEvent.click(screen.getByRole("button", { name: "3 total" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Recently added sets" })).toBeInTheDocument();
    await userEvent.click(dialog.getByText("Partial Set 2024"));
    expect(onOpenSet).toHaveBeenCalledWith("part");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lists open sets past 90% behind the over 90% figure", async () => {
    provide([makeSet({ id: "near", name: "Nearly There" }), makeSet({ id: "far", name: "Far Off" })], {
      near: makeStats(20, 19),
      far: makeStats(10, 5),
    });
    const { onOpenSet } = renderOverview();
    await userEvent.click(screen.getByRole("button", { name: "1 over 90%" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "More than 90% complete" })).toBeInTheDocument();
    expect(dialog.queryByText("Far Off 2024")).not.toBeInTheDocument();
    await userEvent.click(dialog.getByText("Nearly There 2024"));
    expect(onOpenSet).toHaveBeenCalledWith("near");
  });

  it("lists a zero-card set under Open and not under Completed", async () => {
    renderOverview();
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(grid().getByText("Empty Set")).toBeInTheDocument();
    expect(grid().queryByText("Complete Set")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Completed" }));
    expect(grid().queryByText("Empty Set")).not.toBeInTheDocument();
    expect(grid().getByText("Complete Set")).toBeInTheDocument();
  });

  it("hides the sport popover when only one sport is present", () => {
    renderOverview();
    expect(screen.queryByRole("button", { name: /sport/i })).not.toBeInTheDocument();
  });

  it("shows the sport popover when sets span sports", () => {
    provide([makeSet({ id: "a" }), makeSet({ id: "b", sport: "football" })], {});
    renderOverview();
    expect(screen.getByRole("button", { name: /all sports/i })).toBeInTheDocument();
  });

  it("opens a set from its card", async () => {
    const { onOpenSet } = renderOverview();
    await userEvent.click(grid().getByText("Partial Set"));
    expect(onOpenSet).toHaveBeenCalledWith("part");
  });

  it("opens a card from the recently updated panel", async () => {
    const set = makeSet({ id: "s1", name: "Topps", year: 2024 });
    provide([set], { s1: makeStats(1, 1) });
    mySets.value.items = [
      {
        id: "i1",
        library_set_id: "s1",
        card_number: "7",
        player_name: "Mickey Mantle",
        team: null,
        parallel: null,
        parallel_print_run: null,
        year: null,
      },
    ];
    mySets.value.statusMap = new Map([
      ["i1", { status: "owned", serial_owned: null, updated_at: "2026-11-01T00:00:00Z" }],
    ]);
    const { onOpenCard } = renderOverview();
    await userEvent.click(screen.getByRole("button", { name: "1 have" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(new Date("2026-11-01T00:00:00Z").toLocaleDateString())).toBeInTheDocument();
    await userEvent.click(dialog.getByText("#7 Mickey Mantle · Topps 2024"));
    expect(onOpenCard).toHaveBeenCalledWith("s1", "i1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the empty state with a Browse Library link", () => {
    provide([], {});
    renderOverview();
    expect(screen.getByText("No sets yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Library" })).toHaveAttribute("href", "/library");
  });
});
