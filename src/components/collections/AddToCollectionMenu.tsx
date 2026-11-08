import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { addSetToCollection, removeSetFromCollection } from "@/data/collections";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";

interface AddToCollectionMenuProps {
  setId: string;
  // The dialog lives outside the menu, which unmounts when it closes.
  onNewCollection?: () => void;
}

export function AddToCollectionMenu({ setId, onNewCollection }: AddToCollectionMenuProps) {
  const { user } = useAuth();
  const { collections, joins, applyJoins } = useMySets();
  const [saving, setSaving] = useState(false);
  const memberOf = new Set(joins.filter((j) => j.library_set_id === setId).map((j) => j.user_collection_id));

  async function toggle(collectionId: string, checked: boolean) {
    if (!user || saving) return;
    setSaving(true);
    const { error } = checked
      ? await addSetToCollection(setId, collectionId)
      : await removeSetFromCollection(setId, collectionId);
    setSaving(false);
    if (error) {
      toast.error("Couldn't update collections: " + error.message);
      return;
    }
    // Patched locally: a full reload takes seconds, and later toggles must see this one.
    applyJoins((prev) => {
      const rest = prev.filter((j) => !(j.library_set_id === setId && j.user_collection_id === collectionId));
      return checked ? [...rest, { library_set_id: setId, user_collection_id: collectionId }] : rest;
    });
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>Add to collection</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {collections.map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={memberOf.has(c.id)}
            disabled={saving}
            // Keep the menu open so several collections can be toggled in a row.
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(checked) => void toggle(c.id, checked === true)}
          >
            {c.name}
          </DropdownMenuCheckboxItem>
        ))}
        {collections.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={() => onNewCollection?.()}>New collection…</DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
