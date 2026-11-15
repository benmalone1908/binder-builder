import { imageSearchUrl } from "@/lib/image-search";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TableCell, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChecklistItem } from "@/lib/checklist";
import type { CardStatus } from "@/lib/status";
import { StatusButtons } from "./StatusButtons";

export type RowVariant = "card" | "parallel";
type EditableField = "card_number" | "player_name" | "team";

export interface ChecklistRowProps {
  item: ChecklistItem;
  variant: RowVariant;
  isAdmin: boolean;
  readOnly?: boolean;
  selected: boolean;
  onSelectChange(id: string, selected: boolean, shiftKey: boolean): void;
  onStatusChange(id: string, next: CardStatus): void;
  onFieldChange?(id: string, field: EditableField, value: string): void;
  onEdit?(item: ChecklistItem): void;
  onSerialClick?(item: ChecklistItem): void;
  showYear?: boolean;
  leaving?: boolean;
  highlighted?: boolean;
  dragHandle?: ReactNode;
  // Set-level words (year, brand, product line) that make the image search find this exact card.
  imageSearchContext?: string;
}

export function ChecklistRow({
  item,
  variant,
  isAdmin,
  readOnly,
  selected,
  onSelectChange,
  onStatusChange,
  onFieldChange,
  onEdit,
  onSerialClick,
  showYear,
  leaving,
  highlighted,
  dragHandle,
  imageSearchContext,
}: ChecklistRowProps) {
  const [editingField, setEditingField] = useState<EditableField | null>(null);
  const [editValue, setEditValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // Radix reports checked state only, so the modifier comes from the click that caused it.
  const shiftRef = useRef(false);
  // Enter commits and then the input's blur fires too; only the first may save.
  const inFlight = useRef(false);
  // Escape unmounts the input, and the blur that follows must not save the discarded text.
  const cancelled = useRef(false);
  const canEdit = isAdmin && !readOnly;

  useEffect(() => {
    if (editingField) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingField]);

  function startEditing(field: EditableField) {
    inFlight.current = false;
    cancelled.current = false;
    setEditingField(field);
    setEditValue(item[field] ?? "");
  }

  async function commitEdit() {
    if (!editingField || inFlight.current || cancelled.current) return;
    inFlight.current = true;
    const field = editingField;
    const trimmed = editValue.trim();
    if (trimmed === (item[field] ?? "")) {
      setEditingField(null);
      return;
    }
    const { error } = await supabase
      .from("library_checklist_items")
      .update({ [field]: trimmed || null })
      .eq("id", item.id);
    if (error) {
      // Stay in edit mode so the user can retry.
      inFlight.current = false;
      toast.error("Failed to save");
      return;
    }
    onFieldChange?.(item.id, field, trimmed);
    setEditingField(null);
    toast.success("Updated");
  }

  function renderField(field: EditableField, display: string, className: string) {
    if (!canEdit) return <span className={className}>{display}</span>;
    if (editingField === field) {
      return (
        <Input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitEdit();
            if (e.key === "Escape") {
              cancelled.current = true;
              setEditingField(null);
            }
          }}
          className="h-7 px-1.5 text-sm"
        />
      );
    }
    return (
      <button
        type="button"
        onClick={() => startEditing(field)}
        className={cn(className, "text-left hover:text-foreground")}
      >
        {display}
      </button>
    );
  }

  const note = item.notes?.trim();
  // Hidden while the name is edited so the edit field fills the cell as it always has.
  const showNote = !!note && editingField !== "player_name";

  const serialText = item.parallel_print_run
    ? `/ ${item.parallel_print_run}${item.serial_owned ? ` · #${item.serial_owned}` : ""}`
    : null;
  const serialClass = cn(
    "font-mono text-xs whitespace-nowrap",
    item.serial_owned ? "text-accent-foreground" : "text-muted-foreground",
  );
  const serialCell = (
    <TableCell className="py-1 px-2">
      {serialText &&
        (!readOnly && onSerialClick ? (
          <button type="button" onClick={() => onSerialClick(item)} className={serialClass}>
            {serialText}
          </button>
        ) : (
          <span className={serialClass}>{serialText}</span>
        ))}
    </TableCell>
  );

  return (
    <TableRow
      data-item-id={item.id}
      className={cn(
        "group border-b border-border/40 hover:bg-muted/40",
        selected && "bg-accent/30",
        highlighted && "bg-accent/10 ring-1 ring-accent",
        leaving && "opacity-0 transition-opacity duration-500",
      )}
    >
      {!readOnly && (
        <TableCell className="w-8 py-1 px-2">
          <Checkbox
            checked={selected}
            aria-label={`Select ${variant === "parallel" ? item.parallel || "Base" : item.player_name}`}
            onPointerDown={(e) => {
              shiftRef.current = e.shiftKey;
            }}
            onClick={(e) => {
              shiftRef.current = e.shiftKey;
            }}
            onCheckedChange={(checked) => onSelectChange(item.id, !!checked, shiftRef.current)}
            className="h-4 w-4"
          />
        </TableCell>
      )}
      {readOnly && <TableCell className="w-8 py-1 px-2" />}
      {variant === "parallel" && <TableCell className="w-6 py-1 px-2">{dragHandle}</TableCell>}

      {showYear && (
        <TableCell className="py-1 px-2">
          <span className="text-xs text-muted-foreground">{item.year ?? "—"}</span>
        </TableCell>
      )}

      {variant === "card" ? (
        <>
          <TableCell className="py-1 px-2">
            {renderField("card_number", item.card_number, "text-xs font-medium text-muted-foreground whitespace-nowrap")}
          </TableCell>
          <TableCell className="py-1 px-2">
            <div className="flex flex-col">
              {showNote ? (
                // The name yields first (it truncates; the note is capped and never shrinks)
                // so a long name can't wrap and grow the row.
                <div className="flex min-w-0 items-baseline">
                  {renderField("player_name", item.player_name, "min-w-0 truncate text-sm font-medium")}
                  <span
                    title={note}
                    className="ml-1.5 max-w-40 shrink-0 truncate text-xs text-muted-foreground"
                  >
                    {note}
                  </span>
                </div>
              ) : (
                renderField("player_name", item.player_name, "text-sm font-medium")
              )}
              {(item.team || canEdit) &&
                renderField("team", item.team || "—", "text-xs text-muted-foreground")}
            </div>
          </TableCell>
          {serialCell}
        </>
      ) : (
        <>
          <TableCell className="py-1 px-2">
            <span className="text-sm font-medium">{item.parallel || "Base"}</span>
          </TableCell>
          {serialCell}
        </>
      )}

      <TableCell className="py-1 px-2">
        {!readOnly && (
          <StatusButtons
            value={item.status}
            size="sm"
            onChange={(next) => onStatusChange(item.id, next)}
          />
        )}
      </TableCell>

      <TableCell className="py-1 px-2 text-right">
        {!readOnly && (
          <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <a
              href={imageSearchUrl(item, imageSearchContext)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Search images"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
            >
              <Image className="h-3.5 w-3.5" />
            </a>
            {isAdmin && onEdit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Edit card"
                onClick={() => onEdit(item)}
                className="h-7 w-7 p-0"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}
