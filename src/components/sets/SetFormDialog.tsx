import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/contexts/AuthContext";
import { addSetToMySets } from "@/data/user-sets";
import { createLibrarySet, setFormDefaults, updateLibrarySet } from "@/data/library-sets";
import { toast } from "sonner";
import { setFormSchema, type SetFormValues } from "@/lib/schemas";
import type { Tables } from "@/integrations/supabase/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { SetDetailsFields } from "./SetDetailsFields";

type SetRow = Tables<"library_sets">;

interface SetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  set?: SetRow | null;
  onSuccess: () => void;
}

export function SetFormDialog({ open, onOpenChange, set, onSuccess }: SetFormDialogProps) {
  const { user } = useAuth();
  const isEditing = !!set;

  const form = useForm<SetFormValues>({
    resolver: zodResolver(setFormSchema),
    defaultValues: setFormDefaults(),
  });

  useEffect(() => {
    form.reset(setFormDefaults(set));
  }, [form, set, open]);

  async function onSubmit(values: SetFormValues) {
    if (!user) return;

    if (isEditing) {
      const { error } = await updateLibrarySet(set!.id, values);

      if (error) {
        toast.error("Failed to update set: " + error.message);
        return;
      }
      toast.success("Set updated");
    } else {
      const { id, error } = await createLibrarySet(values);

      if (error || !id) {
        toast.error("Failed to create set: " + (error?.message || "Unknown error"));
        return;
      }
      const { error: addError } = await addSetToMySets(user.id, id);
      if (addError) {
        toast.error("Set created, but adding it to My Sets failed: " + addError.message);
      } else {
        toast.success("Set created");
      }
    }

    onOpenChange(false);
    onSuccess();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Set" : "New Set"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <SetDetailsFields form={form} setId={set?.id} />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">{isEditing ? "Save" : "Create"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
