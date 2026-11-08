import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Table, TableBody } from "@/components/ui/table";
import type { ChecklistItem } from "@/lib/checklist";
import { ChecklistRow, type ChecklistRowProps } from "./ChecklistRow";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));

const item: ChecklistItem = {
  card_number: "12",
  created_at: "2026-01-01",
  display_order: null,
  id: "i1",
  library_set_id: "s1",
  parallel: "Gold",
  parallel_print_run: "50",
  player_name: "Mike Trout",
  serial_owned: null,
  status: "need",
  subset_name: null,
  team: "Angels",
  updated_at: "2026-01-01",
  year: 2024,
};

function renderRow(props: Partial<ChecklistRowProps> = {}) {
  return render(
    <Table>
      <TableBody>
        <ChecklistRow
          item={item}
          variant="card"
          isAdmin={false}
          selected={false}
          onSelectChange={() => {}}
          onStatusChange={() => {}}
          {...props}
        />
      </TableBody>
    </Table>,
  );
}

describe("ChecklistRow", () => {
  it("shows card number, player, and team in the card variant", () => {
    renderRow();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Mike Trout")).toBeInTheDocument();
    expect(screen.getByText("Angels")).toBeInTheDocument();
  });

  it("has no edit pencil and no edit mode for non-admins", async () => {
    renderRow();
    expect(screen.queryByRole("button", { name: "Edit card" })).not.toBeInTheDocument();
    await userEvent.dblClick(screen.getByText("Mike Trout"));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("offers the pencil and inline editing to admins", async () => {
    renderRow({ isAdmin: true, onEdit: () => {} });
    expect(screen.getByRole("button", { name: "Edit card" })).toBeInTheDocument();
    await userEvent.click(screen.getByText("Mike Trout"));
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("hides checkbox, status buttons, and actions when readOnly", () => {
    renderRow({ readOnly: true, isAdmin: true, onEdit: () => {} });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows the parallel name instead of the card number in the parallel variant", () => {
    renderRow({ variant: "parallel", dragHandle: <span>handle</span> });
    expect(screen.getByText("Gold")).toBeInTheDocument();
    expect(screen.queryByText("12")).not.toBeInTheDocument();
    expect(screen.getByText("handle")).toBeInTheDocument();
  });

  it("renders print run and serial, and routes serial clicks", async () => {
    const onSerialClick = vi.fn();
    renderRow({ item: { ...item, serial_owned: "7" }, onSerialClick });
    await userEvent.click(screen.getByText("/ 50 · #7"));
    expect(onSerialClick).toHaveBeenCalledWith(expect.objectContaining({ id: "i1" }));
  });

  it("reports status changes with the item id", async () => {
    const onStatusChange = vi.fn();
    renderRow({ onStatusChange });
    await userEvent.click(screen.getByRole("button", { name: "Have" }));
    expect(onStatusChange).toHaveBeenCalledWith("i1", "owned");
  });

  it("passes shiftKey through checkbox selection", async () => {
    const onSelectChange = vi.fn();
    renderRow({ onSelectChange });
    const user = userEvent.setup();
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox"));
    expect(onSelectChange).toHaveBeenCalledWith("i1", true, true);
  });

  it("links to Google Images in a new tab", () => {
    renderRow();
    const link = screen.getByRole("link", { name: "Search images" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.getAttribute("href")).toContain("tbm=isch");
  });

  it("applies leaving, highlighted, and showYear", () => {
    const { container } = renderRow({ leaving: true, highlighted: true, showYear: true });
    const row = container.querySelector("tr")!;
    expect(row).toHaveClass("opacity-0", "transition-opacity", "duration-500");
    expect(row).toHaveClass("bg-accent/10", "ring-1", "ring-accent");
    expect(screen.getByText("2024")).toBeInTheDocument();
  });
});
