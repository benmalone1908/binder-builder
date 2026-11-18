import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { supabase } from "@/integrations/supabase/client";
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
  notes: null,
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

  it("shows a card's note beside the player", () => {
    renderRow({ item: { ...item, notes: "RC" } });
    expect(screen.getByText("RC").parentElement).toContainElement(screen.getByText("Mike Trout"));
  });

  it("renders the note as text, never as HTML", () => {
    renderRow({ item: { ...item, notes: "<b>VAR</b>" } });
    expect(screen.getByText("<b>VAR</b>")).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
  });

  it("gives the note a title equal to its trimmed text", () => {
    renderRow({ item: { ...item, notes: "  VAR: Night photo " } });
    expect(screen.getByTitle("VAR: Night photo")).toHaveTextContent("VAR: Night photo");
  });

  it("adds nothing when the card has no note", () => {
    const { container } = renderRow();
    expect(container.querySelector("[title]")).toBeNull();
    expect(screen.getByText("Mike Trout").closest("td")).toHaveTextContent(/^Mike TroutAngels$/);
    expect(screen.getByText("Mike Trout").parentElement?.className).toBe("flex flex-col");
  });

  it.each([["empty", ""], ["whitespace-only", "   "]])("renders no note element for an %s note", (_l, notes) => {
    const { container } = renderRow({ item: { ...item, notes } });
    expect(container.querySelector("[title]")).toBeNull();
    expect(screen.getByText("Mike Trout").parentElement?.className).toBe("flex flex-col");
  });

  it("truncates the player name on one line when a note is present", () => {
    renderRow({ item: { ...item, notes: "RC" } });
    expect(screen.getByText("Mike Trout")).toHaveClass("min-w-0", "truncate");
    expect(screen.getByText("RC")).toHaveClass("shrink-0");
  });

  it("keeps the note out of the inline edit field", async () => {
    renderRow({ isAdmin: true, item: { ...item, notes: "RC" } });
    await userEvent.click(screen.getByText("Mike Trout"));
    expect(screen.getByRole("textbox")).toHaveValue("Mike Trout");
    expect(screen.getByRole("textbox").parentElement?.className).toBe("flex flex-col");
    expect(screen.queryByText("RC")).not.toBeInTheDocument();
  });

  it("does not show the note in the parallel variant", () => {
    renderRow({ variant: "parallel", item: { ...item, notes: "RC" } });
    expect(screen.queryByText("RC")).not.toBeInTheDocument();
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

  it("gives the parallel variant a checkbox before the drag handle, with shift passed through", async () => {
    const onSelectChange = vi.fn();
    const { container } = renderRow({ variant: "parallel", dragHandle: <span>handle</span>, onSelectChange });
    const checkbox = screen.getByRole("checkbox", { name: "Select Gold" });
    const cells = container.querySelectorAll("td");
    expect(cells[0]).toContainElement(checkbox);
    expect(cells[1]).toHaveTextContent("handle");
    const user = userEvent.setup();
    await user.keyboard("{Shift>}");
    await user.click(checkbox);
    expect(onSelectChange).toHaveBeenCalledWith("i1", true, true);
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

  it("includes the set context in the image search query", () => {
    renderRow({ imageSearchContext: "2024 Topps Chrome" });
    const href = screen.getByRole("link", { name: "Search images" }).getAttribute("href")!;
    expect(decodeURIComponent(href)).toContain("q=2024 Topps Chrome Mike Trout");
  });

  it("saves once when Enter is followed by blur", async () => {
    let resolve!: (v: { error: null }) => void;
    const update = vi.fn(() => ({ eq: () => new Promise((r) => (resolve = r)) }));
    vi.mocked(supabase.from).mockReturnValue({ update } as never);
    const onFieldChange = vi.fn();
    renderRow({ isAdmin: true, onFieldChange });
    await userEvent.click(screen.getByText("Mike Trout"));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Mike Trout Jr" } });
    act(() => {
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.blur(input);
    });
    await act(async () => resolve({ error: null }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(onFieldChange).toHaveBeenCalledTimes(1);
  });

  it("does not save the discarded value when Escape is followed by blur", () => {
    const update = vi.fn();
    vi.mocked(supabase.from).mockReturnValue({ update } as never);
    renderRow({ isAdmin: true });
    fireEvent.click(screen.getByText("Mike Trout"));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Someone Else" } });
    act(() => {
      fireEvent.keyDown(input, { key: "Escape" });
      fireEvent.blur(input);
    });
    expect(update).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("applies leaving, highlighted, and showYear", () => {
    const { container } = renderRow({ leaving: true, highlighted: true, showYear: true });
    const row = container.querySelector("tr")!;
    expect(row).toHaveClass("opacity-0", "transition-opacity", "duration-500");
    expect(row).toHaveClass("bg-accent/10", "ring-1", "ring-accent");
    expect(screen.getByText("2024")).toBeInTheDocument();
  });
});
