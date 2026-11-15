import { useCallback } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useMySets } from "@/contexts/MySetsContext";
import { setCardStatus } from "@/data/card-status";
import { STATUS_LABELS, type CardStatus } from "@/lib/status";

// Marks one card from outside its checklist (search results, the mail list) and keeps
// My Sets in step, with the same Undo a checklist row offers.
export function useQuickStatus() {
  const { user } = useAuth();
  const { statusMap, applyStatus } = useMySets();

  return useCallback(
    async (itemId: string, next: CardStatus): Promise<boolean> => {
      if (!user) return false;
      const before = statusMap.get(itemId);
      const previous = before?.status ?? "need";
      if (previous === next) return true;
      // A serial belongs to a card in hand; it must not linger once the card is no longer Have.
      const serial = previous === "owned" ? null : undefined;

      const { error } = await setCardStatus(user.id, itemId, next, serial);
      if (error) {
        toast.error("Failed to update status");
        return false;
      }
      applyStatus([itemId], next, serial);

      toast(`Marked ${STATUS_LABELS[next]}`, {
        action: {
          label: "Undo",
          onClick: async () => {
            const restoredSerial = before?.serial_owned ?? null;
            const undo = await setCardStatus(user.id, itemId, previous, restoredSerial);
            if (undo.error) {
              toast.error("Failed to undo");
              return;
            }
            applyStatus([itemId], previous, restoredSerial);
          },
        },
      });
      return true;
    },
    [user, statusMap, applyStatus],
  );
}
