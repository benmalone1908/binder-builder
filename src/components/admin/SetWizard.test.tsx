import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Tables } from "@/integrations/supabase/types";

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import("@/test/supabase-mock");
  return createSupabaseMock();
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "admin1" }, isAdmin: true }),
}));

const reloadMySets = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/MySetsContext", () => ({ useMySets: () => ({ reload: reloadMySets }) }));

const addSet = vi.hoisted(() => vi.fn());
vi.mock("@/data/user-sets", () => ({ addSetToMySets: addSet }));

const toastFn = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastFn }));

// The real comboboxes are Radix selects backed by reference-data queries; a text input is enough to fill the form.
vi.mock("@/components/shared/ComboboxWithCreate", () => ({
  ComboboxWithCreate: ({
    value,
    onChange,
    placeholder,
    table: _table,
    ...rest
  }: {
    value: string;
    onChange(v: string): void;
    placeholder?: string;
    table: string;
  }) => <input {...rest} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />,
}));

import { SetWizard } from "./SetWizard";
import { SetFormDialog } from "@/components/sets/SetFormDialog";
import { ImportChecklistDialog } from "@/components/checklist/ImportChecklistDialog";

const existing = {
  id: "s1",
  brand: "Topps",
  cover_image_url: null,
  created_at: "2026-01-01",
  insert_set_name: null,
  name: "Topps Chrome",
  notes: null,
  parent_set_id: null,
  product_line: "Chrome",
  set_type: "base",
  sport: "baseball",
  updated_at: "2026-01-01",
  year: 2024,
} as unknown as Tables<"library_sets">;

async function fillDetails() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Name"), "2025 Topps Chrome");
  await user.type(screen.getByLabelText("Brand"), "Topps");
  await user.type(screen.getByLabelText("Product Line"), "Chrome");
  return user;
}

describe("SetWizard", () => {
  beforeEach(() => {
    mock.calls.length = 0;
    addSet.mockReset();
    reloadMySets.mockReset();
    addSet.mockResolvedValue({ error: null, alreadyAdded: false });
    toastFn.success.mockReset();
    toastFn.error.mockReset();
    mock.resolveWith({ data: null, error: null });
  });

  it("creates the set on Continue, adds it to the admin's sets, and moves to the checklist step", async () => {
    mock.resolveFor("library_sets", { data: { id: "new1" } });
    const onDone = vi.fn();
    render(<SetWizard open onOpenChange={vi.fn()} onDone={onDone} />);

    expect(screen.getByText("1 Details")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Paste checklist here...")).not.toBeInTheDocument();

    const user = await fillDetails();
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByPlaceholderText("Paste checklist here...")).toBeInTheDocument();
    const insert = mock.calls.find((c) => c.table === "library_sets" && c.op === "insert");
    expect(insert?.args[0]).toMatchObject({ name: "2025 Topps Chrome", brand: "Topps", product_line: "Chrome" });
    expect(addSet).toHaveBeenCalledWith("admin1", "new1");

    expect(reloadMySets).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(onDone).toHaveBeenCalledWith("new1");
    expect(reloadMySets).toHaveBeenCalledTimes(1);
  });

  it("stays on step 1 and toasts when the insert fails", async () => {
    mock.resolveFor("library_sets", { data: null, error: { message: "boom" } });
    const onDone = vi.fn();
    render(<SetWizard open onOpenChange={vi.fn()} onDone={onDone} />);

    const user = await fillDetails();
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(toastFn.error).toHaveBeenCalled());
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(addSet).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("edits an existing set on step 1 only and calls onDone with its id on Save", async () => {
    mock.resolveFor("library_sets", { data: null, error: null });
    const onDone = vi.fn();
    const onOpenChange = vi.fn();
    render(<SetWizard open onOpenChange={onOpenChange} set={existing} onDone={onDone} />);

    expect(screen.queryByText("2 Checklist")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Topps Chrome");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith("s1"));
    expect(reloadMySets).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mock.calls.some((c) => c.table === "library_sets" && c.op === "update")).toBe(true);
    expect(addSet).not.toHaveBeenCalled();
  });
});

describe("existing dialogs after extraction", () => {
  it("SetFormDialog still renders the set fields", () => {
    render(<SetFormDialog open onOpenChange={vi.fn()} set={existing} onSuccess={vi.fn()} />);
    expect(screen.getByText("Edit Set")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Topps Chrome");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("ImportChecklistDialog still renders the paste step with Cancel", () => {
    render(<ImportChecklistDialog open onOpenChange={vi.fn()} setId="s1" setType="base" onSuccess={vi.fn()} />);
    expect(screen.getByText("Import Checklist")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Paste checklist here...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });
});
