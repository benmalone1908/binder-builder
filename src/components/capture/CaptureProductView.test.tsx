import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cardRow, checklistPage, productPage } from "@/capture/fixtures";
import type { PageCapture } from "@/capture/types";

const data = vi.hoisted(() => ({
  listBrands: vi.fn(),
  findSetsBySourceRefs: vi.fn(),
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

import { CaptureProductView } from "./CaptureProductView";

const SOURCE = "https://source.example";

const product = (): PageCapture =>
  productPage({
    inserts: [
      { name: "Alpha", description: "Chase cards", sid: "201" },
      { name: "Beta", sid: "202" },
      // Named after an insert in the same list, so it reads as that insert's parallel.
      { name: "Alpha Gold", description: "Numbered", sid: "203" },
    ],
    parallels: [{ name: "Gamma Refractor", sid: "204" }],
    promos: [{ name: "Promo One", sid: "205" }],
  });

const setPage = (): PageCapture =>
  checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] }), cardRow({ number: "2", people: ["Bob Baker"] })] });

function renderView(over: Partial<{ page: PageCapture; requestSet: (url: string) => Promise<PageCapture>; sourceOpen: boolean }> = {}) {
  const requestSet = over.requestSet ?? vi.fn(async () => setPage());
  const props = { page: over.page ?? product(), requestSet, sourceOpen: over.sourceOpen ?? true };
  const utils = render(<CaptureProductView {...props} />);
  return { ...utils, requestSet, props };
}

const checkbox = (name: RegExp | string) => screen.getByRole("checkbox", { name });

beforeEach(() => {
  vi.clearAllMocks();
  data.listBrands.mockResolvedValue(["Sample"]);
  data.findSetsBySourceRefs.mockResolvedValue(new Map());
  data.importCapturedSet.mockResolvedValue({ data: { setId: "new-1", created: true, added: 2, skipped: 0 }, error: null });
});

