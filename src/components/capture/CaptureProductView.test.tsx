import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cardRow, checklistPage, productPage } from "@/capture/fixtures";
import type { PageCapture } from "@/capture/types";
import { SourceGoneError } from "@/capture/useCaptureChannel";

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
const PAUSED_CLOSED =
  "The source tab was closed. Open the product's page there and click Capture set again. Sets already added will show as In library.";
const PAUSED_SILENT =
  "The source tab stopped answering. Open the product's page there and click Capture set again. Sets already added will show as In library.";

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

// The source answers with the page of the set that was asked for.
const setPageFor = (url: string): PageCapture =>
  checklistPage({ url, rows: [cardRow({ number: "1", people: ["Ann Archer"] }), cardRow({ number: "2", people: ["Bob Baker"] })] });

type RequestSet = (url: string) => Promise<PageCapture>;

// The gap between sets is shortened so these tests do not wait in real time.
function renderView(over: Partial<{ page: PageCapture; requestSet: RequestSet; sourceOpen: boolean; gapMs: number }> = {}) {
  const requestSet: RequestSet = over.requestSet ?? vi.fn(async (url: string) => setPageFor(url));
  const props = { page: over.page ?? product(), requestSet, sourceOpen: over.sourceOpen ?? true, gapMs: over.gapMs ?? 0 };
  const utils = render(<CaptureProductView {...props} />);
  const again = (next: Partial<typeof props>) => utils.rerender(<CaptureProductView {...props} {...next} />);
  return { ...utils, requestSet: requestSet as ReturnType<typeof vi.fn>, again };
}

const checkbox = (name: RegExp | string) => screen.getByRole("checkbox", { name });
const addButton = (n: number) => screen.findByRole("button", { name: `Add ${n} ${n === 1 ? "set" : "sets"}` });

