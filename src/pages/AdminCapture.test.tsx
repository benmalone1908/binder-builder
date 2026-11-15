import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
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

// The set view has its own tests; here it only has to be the one the screen picks.
vi.mock("@/components/capture/CaptureSetView", () => ({
  CaptureSetView: ({ page }: { page: PageCapture }) => <p>set view: {page.headings[0]}</p>,
}));

vi.mock("@/components/capture/CaptureProductView", () => ({
  CaptureProductView: ({ page, requestSet, sourceOpen }: { page: PageCapture; requestSet: unknown; sourceOpen: boolean }) => (
    <p>
      product view: {page.headings[0]} · {String(requestSet === channel.value.requestSet)} · {String(sourceOpen)}
    </p>
  ),
}));

import AdminCapture from "./AdminCapture";

function show(status: ChannelStatus, page: PageCapture | null = null) {
  channel.value = { ...channel.value, status, page };
  render(<AdminCapture />);
}

describe("AdminCapture", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers a way on after twenty seconds of waiting, until a page arrives", () => {
    vi.useFakeTimers();
    const { rerender } = render(<AdminCapture />);
    channel.value = { ...channel.value, status: "waiting", page: null };
    rerender(<AdminCapture />);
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

    channel.value = {
      ...channel.value,
      status: "received",
      page: checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }),
    };
    rerender(<AdminCapture />);
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  it("explains the button when the tab was opened directly", () => {
    show("no-opener");
    expect(screen.getByText(/This screen is filled by the Capture set button/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Capture set" })).toBeInTheDocument();
  });

  it("gives a way back to Admin when the tab was opened directly, since the screen has no app header", () => {
    show("no-opener");
    expect(screen.getByRole("link", { name: "Back to Admin" })).toHaveAttribute("href", "/admin");
  });

  it("offers no way back while a capture is on screen, so the small window is not navigated away", () => {
    show("received", checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }));
    expect(screen.queryByRole("link", { name: "Back to Admin" })).not.toBeInTheDocument();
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
    show("received", checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] })] }));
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
