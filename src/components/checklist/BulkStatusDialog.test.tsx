import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChecklistItem } from "@/lib/checklist";

const toastFn = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastFn }));

import { BulkStatusDialog } from "./BulkStatusDialog";

const item: ChecklistItem = {
  card_number: "12",
  created_at: "2026-01-01",
  display_order: null,
  id: "i1",
  library_set_id: "s1",
  parallel: null,
  parallel_print_run: null,
  player_name: "Mike Trout",
  serial_owned: null,
  status: "need",
  subset_name: null,
  team: null,
  updated_at: "2026-01-01",
  year: 2024,
};

describe("BulkStatusDialog", () => {
  it("shows Need / Pending / Have labels, never raw status values", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn(async () => true);
    render(<BulkStatusDialog open onOpenChange={() => {}} items={[item]} onApply={onApply} />);

    await user.type(screen.getByRole("textbox"), "12");
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("cell", { name: "Need" })).toBeInTheDocument();
    expect(screen.queryByText(/owned/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: 'Update 1 Cards to "Have"' }));
    expect(onApply).toHaveBeenCalledWith(["i1"], "owned");
    expect(toastFn.success).toHaveBeenCalledWith('Updated 1 cards to "Have"');
  });
});
