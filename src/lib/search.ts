import { setDisplayName } from "@/lib/set-display";
import { compareCardNumbers } from "@/lib/checklist";
import type { CardStatus } from "@/lib/status";
import type { LiteItem, MySet, UserStatus } from "@/lib/types";

export interface CardHit {
  item: LiteItem;
  set: MySet;
  status: CardStatus;
}

// Rainbow rows share a card number and player, and multi-year rows a set, so parallel and year tell them apart.
export function cardLabel(item: LiteItem, set: MySet): string {
  const parallel = item.parallel ? ` · ${item.parallel}` : "";
  return `#${item.card_number} ${item.player_name}${parallel} · ${setDisplayName(set, item.year ?? set.year)}`;
}

function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function matchesAll(tokens: string[], fields: (string | null | undefined)[]): boolean {
  const haystack = fields.filter(Boolean).join("\n").toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function searchCards(
  items: LiteItem[],
  setsById: Map<string, MySet>,
  statusMap: Map<string, UserStatus>,
  query: string,
  limit = 8,
): CardHit[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const ranked: { hit: CardHit; tier: number }[] = [];
  for (const item of items) {
    const set = setsById.get(item.library_set_id);
    if (!set) continue;
    const matches = matchesAll(tokens, [
      item.card_number,
      item.player_name,
      item.team,
      item.parallel,
      set.name,
      set.brand,
      set.product_line,
      set.insert_set_name,
      String(set.year),
      // A multi-year card's own year, so "skenes 2026" finds it inside a set filed under another year.
      item.year === null ? null : String(item.year),
    ]);
    if (!matches) continue;

    const number = item.card_number.toLowerCase();
    const player = item.player_name.toLowerCase();
    const tier = tokens.some((t) => t === number) ? 0 : tokens.some((t) => player.startsWith(t)) ? 1 : 2;
    ranked.push({
      tier,
      hit: { item, set, status: statusMap.get(item.id)?.status ?? "need" },
    });
  }

  ranked.sort(
    (a, b) =>
      a.tier - b.tier ||
      (b.hit.item.year ?? b.hit.set.year) - (a.hit.item.year ?? a.hit.set.year) ||
      compareCardNumbers(a.hit.item.card_number, b.hit.item.card_number),
  );
  return ranked.slice(0, limit).map((r) => r.hit);
}

export function searchSets(sets: MySet[], query: string, limit = 5): MySet[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  return sets
    .filter((s) =>
      matchesAll(tokens, [s.name, s.brand, s.product_line, s.insert_set_name, String(s.year)]),
    )
    .sort((a, b) => b.year - a.year || a.name.localeCompare(b.name))
    .slice(0, limit);
}
