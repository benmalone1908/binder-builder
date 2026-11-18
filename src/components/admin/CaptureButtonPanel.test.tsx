import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CaptureButtonPanel } from "./CaptureButtonPanel";

describe("CaptureButtonPanel", () => {
  it("renders a draggable link whose href is the button", () => {
    render(<CaptureButtonPanel />);
    const link = screen.getByRole("link", { name: "Capture set" });
    expect(link.getAttribute("href")).toMatch(/^javascript:/);
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain(JSON.stringify(window.location.origin));
  });

  it("does not run the button when clicked inside the app", async () => {
    render(<CaptureButtonPanel />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Capture set" }));
    expect(screen.getByRole("status")).toHaveTextContent(/drag/i);
  });
});
