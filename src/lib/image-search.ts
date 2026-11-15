interface SearchableCard {
  year: number | null;
  player_name: string;
  parallel: string | null;
  card_number: string;
}

// Set-level words that make an image search land on this exact card rather than
// the same player in another product or year.
export function imageSearchContext(set: { year: number; brand: string; product_line: string }, year?: number | null) {
  return `${year ?? set.year} ${set.brand} ${set.product_line}`;
}

export function imageSearchUrl(item: SearchableCard, context?: string): string {
  const parts = [context || item.year, item.player_name, item.parallel, `#${item.card_number}`, "baseball card"];
  const query = parts.filter(Boolean).join(" ");
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
}
