import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { setSetCollections } from "@/data/collections";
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
  const { collections, joins, reload } = useMySets();
  const memberOf = new Set(joins.filter((j) => j.library_set_id === setId).map((j) => j.user_collection_id));

  async function toggle(collectionId: string, checked: boolean) {
    if (!user) return;
    const next = new Set(memberOf);
    if (checked) next.add(collectionId);
    else next.delete(collectionId);
    const { error } = await setSetCollections(user.id, setId, [...next]);
    if (error) {
      toast.error("Couldn't update collections: " + error.message);
      return;
    }
    await reload();
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>Add to collection</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {collections.map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={memberOf.has(c.id)}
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
