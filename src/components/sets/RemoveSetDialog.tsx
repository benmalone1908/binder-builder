import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { removeSetFromMySets } from "@/data/user-sets";
import type { MySet } from "@/lib/types";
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

interface RemoveSetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  set: MySet | null;
  onRemoved: (setId: string) => void;
}

export function RemoveSetDialog({ open, onOpenChange, set, onRemoved }: RemoveSetDialogProps) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);

  async function handleRemove() {
    if (!set || !user) return;
    setBusy(true);
    const { error } = await removeSetFromMySets(user.id, set.id);
    setBusy(false);
    if (error) {
      toast.error("Couldn't remove set: " + error.message);
      return;
    }
    toast.success(`Removed "${set.name}" from your sets`);
    onOpenChange(false);
    onRemoved(set.id);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove from my sets</AlertDialogTitle>
          <AlertDialogDescription>
            Remove "{set?.name}" from your sets? Your Have and Pending marks for its cards are
            cleared. The set stays in the library.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            // Keep the dialog open until the write finishes so failures stay visible.
            onClick={(e) => {
              e.preventDefault();
              void handleRemove();
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
