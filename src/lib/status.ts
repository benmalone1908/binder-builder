export type CardStatus = "need" | "pending" | "owned";
export type StatusFilter = CardStatus | "all";

export const CARD_STATUSES: readonly CardStatus[] = ["need", "pending", "owned"];
export const STATUS_FILTERS: readonly StatusFilter[] = [...CARD_STATUSES, "all"];

// The DB value stays "owned"; the user-facing word is "Have" everywhere.
export const STATUS_LABELS: Record<CardStatus, string> = {
  need: "Need",
  pending: "Pending",
  owned: "Have",
};

export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  ...STATUS_LABELS,
  all: "All",
};

const IDLE = "bg-background text-muted-foreground border-border hover:bg-muted";

export const STATUS_CLASSES: Record<CardStatus, { active: string; idle: string }> = {
  need: { active: "bg-muted text-foreground border-border", idle: IDLE },
  pending: { active: "bg-amber-100 text-amber-900 border-amber-300", idle: IDLE },
  owned: { active: "bg-accent text-accent-foreground border-accent", idle: IDLE },
};

export function statusLabel(s: CardStatus): string {
  return STATUS_LABELS[s];
}
