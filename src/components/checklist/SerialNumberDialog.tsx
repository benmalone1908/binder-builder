import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SerialNumberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parallel: string | null;
  printRun: string | null;
  // The caller persists, so the checklist and My Sets stay in step with the write.
  onSave: (serial: string | null) => Promise<boolean>;
  onSkip: () => Promise<boolean>;
}

export function SerialNumberDialog({
  open,
  onOpenChange,
  parallel,
  printRun,
  onSave,
  onSkip,
}: SerialNumberDialogProps) {
  const [serialNumber, setSerialNumber] = useState("");

  useEffect(() => {
    if (!open) {
      setSerialNumber("");
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await onSave(serialNumber.trim() || null)) onOpenChange(false);
  }

  async function handleSkip() {
    if (await onSkip()) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {parallel || "Card"} {printRun && `/${printRun}`}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="serial">Which serial number did you get?</Label>
            <div className="flex gap-2 items-center">
              <Input
                id="serial"
                type="text"
                placeholder="e.g., 17"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="flex-1"
                autoFocus
              />
              <span className="text-muted-foreground">/{printRun}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={handleSkip}>
              Skip
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
