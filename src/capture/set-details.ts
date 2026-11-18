import type { Sport } from "@/lib/sports";
import type { ProductEntry } from "@/capture/reader";

export interface SetDetails {
  name: string;
  year: number;
  sport: Sport;
  brand: string;
  product_line: string;
  set_type: "base" | "insert";
  insert_set_name: string | null;
}

const INSERT_SEPARATOR = " - ";
// A season such as "2025-26" belongs to the year it starts in.
const LEADING_YEAR = /^(\d{4})(?:-\d{2,4})?(?=\s|$)\s*/;

// A stray or doubled space must not change a set's identity or hide a brand.
const tidy = (text: string): string => text.replace(/\s+/g, " ").trim();

const DEFAULT_PRODUCT_LINE = "Flagship";

interface ProductParts {
  year: number;
  brand: string;
  product_line: string;
}

function splitProduct(productName: string, brands: string[]): ProductParts {
  const trimmed = tidy(productName);
  const yearMatch = LEADING_YEAR.exec(trimmed);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
  const rest = yearMatch ? trimmed.slice(yearMatch[0].length) : trimmed;
  const lowerRest = rest.toLowerCase();

  // Longest first so "Topps Chrome" wins over "Topps".
  const brand = [...brands]
    .sort((a, b) => b.length - a.length)
    .find((b) => {
      if (!b || !lowerRest.startsWith(b.toLowerCase())) return false;
      const next = rest.charAt(b.length);
      return next === "" || /\s/.test(next);
    });

  if (!brand) return { year, brand: "", product_line: rest.trim() };
  // A bare "<year> <brand>" is the brand's main release; the library requires a product line.
  return { year, brand, product_line: rest.slice(brand.length).trim() || DEFAULT_PRODUCT_LINE };
}

export function detailsFromSetName(setName: string, sport: Sport | null, brands: string[]): SetDetails {
  const name = tidy(setName);
  const at = name.indexOf(INSERT_SEPARATOR);
  const product = at === -1 ? name : name.slice(0, at);
  const insert = at === -1 ? "" : name.slice(at + INSERT_SEPARATOR.length).trim();
  return {
    name,
    sport: sport ?? "baseball",
    ...splitProduct(product, brands),
    set_type: insert ? "insert" : "base",
    insert_set_name: insert || null,
  };
}

export function detailsForBase(productName: string, sport: Sport | null, brands: string[]): SetDetails {
  return {
    name: tidy(productName),
    sport: sport ?? "baseball",
    ...splitProduct(productName, brands),
    set_type: "base",
    insert_set_name: null,
  };
}

export function detailsForEntry(
  productName: string,
  sport: Sport | null,
  entry: ProductEntry,
  brands: string[],
): SetDetails {
  const product = tidy(productName);
  const entryName = tidy(entry.name);
  return {
    name: `${product}${INSERT_SEPARATOR}${entryName}`,
    sport: sport ?? "baseball",
    ...splitProduct(product, brands),
    set_type: "insert",
    // An "other" entry has no parent, so like any entry with none it is an insert named for itself.
    // A parallel stays under its parent insert so the family groups together. The library matches
    // a captured set by its source number before comparing these fields, so reading the same
    // parallel from its own page (which names it directly) does not create a duplicate.
    insert_set_name: entry.parent ? tidy(entry.parent) : entryName,
  };
}
