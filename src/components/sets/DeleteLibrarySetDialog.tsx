import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DeleteLibrarySetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  set: Tables<"library_sets"> | null;
  onDeleted: (setId: string) => void;
}

export function DeleteLibrarySetDialog({ open, onOpenChange, set, onDeleted }: DeleteLibrarySetDialogProps) {
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    if (!set) return;
    setBusy(true);
    const { error } = await supabase.from("library_sets").delete().eq("id", set.id);
    setBusy(false);
    if (error) {
      toast.error("Failed to delete set: " + error.message);
      return;
    }
    toast.success(`"${set.name}" deleted from the library`);
    onOpenChange(false);
    onDeleted(set.id);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{set?.name}" from library</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the set and its checklist for every user. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            // Keep the dialog open until the delete finishes so failures stay visible.
            onClick={(e) => {
              e.preventDefault();
              void handleDelete();
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
