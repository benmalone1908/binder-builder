import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { addSetToMySets } from "@/data/user-sets";
import { createLibrarySet, setFormDefaults, updateLibrarySet } from "@/data/library-sets";
import { setFormSchema, type SetFormValues } from "@/lib/schemas";
import type { SetType } from "@/lib/set-types";
import type { Tables } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { SetDetailsFields } from "@/components/sets/SetDetailsFields";
import { ImportChecklistPanel } from "@/components/checklist/ImportChecklistPanel";

interface SetWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  set?: Tables<"library_sets"> | null;
  onDone: (setId: string) => void;
}

interface CreatedSet {
  id: string;
  setType: SetType;
}

function StepIndicator({ step }: { step: 1 | 2 }) {
  const item = (n: 1 | 2, label: string) => (
    <span className={cn(step === n ? "font-medium text-foreground" : "text-muted-foreground")}>
      {n} {label}
    </span>
  );
  return (
    <p className="flex items-center gap-1.5 text-xs" aria-label={`Step ${step} of 2`}>
      {item(1, "Details")}
      <span className="text-muted-foreground" aria-hidden>
        ·
      </span>
      {item(2, "Checklist")}
    </p>
  );
}

export function SetWizard({ open, onOpenChange, set, onDone }: SetWizardProps) {
  const { user } = useAuth();
  const { reload: reloadMySets } = useMySets();
  const isEditing = !!set;
  const [created, setCreated] = useState<CreatedSet | null>(null);
  const [importedCount, setImportedCount] = useState(0);

  const form = useForm<SetFormValues>({
    resolver: zodResolver(setFormSchema),
    defaultValues: setFormDefaults(set),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(setFormDefaults(set));
    setCreated(null);
    setImportedCount(0);
  }, [form, set, open]);

  function finish(setId: string) {
    // A new set was added to the admin's My Sets, and an edit may rename one already there.
    void reloadMySets();
    onOpenChange(false);
    onDone(setId);
  }

  // Once step 1 has written the set, any way of closing still reports it so the caller can refresh.
  function handleOpenChange(next: boolean) {
    if (!next && created) {
      finish(created.id);
      return;
    }
    onOpenChange(next);
  }

  async function onSubmit(values: SetFormValues) {
    if (!user) return;

    if (isEditing) {
      const { error } = await updateLibrarySet(set!.id, values);
      if (error) {
        toast.error("Failed to update set: " + error.message);
        return;
      }
      toast.success("Set updated");
      finish(set!.id);
      return;
    }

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
    setCreated({ id, setType: values.set_type });
  }

  const step: 1 | 2 = created ? 2 : 1;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          "max-h-[90vh]",
          step === 1 ? "sm:max-w-md overflow-y-auto" : "sm:max-w-2xl flex flex-col",
        )}
      >
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Set" : "New Set"}</DialogTitle>
          {!isEditing && <StepIndicator step={step} />}
        </DialogHeader>

        {step === 1 && (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <SetDetailsFields form={form} setId={set?.id} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {isEditing ? "Save" : "Continue"}
                </Button>
              </div>
            </form>
          </Form>
        )}

        {step === 2 && created && (
          <>
            {importedCount > 0 && (
              <p className="text-sm text-muted-foreground">
                {importedCount} added so far. Paste more, or finish with Done.
              </p>
            )}
            <ImportChecklistPanel
              setId={created.id}
              setType={created.setType}
              onImported={(count) => setImportedCount((n) => n + count)}
            />
            <div className="flex justify-end gap-2 border-t pt-4">
              <Button variant="outline" onClick={() => finish(created.id)}>
                Skip for now
              </Button>
              <Button onClick={() => finish(created.id)}>Done</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
