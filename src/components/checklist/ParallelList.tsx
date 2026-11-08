import type { ReactNode } from "react";
import { GripVertical } from "lucide-react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ChecklistItem } from "@/lib/checklist";

interface ParallelListProps {
  items: ChecklistItem[];
  dragEnabled: boolean;
  readOnly: boolean;
  allSelected: boolean;
  onSelectAll(checked: boolean): void;
  onReorder(activeId: string, overId: string): void;
  renderRow(item: ChecklistItem, dragHandle?: ReactNode): ReactNode;
}

// Each row gets its own tbody so the sortable transform lands on a real element without
// ChecklistRow having to know about dnd-kit.
function SortableRow({ item, renderRow }: Pick<ParallelListProps, "renderRow"> & { item: ChecklistItem }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      aria-label={`Reorder ${item.parallel || "Base"}`}
      className="cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
      {...attributes}
      {...listeners}
    >
      <GripVertical className="h-3.5 w-3.5" />
    </button>
  );
  return (
    <tbody
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : undefined }}
    >
      {renderRow(item, handle)}
    </tbody>
  );
}

export function ParallelList({
  items,
  dragEnabled,
  readOnly,
  allSelected,
  onSelectAll,
  onReorder,
  renderRow,
}: ParallelListProps) {
  // Pointer only: keyboard sorting would hijack Space/Enter on the row's status buttons.
  const sensors = useSensors(useSensor(PointerSensor));

  const header = (
    <TableHeader>
      <TableRow className="bg-muted/30">
        <TableHead className="h-8 w-8 px-2">
          {!readOnly && (
            <Checkbox
              aria-label="Select all shown"
              checked={allSelected}
              onCheckedChange={(checked) => onSelectAll(!!checked)}
              className="h-4 w-4"
            />
          )}
        </TableHead>
        <TableHead className="h-8 w-6 px-2" />
        <TableHead className="h-8 px-2 text-xs">Parallel</TableHead>
        <TableHead className="h-8 w-28 px-2 text-xs">Serial</TableHead>
        <TableHead className="h-8 w-48 px-2 text-xs">Status</TableHead>
        <TableHead className="h-8 w-20 px-2" />
      </TableRow>
    </TableHeader>
  );

  if (!dragEnabled) {
    return (
      <Table>
        {header}
        <TableBody>{items.map((item) => renderRow(item))}</TableBody>
      </Table>
    );
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <Table>
          {header}
          {items.map((item) => (
            <SortableRow key={item.id} item={item} renderRow={renderRow} />
          ))}
        </Table>
      </SortableContext>
    </DndContext>
  );
}
