import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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

import AdminCapture from "./AdminCapture";

function show(status: ChannelStatus, page: PageCapture | null = null) {
  channel.value = { ...channel.value, status, page };
  render(<AdminCapture />);
}

describe("AdminCapture", () => {
  it("explains the button when the tab was opened directly", () => {
    show("no-opener");
    expect(screen.getByRole("link", { name: "Capture set" })).toBeInTheDocument();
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
    expect(screen.getByText(/2031 Sample Series One/)).toBeInTheDocument();
    expect(screen.getByText(/1 of 1 cards/)).toBeInTheDocument();
  });

  it("hands a product page to the product view", () => {
    show("received", productPage({ inserts: [{ name: "Alpha" }, { name: "Beta" }] }));
    expect(screen.getByText(/2031 Sample Series One/)).toBeInTheDocument();
    expect(screen.getByText(/2 sets/)).toBeInTheDocument();
  });
});
