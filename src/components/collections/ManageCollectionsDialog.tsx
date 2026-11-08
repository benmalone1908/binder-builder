import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { createCollection, deleteCollection, renameCollection } from "@/data/collections";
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
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface ManageCollectionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ManageCollectionsDialog({ open, onOpenChange }: ManageCollectionsDialogProps) {
  const { user } = useAuth();
  const { collections, reload } = useMySets();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(write: () => Promise<{ error: Error | null }>, success: string, onDone?: () => void) {
    setBusy(true);
    const { error } = await write();
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(success);
    onDone?.();
    await reload();
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || !user) return;
    void run(() => createCollection(user.id, name), "Collection created", () => setNewName(""));
  }

  function handleRename(e: React.FormEvent) {
    e.preventDefault();
    const name = editName.trim();
    if (!name || !editingId) return;
    void run(() => renameCollection(editingId, name), "Collection renamed", () => setEditingId(null));
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manage collections</DialogTitle>
          </DialogHeader>

          {collections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No collections yet.</p>
          ) : (
            <ul className="space-y-1">
              {collections.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  {editingId === c.id ? (
                    <form onSubmit={handleRename} className="flex flex-1 items-center gap-2">
                      <Input
                        aria-label="Collection name"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-8"
                        autoFocus
                      />
                      <Button type="submit" size="sm" disabled={busy}>
                        Save
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        title="Click to rename"
                        onClick={() => {
                          setEditingId(c.id);
                          setEditName(c.name);
                        }}
                        className="flex-1 truncate rounded px-2 py-1 text-left text-sm hover:bg-muted"
                      >
                        {c.name}
                      </button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${c.name}`}
                        onClick={() => setDeleting({ id: c.id, name: c.name })}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleCreate} className="flex gap-2">
            <Input
              aria-label="New collection"
              placeholder="New collection"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-8"
            />
            <Button type="submit" size="sm" disabled={busy || !newName.trim()}>
              Create
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete collection?</AlertDialogTitle>
            <AlertDialogDescription>
              Sets stay in your collection; only the grouping goes away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = deleting;
                setDeleting(null);
                if (target) void run(() => deleteCollection(target.id), `Deleted "${target.name}"`);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
