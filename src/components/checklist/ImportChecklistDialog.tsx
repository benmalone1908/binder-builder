import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SetType } from "@/lib/set-types";
import { ImportChecklistPanel } from "./ImportChecklistPanel";

interface ImportChecklistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setId: string;
  setType?: string;
  isMultiYear?: boolean;
  onSuccess: () => void;
}

// Closing unmounts the dialog content, so the panel starts fresh on every open.
export function ImportChecklistDialog({
  open,
  onOpenChange,
  setId,
  setType,
  isMultiYear,
  onSuccess,
}: ImportChecklistDialogProps) {
  const isRainbow = setType === "rainbow";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] flex flex-col" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {isRainbow ? "Import Rainbow Parallels" : "Import Checklist"}
          </DialogTitle>
        </DialogHeader>

        <ImportChecklistPanel
          setId={setId}
          setType={(setType ?? "base") as SetType}
          isMultiYear={isMultiYear ?? false}
          onImported={() => {
            onOpenChange(false);
            onSuccess();
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
