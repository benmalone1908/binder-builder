import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StatusButtons } from "./StatusButtons";
import { StatusFilterControl } from "./StatusFilterControl";

describe("StatusButtons", () => {
  it("renders the three labels and marks the active one pressed", () => {
    render(<StatusButtons value="pending" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Need" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Pending" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Have" })).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onChange with the DB value when clicking Have", async () => {
    const onChange = vi.fn();
    render(<StatusButtons value="need" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Have" }));
    expect(onChange).toHaveBeenCalledWith("owned");
  });

  it("does nothing when clicking the active status", async () => {
    const onChange = vi.fn();
    render(<StatusButtons value="need" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Need" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables all three when disabled", () => {
    render(<StatusButtons value="need" onChange={() => {}} disabled />);
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
  });
});

describe("StatusFilterControl", () => {
  const counts = { total: 10, owned: 4, pending: 2, need: 4, percentage: 40 };

  it("renders four buttons in order with counts", () => {
    render(<StatusFilterControl value="all" onChange={() => {}} counts={counts} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Need4", "Pending2", "Have4", "All10"]);
    expect(screen.getByRole("button", { name: /All/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Need/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("reports the clicked filter", async () => {
    const onChange = vi.fn();
    render(<StatusFilterControl value="all" onChange={onChange} counts={counts} />);
    await userEvent.click(screen.getByRole("button", { name: /Have/ }));
    expect(onChange).toHaveBeenCalledWith("owned");
  });
});
