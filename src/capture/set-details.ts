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

interface ProductParts {
  year: number;
  brand: string;
  product_line: string;
}

function splitProduct(productName: string, brands: string[]): ProductParts {
  const trimmed = productName.trim();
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
  return { year, brand, product_line: rest.slice(brand.length).trim() };
}

export function detailsFromSetName(setName: string, sport: Sport | null, brands: string[]): SetDetails {
  const name = setName.trim();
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
    name: productName.trim(),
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
  return {
    name: `${productName.trim()}${INSERT_SEPARATOR}${entry.name}`,
    sport: sport ?? "baseball",
    ...splitProduct(productName, brands),
    set_type: "insert",
    insert_set_name: entry.parent ?? entry.name,
  };
}
