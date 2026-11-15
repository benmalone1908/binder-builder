import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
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
    expect(await screen.findByRole("link", { name: "Open in library" })).toHaveAttribute("href", "/library/new-1");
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

  it("shows a card's player text as text, never as markup", async () => {
    const hostile = "<img src=x onerror=alert(1)>";
    const { container } = renderView(page({ total: 1, rows: [cardRow({ number: "1", people: [hostile] })] }));
    await screen.findByText(/complete/);
    expect(screen.getByText(hostile)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