describe("CaptureProductView", () => {
  it("shows the product, the base set and the inserts ticked, with optional groups hidden", async () => {
    renderView();
    expect(await screen.findByText("2031 Sample Series One")).toBeInTheDocument();
    expect(checkbox(/Base set/)).toBeChecked();
    expect(checkbox("Alpha")).toBeChecked();
    expect(checkbox("Beta")).toBeChecked();
    expect(screen.getByText("Chase cards")).toBeInTheDocument();
    expect(screen.queryByText("Alpha Gold")).not.toBeInTheDocument();
    expect(screen.queryByText("Promo One")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 3 sets" })).toBeEnabled();
  });

  it("offers each optional group behind a labelled box with its count, unticked when shown", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByText("Alpha");
    await user.click(checkbox("Insert parallels (1)"));
    expect(checkbox("Alpha Gold")).not.toBeChecked();
    await user.click(checkbox("Base parallels (1)"));
    expect(screen.getByText("Gamma Refractor")).toBeInTheDocument();
    await user.click(checkbox("Promos (1)"));
    expect(checkbox("Promo One")).not.toBeChecked();
    // A group with nothing in it is not offered.
    expect(screen.queryByRole("checkbox", { name: /Autographs and relics/ })).not.toBeInTheDocument();
    // Showing a group does not tick anything.
    expect(screen.getByRole("button", { name: "Add 3 sets" })).toBeInTheDocument();
    await user.click(checkbox("Alpha Gold"));
    expect(screen.getByRole("button", { name: "Add 4 sets" })).toBeInTheDocument();
    // Hiding a group takes its ticked rows out of the count.
    await user.click(checkbox("Insert parallels (1)"));
    expect(screen.getByRole("button", { name: "Add 3 sets" })).toBeInTheDocument();
  });

  it("marks sets already in the library and keeps them from being ticked", async () => {
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["202", { id: "x", name: "Beta", source_ref: "202" }]]),
    );
    renderView();
    await screen.findByText("In library");
    expect(checkbox("Beta")).toBeDisabled();
    expect(checkbox("Beta")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add 2 sets" })).toBeInTheDocument();
    expect(data.findSetsBySourceRefs).toHaveBeenCalledWith(expect.arrayContaining(["501234", "201", "202", "203", "205"]));
  });

  it("leaves the base set unticked when it is already in the library", async () => {
    data.findSetsBySourceRefs.mockResolvedValue(
      new Map([["501234", { id: "b", name: "Base", source_ref: "501234" }]]),
    );
    renderView();
    await screen.findByText("In library");
    expect(checkbox(/Base set/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add 2 sets" })).toBeInTheDocument();
  });

  it("still lets sets be added when the library check fails", async () => {
    data.findSetsBySourceRefs.mockRejectedValue(new Error("lookup failed"));
    renderView();
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("lookup failed"));
    expect(await screen.findByRole("button", { name: "Add 3 sets" })).toBeEnabled();
  });

  it("reads and saves each ticked set once, in order, after confirming", async () => {
    const user = userEvent.setup();
    const { requestSet } = renderView();
    await user.click(await screen.findByRole("button", { name: "Add 3 sets" }));
    expect(screen.getByText("Add 3 sets to the library?")).toBeInTheDocument();
    expect(screen.getByText("Leave the other tab open while they're read.")).toBeInTheDocument();
    expect(requestSet).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Add sets" }));

    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3), { timeout: 6000 });
    expect(requestSet).toHaveBeenCalledTimes(3);
    expect((requestSet as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])).toEqual([
      `${SOURCE}/Checklist.cfm/sid/501234/2031-Sample-Series-One`,
      `${SOURCE}/Checklist.cfm/sid/201/2031-Sample-Series-One-Alpha`,
      `${SOURCE}/Checklist.cfm/sid/202/2031-Sample-Series-One-Beta`,
    ]);
    const first = data.importCapturedSet.mock.calls[0][0];
    expect(first.details).toMatchObject({ name: "2031 Sample Series One", brand: "Sample", product_line: "Series One", set_type: "base" });
    expect(data.importCapturedSet.mock.calls[1][0].details).toMatchObject({
      name: "2031 Sample Series One - Alpha",
      set_type: "insert",
      insert_set_name: "Alpha",
    });
    expect(first.addToMySets).toBe(false);
    await waitFor(() => expect(screen.getAllByText("2 cards")).toHaveLength(3));
  }, 10000);

  it("passes the variations and my-sets choices to the save", async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(await screen.findByRole("checkbox", { name: "Include variations" }));
    await user.click(checkbox("Also add to my sets"));
    await user.click(checkbox("Beta"));
    await user.click(checkbox("Alpha"));
    await user.click(screen.getByRole("button", { name: "Add 1 set" }));
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(data.importCapturedSet.mock.calls[0][0].addToMySets).toBe(true);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("does not start two runs on a double click of the confirm button", async () => {
    const user = userEvent.setup();
    const { requestSet } = renderView();
    await user.click(await screen.findByRole("checkbox", { name: "Beta" }));
    await user.click(checkbox("Alpha"));
    await user.click(await screen.findByRole("button", { name: "Add 1 set" }));
    const confirm = screen.getByRole("button", { name: "Add sets" });
    await user.dblClick(confirm);
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(requestSet).toHaveBeenCalledTimes(1);
  });

  it("marks a failed set, keeps going, and retries only failed sets", async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    let failFirst = true;
    const requestSet = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("/sid/201/") && failFirst) {
        failFirst = false;
        throw new Error("The page took too long to read.");
      }
      return setPage();
    });
    renderView({ requestSet });
    await user.click(await screen.findByRole("button", { name: "Add 3 sets" }));
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    expect(await screen.findByText("The page took too long to read.", undefined, { timeout: 6000 })).toBeInTheDocument();
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(2), { timeout: 6000 });

    await user.click(await screen.findByRole("button", { name: "Retry failed" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3), { timeout: 4000 });
    expect(calls.filter((u) => u.includes("/sid/201/"))).toHaveLength(2);
    expect(calls.filter((u) => u.includes("/sid/202/"))).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Retry failed" })).not.toBeInTheDocument());
  }, 15000);

  it("does not save a short set and says why", async () => {
    const user = userEvent.setup();
    const short = checklistPage({ total: 9, rows: [cardRow({ number: "1", people: ["Ann Archer"] })] });
    renderView({ requestSet: vi.fn(async () => short) });
    await user.click(await screen.findByRole("checkbox", { name: "Beta" }));
    await user.click(checkbox("Alpha"));
    await user.click(await screen.findByRole("button", { name: "Add 1 set" }));
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    expect(await screen.findByText(/9 cards, so 8 are missing/)).toBeInTheDocument();
    expect(data.importCapturedSet).not.toHaveBeenCalled();
  });

  it("shows the paused message when the source tab closes mid-run and leaves the rest waiting", async () => {
    const user = userEvent.setup();
    const requestSet = vi.fn(async () => setPage());
    const { rerender } = renderView({ requestSet });
    await user.click(await screen.findByRole("button", { name: "Add 3 sets" }));
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    rerender(<CaptureProductView page={product()} requestSet={requestSet} sourceOpen={false} />);
    expect(
      await screen.findByText("The source tab was closed. Open the product's page there and click Capture set again.", undefined, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(requestSet).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Waiting")).toHaveLength(2);
  });

  it("pauses rather than failing a set whose read is cut off by the tab closing", async () => {
    const user = userEvent.setup();
    const holder: { rerender?: (ui: React.ReactElement) => void } = {};
    // The channel reports the closed tab and rejects in the same moment, before the screen re-renders.
    const requestSet = vi.fn(async () => {
      holder.rerender?.(<CaptureProductView page={product()} requestSet={requestSet} sourceOpen={false} />);
      throw new Error("The page you captured from was closed.");
    });
    const { rerender } = renderView({ requestSet });
    holder.rerender = rerender;
    await user.click(await screen.findByRole("button", { name: "Add 3 sets" }));
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    expect(
      await screen.findByText("The source tab was closed. Open the product's page there and click Capture set again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Failed")).not.toBeInTheDocument();
    expect(screen.getAllByText("Waiting")).toHaveLength(3);
  });

  it("asks for a brand when none can be derived and requires it before adding", async () => {
    const user = userEvent.setup();
    data.listBrands.mockResolvedValue([]);
    renderView();
    const picker = await screen.findByLabelText("Brand");
    expect(screen.getByRole("button", { name: "Add 3 sets" })).toBeDisabled();
    await user.type(picker, "Sample");
    const add = screen.getByRole("button", { name: "Add 3 sets" });
    expect(add).toBeEnabled();
    await user.click(add);
    await user.click(screen.getByRole("button", { name: "Add sets" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3), { timeout: 6000 });
    expect(data.importCapturedSet.mock.calls[1][0].details).toMatchObject({ brand: "Sample", product_line: "Series One" });
  }, 10000);

  it("does not ask for a brand when one is known", async () => {
    renderView();
    await screen.findByText("Alpha");
    expect(screen.queryByLabelText("Brand")).not.toBeInTheDocument();
  });

  it("says so when the page cannot be read instead of blanking", () => {
    const broken = { ...product(), tables: null } as unknown as PageCapture;
    renderView({ page: broken });
    expect(screen.getByText("Couldn't read this page.")).toBeInTheDocument();
  });

  it("shows text from the page as text, never as markup", async () => {
    const page = productPage({ inserts: [{ name: "<img src=x onerror=alert(1)>", sid: "301" }] });
    const { container } = renderView({ page });
    await screen.findByText("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
    expect(within(container).getAllByRole("checkbox").length).toBeGreaterThan(0);
  });
});
