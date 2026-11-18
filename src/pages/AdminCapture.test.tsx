import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ChannelStatus } from "@/capture/useCaptureChannel";
import type { PageCapture } from "@/capture/types";
import { cardRow, checklistPage, productPage } from "@/capture/fixtures";

const channel = vi.hoisted(() => ({
  value: { status: "waiting", page: null, sourceOpen: true, requestSet: vi.fn() } as {
    status: ChannelStatus;
    page: PageCapture | null;
    sourceOpen: boolean;
    requestSet: () => Promise<PageCapture>;
  },
}));
vi.mock("@/capture/useCaptureChannel", () => ({ useCaptureChannel: () => channel.value }));

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

// The Admin page has its own data; here it only has to be what sits behind the dialog.
vi.mock("./Admin", () => ({
  default: ({ defaultTab }: { defaultTab?: string }) => <p>admin page: {defaultTab}</p>,
}));

// The set view has its own tests; here it only has to be the one the screen picks.
vi.mock("@/components/capture/CaptureSetView", () => ({
  CaptureSetView: ({ page }: { page: PageCapture }) => <p>set view: {page.headings[0]}</p>,
}));

vi.mock("@/components/capture/CaptureProductView", () => ({
  CaptureProductView: ({
    page,
    requestSet,
    sourceOpen,
    onBusyChange,
  }: {
    page: PageCapture;
    requestSet: unknown;
    sourceOpen: boolean;
    onBusyChange?: (busy: boolean) => void;
  }) => (
    <div>
      <p>
        product view: {page.headings[0]} · {String(requestSet === channel.value.requestSet)} · {String(sourceOpen)}
      </p>
      <button onClick={() => onBusyChange?.(true)}>start a run</button>
      <button onClick={() => onBusyChange?.(false)}>finish the run</button>
    </div>
  ),
}));

import AdminCapture from "./AdminCapture";

function Where() {
  const location = useLocation();
  return <p>{`at ${location.pathname}${location.search}`}</p>;
}

const tree = () => (
  <MemoryRouter initialEntries={["/admin/capture"]}>
    <Routes>
      <Route path="/admin/capture" element={<AdminCapture />} />
      <Route path="/admin" element={<Where />} />
    </Routes>
  </MemoryRouter>
);

function show(status: ChannelStatus, page: PageCapture | null = null) {
  channel.value = { ...channel.value, status, page };
  return render(tree());
}

const aSet = () => checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] })] });

describe("AdminCapture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the capture in a dialog on top of the Admin page's Set library", () => {
    show("received", aSet());
    expect(screen.getByText("admin page: library")).toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Capture a set" });
    expect(within(dialog).getByText("set view: 2031 Sample Series One")).toBeInTheDocument();
  });

  it("goes to the Set library when the address was opened directly, where the button is offered", () => {
    show("no-opener");
    expect(screen.getByText("at /admin?tab=library")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes onto the Set library", () => {
    show("received", aSet());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByText("at /admin?tab=library")).toBeInTheDocument();
  });

  it("stays open while sets are being added, and says why", () => {
    show("received", productPage({ inserts: [{ name: "Alpha" }, { name: "Beta" }] }));
    fireEvent.click(screen.getByRole("button", { name: "start a run" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("dialog", { name: "Capture a set" })).toBeInTheDocument();
    expect(toasts.error).toHaveBeenCalledWith("Sets are still being added. Wait for them to finish before closing.");

    fireEvent.click(screen.getByRole("button", { name: "finish the run" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByText("at /admin?tab=library")).toBeInTheDocument();
  });

  it("offers a way on after twenty seconds of waiting, until a page arrives", () => {
    vi.useFakeTimers();
    channel.value = { ...channel.value, status: "waiting", page: null };
    const { rerender } = render(tree());
    const hint = /Still waiting\. Long sets take a while to read/;
    act(() => {
      vi.advanceTimersByTime(19_000);
    });
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(screen.getByText(hint)).toBeInTheDocument();
    expect(screen.getByText(/click Capture set again/)).toBeInTheDocument();

    channel.value = { ...channel.value, status: "received", page: aSet() };
    rerender(tree());
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  it("says it is reading while waiting", () => {
    show("waiting");
    expect(screen.getByText("Reading the page you clicked on…")).toBeInTheDocument();
  });

  it("tells the admin an old button is out of date and offers the new one", () => {
    show("outdated");
    expect(screen.getByText("Your Capture set button is out of date.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Capture set" })).toBeInTheDocument();
  });

  it("rejects an unrecognised page with no way to save", () => {
    show("received", { ...checklistPage({ rows: [] }), tables: [] });
    expect(screen.getByText("This doesn't look like a checklist or a product's list of sets.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
  });

  it("hands a checklist to the set view", () => {
    show("received", aSet());
    expect(screen.getByText("set view: 2031 Sample Series One")).toBeInTheDocument();
  });

  it("hands a product page to the product view with the channel's request function and source state", () => {
    show("received", productPage({ inserts: [{ name: "Alpha" }, { name: "Beta" }] }));
    expect(screen.getByText("product view: 2031 Sample Series One · true · true")).toBeInTheDocument();
  });

  it("says which site a received page came from, above the view", () => {
    show("received", checklistPage({ url: "https://source.example/Checklist.cfm/sid/1/x", rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }));
    const line = screen.getByText("Captured from source.example");
    const view = screen.getByText("set view: 2031 Sample Series One");
    expect(line.compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says the address was unreadable when it cannot be parsed", () => {
    show("received", checklistPage({ url: "not an address", rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }));
    expect(screen.getByText("Captured from an unreadable address")).toBeInTheDocument();
  });

  it("shows no origin line before a page is received", () => {
    show("waiting");
    expect(screen.queryByText(/Captured from/)).not.toBeInTheDocument();
  });
});