async function startRun(user: ReturnType<typeof userEvent.setup>, n = 3) {
  await user.click(await addButton(n));
  await user.click(screen.getByRole("button", { name: "Add sets" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  data.listBrands.mockResolvedValue(["Sample"]);
  data.findSetsBySourceRefs.mockResolvedValue(new Map());
  data.importCapturedSet.mockResolvedValue({ data: { setId: "new-1", created: true, added: 2, skipped: 0 }, error: null });
});

afterEach(() => {
  vi.useRealTimers();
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

  it("lists the base set under its own heading above the inserts", async () => {
    renderView();
    const baseHeading = await screen.findByRole("heading", { name: "Base set" });
    const insertsHeading = screen.getByRole("heading", { name: "Inserts" });
    expect(baseHeading.compareDocumentPosition(insertsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const baseSection = baseHeading.closest("section")!;
    expect(within(baseSection).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(insertsHeading.closest("section")!).queryByRole("checkbox", { name: "Base set" })).toBeNull();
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

  it("opens a group's sets directly under its box, above the base set, so ticking it visibly does something", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByText("Alpha");
    const box = checkbox("Insert parallels (1)");
    await user.click(box);
    const row = screen.getByText("Alpha Gold");
    const base = screen.getByRole("heading", { name: "Base set" });
    expect(box.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.compareDocumentPosition(base) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(box.closest("section")!).getByText("Alpha Gold")).toBeInTheDocument();
    // Other groups stay shut, and the inserts are not mixed in with the opened group.
    expect(within(box.closest("section")!).queryByText("Beta")).not.toBeInTheDocument();
    expect(screen.queryByText("Promo One")).not.toBeInTheDocument();
  });

  it("keeps the Add button in a bar pinned to the bottom, so its count is in view while the list scrolls", async () => {
    renderView();
    const bar = (await addButton(3)).parentElement!;
    // jsdom has no layout, so the pinning itself can only be checked by its classes.
    // The bar reaches through the dialog's own padding, or the list shows in a strip beneath it.
    expect(bar).toHaveClass("sticky", "-bottom-6", "-mb-6", "pb-6", "bg-background");
  });

  it("unticks everything with Clear all, so only what is ticked afterwards is added", async () => {
    const user = userEvent.setup();
    const { requestSet } = renderView();
    await screen.findByText("Alpha");
    await user.click(checkbox("Insert parallels (1)"));
    await user.click(checkbox("Alpha Gold"));
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(checkbox(/Base set/)).not.toBeChecked();
    expect(checkbox("Alpha")).not.toBeChecked();
    expect(checkbox("Beta")).not.toBeChecked();
    expect(checkbox("Alpha Gold")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add 0 sets" })).toBeDisabled();
    // Clearing ticks leaves the groups that were opened on screen.
    expect(checkbox("Insert parallels (1)")).toBeChecked();

    await user.click(checkbox("Beta"));
    await startRun(user, 1);
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(requestSet).toHaveBeenCalledTimes(1);
    expect(requestSet.mock.calls[0][0]).toMatch(/202/);
  });

  it("offers Clear all only while something is ticked", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByText("Alpha");
    const clear = screen.getByRole("button", { name: "Clear all" });
    expect(clear).toBeEnabled();
    await user.click(clear);
    expect(clear).toBeDisabled();
    await user.click(checkbox("Alpha"));
    expect(clear).toBeEnabled();
  });

  it("offers a table that matches no marker as Other sets, hidden and unticked", async () => {
    const user = userEvent.setup();
    const page = productPage({ inserts: [{ name: "Alpha", sid: "201" }], promos: [{ name: "Mystery One", sid: "205" }, { name: "Mystery Two", sid: "206" }] });
    // The promo table's marker is missing, as when a page's text is cut short.
    page.bodyText = "Insert Sets (1) Parallel Sets (9)";
    renderView({ page });
    await screen.findByText("Alpha");
    expect(screen.queryByText("Mystery One")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 2 sets" })).toBeInTheDocument();
    await user.click(checkbox("Other sets (2)"));
    expect(checkbox("Mystery One")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add 2 sets" })).toBeInTheDocument();
  });

  it("starts 'Also add to my sets' from the remembered choice and remembers a change", async () => {
    const user = userEvent.setup();
    localStorage.setItem("bindered.captureAddToMine", "true");
    renderView();
    const box = await screen.findByRole("checkbox", { name: "Also add to my sets" });
    expect(box).toBeChecked();
    await user.click(box);
    expect(localStorage.getItem("bindered.captureAddToMine")).toBe("false");
    await user.click(box);
    expect(localStorage.getItem("bindered.captureAddToMine")).toBe("true");
  });

  it("starts unticked with nothing remembered", async () => {
    renderView();
    expect(await screen.findByRole("checkbox", { name: "Also add to my sets" })).not.toBeChecked();
  });

  it("still works when storage throws", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderView();
    const box = await screen.findByRole("checkbox", { name: "Also add to my sets" });
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(box).toBeChecked();
    vi.restoreAllMocks();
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

  it("never reads a set that is in the library, even with every group shown and ticked", async () => {
    const user = userEvent.setup();
    const inLibrary = ["202", "203", "204", "205"].map((ref) => [ref, { id: ref, name: ref, source_ref: ref }] as const);
    data.findSetsBySourceRefs.mockResolvedValue(new Map(inLibrary));
    const { requestSet } = renderView();
    await screen.findAllByText("In library");
    await user.click(checkbox("Insert parallels (1)"));
    await user.click(checkbox("Base parallels (1)"));
    await user.click(checkbox("Promos (1)"));
    for (const name of ["Beta", "Alpha Gold", "Gamma Refractor", "Promo One"]) {
      expect(checkbox(name)).toBeDisabled();
      // A disabled box ignores the click, so this is the most a user can do to it.
      await user.click(checkbox(name));
    }
    await startRun(user, 2);
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(2));
    const asked = requestSet.mock.calls.map((c) => c[0] as string);
    expect(asked).toHaveLength(2);
    for (const ref of ["202", "203", "204", "205"]) expect(asked.some((u) => u.includes(`/sid/${ref}/`))).toBe(false);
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
    await user.click(await addButton(3));
    expect(screen.getByText("Add 3 sets to the library?")).toBeInTheDocument();
    expect(screen.getByText("Leave the other tab open while they're read. They will be read from source.example.")).toBeInTheDocument();
    expect(requestSet).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Add sets" }));

    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3));
    expect(requestSet.mock.calls.map((c) => c[0])).toEqual([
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
  });

  it("reports when a run starts and when it ends, so the screen can stay open meanwhile", async () => {
    const user = userEvent.setup();
    const onBusyChange = vi.fn();
    const requestSet = vi.fn(async (url: string) => setPageFor(url));
    render(<CaptureProductView page={product()} requestSet={requestSet} sourceOpen gapMs={0} onBusyChange={onBusyChange} />);
    await startRun(user);
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
    expect(onBusyChange).toHaveBeenCalledWith(true);
  });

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
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("starts only one run when the confirm handler fires twice in the same moment", async () => {
    const user = userEvent.setup();
    const { requestSet } = renderView();
    await user.click(await screen.findByRole("checkbox", { name: "Beta" }));
    await user.click(checkbox("Alpha"));
    await user.click(await addButton(1));
    const confirm = screen.getByRole("button", { name: "Add sets" });
    // Both clicks land before React has re-rendered anything, as a fast double click can.
    act(() => {
      confirm.click();
      confirm.click();
    });
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(requestSet).toHaveBeenCalledTimes(1);
  });

  it("starts only one run when Retry failed is clicked twice in the same moment", async () => {
    const user = userEvent.setup();
    let failFirst = true;
    const requestSet = vi.fn(async (url: string) => {
      if (failFirst) {
        failFirst = false;
        throw new Error("The source page said no.");
      }
      return setPageFor(url);
    });
    renderView({ requestSet });
    await user.click(await screen.findByRole("checkbox", { name: "Beta" }));
    await user.click(checkbox("Alpha"));
    await startRun(user, 1);
    const retry = await screen.findByRole("button", { name: "Retry failed" });
    act(() => {
      retry.click();
      retry.click();
    });
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(1));
    expect(requestSet).toHaveBeenCalledTimes(2);
  });

  it("marks a failed set, keeps going, and retries only failed sets", async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    let failFirst = true;
    const requestSet = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("/sid/201/") && failFirst) {
        failFirst = false;
        throw new Error("The source page said no.");
      }
      return setPageFor(url);
    });
    renderView({ requestSet });
    await startRun(user);
    expect(await screen.findByText("The source page said no.")).toBeInTheDocument();
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(2));

    await user.click(await screen.findByRole("button", { name: "Retry failed" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3));
    expect(calls.filter((u) => u.includes("/sid/201/"))).toHaveLength(2);
    expect(calls.filter((u) => u.includes("/sid/202/"))).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Retry failed" })).not.toBeInTheDocument());
  });

  it("does not save a short set and says why", async () => {
    const user = userEvent.setup();
    renderView({
      requestSet: vi.fn(async (url: string) =>
        checklistPage({ url, total: 9, rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }),
      ),
    });
    await user.click(await screen.findByRole("checkbox", { name: "Beta" }));
    await user.click(checkbox("Alpha"));
    await startRun(user, 1);
    expect(await screen.findByText(/9 cards, so 8 are missing/)).toBeInTheDocument();
    expect(data.importCapturedSet).not.toHaveBeenCalled();
  });

  it("shows the closed-tab message when the source tab closes mid-run and leaves the rest waiting", async () => {
    const user = userEvent.setup();
    const holder: { again?: (next: { sourceOpen: boolean }) => void } = {};
    let first = true;
    const requestSet = vi.fn(async (url: string) => {
      if (first) {
        first = false;
        // The tab closes while the first set is being read.
        holder.again?.({ sourceOpen: false });
      }
      return setPageFor(url);
    });
    const view = renderView({ requestSet });
    holder.again = view.again;
    await startRun(user);
    expect(await screen.findByText(PAUSED_CLOSED)).toBeInTheDocument();
    expect(requestSet).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Waiting")).toHaveLength(2);
  });

  it("pauses, with the same advice, when a read says the source tab is closed", async () => {
    const user = userEvent.setup();
    const requestSet = vi.fn(async () => {
      throw new SourceGoneError("The page you captured from was closed.", "closed");
    });
    renderView({ requestSet });
    await startRun(user);
    expect(await screen.findByText(PAUSED_CLOSED)).toBeInTheDocument();
    expect(screen.queryByText("Failed")).not.toBeInTheDocument();
    expect(screen.getAllByText("Waiting")).toHaveLength(3);
    expect(requestSet).toHaveBeenCalledTimes(1);
  });

  it("pauses with its own sentence when the source tab stops answering", async () => {
    const user = userEvent.setup();
    const requestSet = vi.fn(async () => {
      throw new SourceGoneError("The source tab stopped answering.", "silent");
    });
    renderView({ requestSet });
    await startRun(user);
    expect(await screen.findByText(PAUSED_SILENT)).toBeInTheDocument();
    expect(screen.getAllByText("Waiting")).toHaveLength(3);
    expect(requestSet).toHaveBeenCalledTimes(1);
  });

  it("continues a paused run once the source tab is open, without saving finished sets again", async () => {
    const user = userEvent.setup();
    const holder: { again?: (next: { sourceOpen: boolean }) => void } = {};
    let first = true;
    const requestSet = vi.fn(async (url: string) => {
      if (first) {
        first = false;
        holder.again?.({ sourceOpen: false });
      }
      return setPageFor(url);
    });
    const view = renderView({ requestSet });
    holder.again = view.again;
    await startRun(user);
    await screen.findByText(PAUSED_CLOSED);
    expect(data.importCapturedSet).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    view.again({ sourceOpen: true });
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3));
    expect(requestSet.mock.calls.map((c) => c[0])).toEqual([
      `${SOURCE}/Checklist.cfm/sid/501234/2031-Sample-Series-One`,
      `${SOURCE}/Checklist.cfm/sid/201/2031-Sample-Series-One-Alpha`,
      `${SOURCE}/Checklist.cfm/sid/202/2031-Sample-Series-One-Beta`,
    ]);
    await waitFor(() => expect(screen.getAllByText("Saved")).toHaveLength(3));
    expect(screen.queryByText(PAUSED_CLOSED)).not.toBeInTheDocument();
  });

  it("stops quietly when the screen is closed in the middle of a run", async () => {
    const user = userEvent.setup();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    let rejectRead!: (e: Error) => void;
    const requestSet = vi.fn(
      () =>
        new Promise<PageCapture>((_, reject) => {
          rejectRead = reject;
        }),
    );
    const { unmount } = renderView({ requestSet });
    await startRun(user);
    await waitFor(() => expect(requestSet).toHaveBeenCalledTimes(1));
    unmount();
    // The channel rejects what is pending when the screen goes away.
    rejectRead(new Error("The capture screen was closed."));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(requestSet).toHaveBeenCalledTimes(1);
    expect(data.importCapturedSet).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    process.off("unhandledRejection", unhandled);
    errors.mockRestore();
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
    await waitFor(() => expect(data.importCapturedSet).toHaveBeenCalledTimes(3));
    expect(data.importCapturedSet.mock.calls[1][0].details).toMatchObject({ brand: "Sample", product_line: "Series One" });
  });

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

describe("CaptureProductView default gap", () => {
  it("waits one second between sets before the next read starts", async () => {
    const requestSet = vi.fn(async (url: string) => setPageFor(url));
    render(<CaptureProductView page={product()} requestSet={requestSet} sourceOpen />);
    const add = await addButton(3);
    // Fake timers start after the screen has loaded, so only the run's own timers are controlled.
    vi.useFakeTimers();
    fireEvent.click(add);
    fireEvent.click(screen.getByRole("button", { name: "Add sets" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(requestSet).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(999);
    });
    expect(requestSet).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(requestSet).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(requestSet).toHaveBeenCalledTimes(3);
  });
});
