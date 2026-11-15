import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cardRow, checklistPage } from "@/capture/fixtures";
import type { PageCapture } from "@/capture/types";

const data = vi.hoisted(() => ({
  listBrands: vi.fn(),
  findSetsBySourceRefs: vi.fn(),
  findSetByDetails: vi.fn(),
  countCardsInSet: vi.fn(),
  importCapturedSet: vi.fn(),
}));
vi.mock("@/data/library-capture", () => data);

const reload = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => ({ reload }) }));

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

// The real combobox reads the reference tables itself; a plain input keeps these tests on this view.
vi.mock("@/components/shared/ComboboxWithCreate", () => ({
  ComboboxWithCreate: ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) => (
    <input aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import { CaptureSetView } from "./CaptureSetView";

const rows = [
  cardRow({ number: "1", people: ["Ann Archer"], teams: ["Reds"] }),
  cardRow({ number: "2", people: ["Bob Baker"], teams: ["Owls"] }),
];

function page(overrides: Partial<Parameters<typeof checklistPage>[0]> = {}): PageCapture {
  return checklistPage({ rows, ...overrides });
}

function renderView(p: PageCapture = page()) {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <CaptureSetView page={p} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom lacks what the select popup calls when it opens.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  localStorage.clear();
  data.listBrands.mockResolvedValue(["Sample"]);
  data.findSetsBySourceRefs.mockResolvedValue(new Map());
  data.findSetByDetails.mockResolvedValue(null);
  data.countCardsInSet.mockResolvedValue(300);
  data.importCapturedSet.mockResolvedValue({ data: { setId: "new-1", created: true, added: 2, skipped: 0 }, error: null });
});

describe("CaptureSetView", () => {
  it("saves a complete capture with the derived details", async () => {
    const user = userEvent.setup();
    renderView();
    expect(await screen.findByText("2 of 2 cards · read 1 of 1 pages · complete")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Add to library" });
    await waitFor(() => expect(save).toBeEnabled());

    await user.click(save);

    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    const input = data.importCapturedSet.mock.calls[0][0];
    expect(input.sourceRef).toBe("501234");
    expect(input.addToMySets).toBe(false);
    expect(input.cards.map((c: { card_number: string }) => c.card_number)).toEqual(["1", "2"]);
    expect(input.details).toMatchObject({
      name: "2031 Sample Series One",
      year: 2031,
      sport: "baseball",
      brand: "Sample",
      product_line: "Series One",
      set_type: "base",
    });
    expect(toasts.success).toHaveBeenCalledWith("Added 2031 Sample Series One · 2 cards");
    const open = await screen.findByRole("link", { name: "Open in library" });
    expect(open).toHaveAttribute("href", "/library/new-1");
    // The capture screen is a small window; the library opens in a normal tab.
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("reloads my sets only when asked to add the set to them, and remembers the choice", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByText(/complete/);
    await user.click(screen.getByRole("checkbox", { name: "Also add to my sets" }));
    expect(localStorage.getItem("bindered.captureAddToMine")).toBe("true");
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(data.importCapturedSet.mock.calls[0][0].addToMySets).toBe(true);
  });

  it("does not reload my sets when the set was not added to them", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByText(/complete/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await screen.findByRole("link", { name: "Open in library" });
    expect(reload).not.toHaveBeenCalled();
  });

  it("starts the my-sets choice from what was remembered", async () => {
    localStorage.setItem("bindered.captureAddToMine", "true");
    renderView();
    await screen.findByText(/complete/);
    expect(screen.getByRole("checkbox", { name: "Also add to my sets" })).toBeChecked();
  });

  it("adds variations with their own number and reports the shared-number ones as left out", async () => {
    const user = userEvent.setup();
    const p = page({
      total: 2,
      rows: [
        ...rows,
        cardRow({ number: "2b", people: ["Bob Baker"], after: "VAR VAR: Photo variation" }),
        cardRow({ number: "1", people: ["Ann Archer"], after: "VAR VAR: Other photo" }),
      ],
    });
    renderView(p);
    expect(await screen.findByText("2 of 2 cards plus 2 variations · read 1 of 1 pages · complete")).toBeInTheDocument();
    expect(screen.queryByText(/share a number/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Include variations" }));
    expect(screen.getByText("1 variation shares a number with its base card and was left out")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));

    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalled());
    expect(data.importCapturedSet.mock.calls[0][0].cards.map((c: { card_number: string }) => c.card_number)).toEqual([
      "1",
      "2",
      "2b",
    ]);
  });

  it("refuses a short capture", async () => {
    renderView(page({ total: 5 }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The page says this set has 5 cards, so 3 are missing from this capture.",
    );
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("cannot be fooled by a repeated row, and says how many were ignored", async () => {
    const repeated = [
      cardRow({ number: "1", people: ["Ann Archer"] }),
      cardRow({ number: "2", people: ["Bob Baker"] }),
      cardRow({ number: "2", people: ["Bob Baker"] }),
      cardRow({ number: "3", people: ["Cy Cole"] }),
    ];
    renderView(page({ rows: repeated, total: 4 }));
    expect(await screen.findByText("3 of 4 cards · read 1 of 1 pages · 1 repeated row ignored")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("1 is missing");
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("says rows, in the plural, when several repeat", async () => {
    const repeated = [cardRow({ number: "1", people: ["Ann Archer"] }), cardRow({ number: "1", people: ["Ann Archer"] }), cardRow({ number: "1", people: ["Ann Archer"] })];
    renderView(page({ rows: repeated, total: 1 }));
    expect(await screen.findByText(/· complete · 2 repeated rows ignored/)).toBeInTheDocument();
  });

  describe("when the page states no total", () => {
    const CHECK = "Add without checking the total";

    it("keeps adding disabled until the unticked box is ticked", async () => {
      const user = userEvent.setup();
      renderView(page({ total: null }));
      const box = await screen.findByRole("checkbox", { name: CHECK });
      expect(box).not.toBeChecked();
      expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
      await user.click(box);
      await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
      await user.click(box);
      expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
    });

    it("does not offer the box when the total was stated", async () => {
      renderView();
      await screen.findByText(/complete/);
      expect(screen.queryByRole("checkbox", { name: CHECK })).not.toBeInTheDocument();
    });

    it("keeps Add missing cards disabled until it is ticked", async () => {
      const user = userEvent.setup();
      data.findSetsBySourceRefs.mockResolvedValue(new Map([["501234", { id: "set-9", name: "x", source_ref: "501234" }]]));
      renderView(page({ total: null }));
      const add = await screen.findByRole("button", { name: "Add missing cards" });
      expect(add).toBeDisabled();
      await user.click(screen.getByRole("checkbox", { name: CHECK }));
      expect(add).toBeEnabled();
    });

    it("does not save on a direct form submit while unticked", async () => {
      const { container } = renderView(page({ total: null }));
      await screen.findByRole("checkbox", { name: CHECK });
      await waitFor(() => expect(container.querySelector("form")).not.toBeNull());
      fireEvent.submit(container.querySelector("form")!);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(data.importCapturedSet).not.toHaveBeenCalled();
    });

    it("starts unticked again for a new page", async () => {
      const user = userEvent.setup();
      const { rerender } = renderView(page({ total: null }));
      await user.click(await screen.findByRole("checkbox", { name: CHECK }));
      rerender(
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <CaptureSetView page={page({ total: null })} />
        </MemoryRouter>,
      );
      expect(await screen.findByRole("checkbox", { name: CHECK })).not.toBeChecked();
    });
  });

  it("refuses a capture with a failed page and names the page", async () => {
    renderView(page({ pages: { param: "PageIndex", total: 4, read: 3, failed: [3] } }));
    expect(await screen.findByText("Couldn't read page 3.")).toHaveAttribute("role", "alert");
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("leaves the total out of the line when the page states none", async () => {
    renderView(page({ total: null }));
    expect(await screen.findByText(/2 cards · read 1 of 1 pages · couldn't check the total/)).toBeInTheDocument();
  });

  it("leaves the brand empty for an unknown brand and blocks saving it", async () => {
    data.listBrands.mockResolvedValue(["Other"]);
    renderView();
    const brand = await screen.findByLabelText("Select brand");
    expect(brand).toHaveValue("");
    expect(await screen.findByText("Brand is required")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
    expect(data.importCapturedSet).not.toHaveBeenCalled();
  });

  it("still offers the form when the brand list could not be loaded", async () => {
    data.listBrands.mockResolvedValue([]);
    renderView();
    expect(await screen.findByLabelText("Select brand")).toBeInTheDocument();
  });

  it("shows an existing set without the details form and adds only what is missing", async () => {
    const user = userEvent.setup();
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "2031 Sample Series One", source_ref: "501234" }]]),
    );
    renderView();
    expect(await screen.findByText("Already in the library · 300 cards there · this capture would add up to 2")).toBeInTheDocument();
    expect(screen.queryByLabelText("Select brand")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in library" })).toHaveAttribute("href", "/library/set-9");

    await user.click(screen.getByRole("button", { name: "Add missing cards" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(data.importCapturedSet.mock.calls[0][0].details.name).toBe("2031 Sample Series One");
  });

  it("leaves the count out when it could not be read, rather than saying zero", async () => {
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "2031 Sample Series One", source_ref: "501234" }]]),
    );
    data.countCardsInSet.mockResolvedValue(null);
    renderView();
    expect(await screen.findByText("Already in the library · this capture would add up to 2")).toBeInTheDocument();
  });

  it("falls back to the details when the source number matches nothing", async () => {
    data.findSetByDetails.mockResolvedValue({ id: "set-7", name: "x", source_ref: null });
    renderView();
    expect(await screen.findByText(/Already in the library/)).toBeInTheDocument();
    expect(data.findSetByDetails).toHaveBeenCalledWith(expect.objectContaining({ brand: "Sample", year: 2031 }));
  });

  it("shows a failed lookup as a toast and keeps the form usable", async () => {
    data.findSetsBySourceRefs.mockRejectedValue(new Error("lookup down"));
    renderView();
    expect(await screen.findByRole("button", { name: "Add to library" })).toBeInTheDocument();
    expect(toasts.error).toHaveBeenCalledWith("lookup down");
  });

  it("shows a failed save as a toast and leaves the button usable", async () => {
    const user = userEvent.setup();
    data.importCapturedSet.mockResolvedValue({ data: null, error: { message: "denied" } });
    renderView();
    await screen.findByText(/complete/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("denied"));
    expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled();
    expect(screen.queryByRole("link", { name: "Open in library" })).not.toBeInTheDocument();
  });

  it("says so, rather than going blank, when the page cannot be read", () => {
    const broken = { ...page(), tables: null } as unknown as PageCapture;
    renderView(broken);
    expect(screen.getByText("Couldn't read this page.")).toBeInTheDocument();
  });

  it("does not save a short capture even when the form is submitted directly", async () => {
    const { container } = renderView(page({ total: 5 }));
    await screen.findByRole("alert");
    await waitFor(() => expect(container.querySelector("form")).not.toBeNull());
    fireEvent.submit(container.querySelector("form")!);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(data.importCapturedSet).not.toHaveBeenCalled();
  });

  it("does not offer to add missing cards from a short capture", async () => {
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "x", source_ref: "501234" }]]),
    );
    renderView(page({ total: 5 }));
    expect(await screen.findByRole("button", { name: "Add missing cards" })).toBeDisabled();
  });

  it("shows a new page's own details and saves them, not the previous set's", async () => {
    const user = userEvent.setup();
    const { rerender } = renderView();
    await screen.findByText(/complete/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await screen.findByRole("link", { name: "Open in library" });

    const second = checklistPage({
      url: "https://source.example/Checklist.cfm/sid/502222/2032-Sample-Series-Two",
      title: "2032 Sample Series Two Baseball Checklist | Sample Database",
      rows: [cardRow({ number: "7", people: ["Cy Cole"] })],
    });
    rerender(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CaptureSetView page={second} />
      </MemoryRouter>,
    );
    expect(await screen.findByLabelText("Name")).toHaveValue("2032 Sample Series Two");
    expect(screen.queryByRole("link", { name: "Open in library" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));

    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(2));
    const input = data.importCapturedSet.mock.calls[1][0];
    expect(input.details.name).toBe("2032 Sample Series Two");
    expect(input.sourceRef).toBe("502222");
    expect(input.cards.map((c: { card_number: string }) => c.card_number)).toEqual(["7"]);
  });

  it("keeps the saved state when refreshing my sets fails afterwards", async () => {
    const user = userEvent.setup();
    reload.mockRejectedValueOnce(new Error("refresh down"));
    renderView();
    await screen.findByText(/complete/);
    await user.click(screen.getByRole("checkbox", { name: "Also add to my sets" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("Added to the library, but your sets couldn't be refreshed. Reload the page to see it."),
    );
    expect(screen.getByRole("link", { name: "Open in library" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to library" })).not.toBeInTheDocument();
  });

  it("ends in a toast and a usable screen when any part of the lookup throws", async () => {
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "x", source_ref: "501234" }]]),
    );
    data.countCardsInSet.mockRejectedValue(new Error("count down"));
    renderView();
    expect(await screen.findByText("Already in the library · this capture would add up to 2")).toBeInTheDocument();
    expect(toasts.error).toHaveBeenCalledWith("count down");
  });

  it("sends one save for two immediate submits", async () => {
    let finish: (v: unknown) => void = () => {};
    data.importCapturedSet.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { container } = renderView();
    await screen.findByText(/complete/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(data.importCapturedSet).toHaveBeenCalledTimes(1);
    finish({ data: { setId: "new-1", created: true, added: 2, skipped: 0 }, error: null });
    await screen.findByRole("link", { name: "Open in library" });
  });

  it("does not render the cover image or notes fields", async () => {
    renderView();
    await screen.findByLabelText("Name");
    expect(screen.queryByText("Cover Image")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Optional notes...")).not.toBeInTheDocument();
  });

  it("blocks any set type but base and insert", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByLabelText("Name");
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Rainbow" }));
    expect(await screen.findByText("Only base and insert sets can be added this way.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("refreshes the count after adding the missing cards", async () => {
    const user = userEvent.setup();
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "x", source_ref: "501234" }]]),
    );
    data.countCardsInSet.mockResolvedValueOnce(300).mockResolvedValueOnce(302);
    renderView();
    await screen.findByText("Already in the library · 300 cards there · this capture would add up to 2");
    await user.click(screen.getByRole("button", { name: "Add missing cards" }));
    expect(await screen.findByText("Already in the library · 302 cards there · this capture would add up to 2")).toBeInTheDocument();
  });

  it("shows a failed add-missing-cards save as a toast and leaves the button usable", async () => {
    const user = userEvent.setup();
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "set-9", name: "x", source_ref: "501234" }]]),
    );
    data.importCapturedSet.mockResolvedValue({ data: null, error: { message: "denied" } });
    renderView();
    await user.click(await screen.findByRole("button", { name: "Add missing cards" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("denied"));
    expect(screen.getByRole("button", { name: "Add missing cards" })).toBeEnabled();
  });

  it("shows only the first 500 cards and says so", async () => {
    const many = Array.from({ length: 501 }, (_, i) => cardRow({ number: String(i + 1), people: [`Player ${i + 1}`] }));
    renderView(page({ rows: many }));
    expect(await screen.findByText("Showing the first 500 of 501 cards. All of them are saved.")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(501);
  });

  it("says 1 card in the success toast for a single card", async () => {
    const user = userEvent.setup();
    data.importCapturedSet.mockResolvedValue({ data: { setId: "new-1", created: true, added: 1, skipped: 0 }, error: null });
    renderView();
    await screen.findByText(/complete/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add to library" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Add to library" }));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Added 2031 Sample Series One · 1 card"));
  });

  it("blocks a capture whose pages were never all reported", async () => {
    renderView(page({ pages: { param: "PageIndex", total: 3, read: 2, failed: [] } }));
    expect(await screen.findByText("Only 2 of 3 pages were read.")).toHaveAttribute("role", "alert");
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("blocks saving without a brand when the brand list could not be loaded", async () => {
    data.listBrands.mockResolvedValue([]);
    renderView();
    expect(await screen.findByText("Brand is required")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to library" })).toBeDisabled();
  });

  it("shows a card's player text as text, never as markup", async () => {
    const hostile = "<img src=x onerror=alert(1)>";
    const { container } = renderView(page({ total: 1, rows: [cardRow({ number: "1", people: [hostile] })] }));
    await screen.findByText(/complete/);
    expect(screen.getByText(hostile)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
