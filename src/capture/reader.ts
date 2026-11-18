import type { Sport } from "@/lib/sports";
import type { CaptureCell, CapturePages, PageCapture } from "./types";

// Pure readers: they turn what the button captured into a checklist or a product's related
// sets. Rows are read by what their links point at, which survives the page's many empty
// spacer cells and rows with no person, such as team cards.
export type PageKind = "checklist" | "product" | "unknown";

const CARD_LINK = /\/ViewCard\./i;
const PERSON_LINK = /\/Person\./i;
const TEAM_LINK = /\/Team\./i;
const SET_LINK = /\/Checklist\./i;

const hasLink = (cell: CaptureCell, kind: RegExp) => cell.l.some((l) => kind.test(l.h));

export function classifyPage(page: PageCapture): PageKind {
  if (page.tables[0]?.rows.some((row) => row.some((cell) => hasLink(cell, CARD_LINK)))) return "checklist";
  if (page.tables.some((table) => table.rows.some((row) => row.some((cell) => hasLink(cell, SET_LINK))))) {
    return "product";
  }
  return "unknown";
}

// Where a capture came from, in words for the admin; the address was sent by another site, so a
// malformed one must not throw.
export function sourceHost(address: string): string {
  try {
    return new URL(address).host || "an unreadable address";
  } catch {
    return "an unreadable address";
  }
}

export interface CapturedCard {
  card_number: string;
  player_name: string;
  team: string | null;
  notes: string | null;
  // A second version of a card already on the checklist (a "b" card, a photo variation).
  // The source leaves these out of a set's stated card total.
  variation: boolean;
}

export interface CapturedChecklist {
  setName: string;
  sport: Sport | null;
  sourceRef: string | null;
  expectedTotal: number | null;
  cards: CapturedCard[];
  pages: CapturePages;
}

const unique = (values: string[]) => [...new Set(values)];

const FLAG = /^[A-Z]{2,4}$/;

// With no person link the cell is a title, often with players in parentheses, and the flags
// come at the end: "<Title> (<Player>) VC, UER UER: <description>". Reading flags from the
// end only keeps all-caps words inside the title ("MVP Duo") in the name.
function splitTitle(text: string): { name: string; notesText: string } {
  const tokens = text.replace(/\b([A-Z]{2,4})\1:/g, "$1 $1:").split(/\s+/).filter(Boolean);
  const descAt = tokens.findIndex((t) => /^[A-Z]{2,4}:/.test(t));
  const head = descAt === -1 ? tokens : tokens.slice(0, descAt);
  const description = descAt === -1 ? [] : tokens.slice(descAt);

  let cut = head.length;
  while (cut > 0 && FLAG.test(head[cut - 1].replace(/,$/, ""))) cut--;
  if (cut === 0) return { name: text, notesText: "" };
  return { name: head.slice(0, cut).join(" "), notesText: [...head.slice(cut), ...description].join(" ") };
}

function readRow(row: CaptureCell[]): CapturedCard | null {
  const numberAt = row.findIndex((cell) => hasLink(cell, CARD_LINK));
  if (numberAt === -1) return null;
  const number = row[numberAt].l.find((l) => CARD_LINK.test(l.h))!.t;

  const subjectCell = row.slice(numberAt + 1).find((cell) => cell.t !== "" && !hasLink(cell, TEAM_LINK));
  const linkTexts = (kind: RegExp) => unique(row.flatMap((cell) => cell.l.filter((l) => kind.test(l.h)).map((l) => l.t)));
  const people = linkTexts(PERSON_LINK);
  const teams = linkTexts(TEAM_LINK);

  const subjectText = subjectCell?.t ?? "";
  let name = people.join(" / ");
  let notesText = subjectText;
  if (people.length === 0) ({ name, notesText } = splitTitle(subjectText));
  if (!name) return null;

  const { notes, variation } = readNotes(notesText, people);
  return { card_number: number, player_name: name, team: teams.length > 0 ? teams.join(" / ") : null, notes, variation };
}


// What follows the names is a run of short flags (RC, SP, VAR) and sometimes a sentence
// describing a variation, which repeats its flag: "VAR VAR: Traded variation".
function readNotes(subjectText: string, people: string[]): { notes: string | null; variation: boolean } {
  let rest = subjectText;
  for (const person of people) rest = rest.replace(person, " ");
  // Captures taken before line breaks were kept apart have the flag glued to its description.
  rest = rest.replace(/\b([A-Z]{2,4})\1:/g, "$1 $1:");
  const words = rest.replace(/[\s/,&]+/g, " ").trim().split(" ").filter(Boolean);

  const flags: string[] = [];
  while (words.length > 0 && FLAG.test(words[0])) flags.push(words.shift()!);
  const description = words.join(" ");
  // The description names its own flag, so the bare one in front of it is a repeat.
  const shown = flags.filter((flag) => !description.startsWith(`${flag}:`));

  const notes = [shown.join(", "), description].filter(Boolean).join(" · ");
  return { notes: notes || null, variation: flags.includes("VAR") || /^VAR:/.test(description) };
}

const TITLE = /^(.*?)\s+(Baseball|Basketball|Football|Hockey|Soccer|Golf)\b/i;

function readTitle(title: string): { name: string | null; sport: Sport | null } {
  const m = TITLE.exec(title);
  return m ? { name: m[1], sport: m[2].toLowerCase() as Sport } : { name: null, sport: null };
}

const sourceRefOf = (address: string) => /\/sid\/(\d+)/i.exec(address)?.[1] ?? null;

export function readChecklist(page: PageCapture): CapturedChecklist {
  const rows = page.tables[0]?.rows ?? [];
  const title = readTitle(page.title);
  const total = /Total Cards:\s*([\d,]+)/i.exec(page.bodyText);
  return {
    setName: title.name ?? page.headings[0] ?? page.title,
    sport: title.sport,
    sourceRef: sourceRefOf(page.url),
    expectedTotal: total ? parseInt(total[1].replace(/,/g, ""), 10) : null,
    cards: rows.map(readRow).filter((card): card is CapturedCard => card !== null),
    pages: page.pages,
  };
}

// A card's identity: the database treats the same number and player as one card, so counting
// and saving must agree on it.
export const cardKey = (c: CapturedCard) =>
  `${c.card_number.trim().toLowerCase()}\u0000${c.player_name.trim().toLowerCase()}`;

export interface CaptureStatus {
  listed: number;
  // Rows beyond the first of each card, which the database would quietly drop.
  duplicates: number;
  variations: number;
  expected: number | null;
  short: number;
  failedPages: number[];
  // No stated total, so nothing says the capture is whole.
  unchecked: boolean;
  complete: boolean;
  canSave: boolean;
}

export function captureStatus(checklist: CapturedChecklist): CaptureStatus {
  const nonVariations = checklist.cards.filter((c) => !c.variation);
  const listed = new Set(nonVariations.map(cardKey)).size;
  const duplicates = nonVariations.length - listed;
  const variations = checklist.cards.length - nonVariations.length;
  const expected = checklist.expectedTotal;
  const failedPages = checklist.pages.failed;
  // A page the button never reported on is as bad as one it reported failing.
  const allRead = failedPages.length === 0 && checklist.pages.read >= checklist.pages.total;
  const short = expected === null ? 0 : Math.max(0, expected - listed);
  return {
    listed,
    duplicates,
    variations,
    expected,
    short,
    failedPages,
    unchecked: expected === null,
    complete: expected !== null && listed === expected && allRead,
    canSave: listed > 0 && short === 0 && allRead,
  };
}

export function cardsToSave(
  checklist: CapturedChecklist,
  includeVariations: boolean,
): { cards: CapturedCard[]; leftOut: number } {
  const seen = new Set<string>();
  const seenBase = new Set<string>();
  const cards: CapturedCard[] = [];
  let leftOut = 0;
  for (const c of checklist.cards) {
    const key = cardKey(c);
    if (c.variation) {
      if (!includeVariations) continue;
      // Only a variation can be dropped for sharing a card's identity; the original is always kept, so it never loses to a later duplicate.
      if (seen.has(key)) {
        leftOut++;
        continue;
      }
    } else if (seenBase.has(key)) {
      // A repeated row of the same card; the first one is enough.
      continue;
    } else {
      seenBase.add(key);
    }
    seen.add(key);
    cards.push(c);
  }
  return { cards, leftOut };
}

export type EntryGroup = "insert" | "insert_parallel" | "base_parallel" | "auto_relic" | "promo" | "other";

export interface ProductEntry {
  name: string;
  description: string;
  url: string;
  sourceRef: string | null;
  group: EntryGroup;
  parent: string | null;
}

export interface CapturedProduct {
  productName: string;
  sport: Sport | null;
  base: { name: string; url: string; sourceRef: string | null };
  entries: ProductEntry[];
}

export const AUTO_RELIC_WORDS: readonly string[] = [
  "autograph",
  "autographs",
  "auto",
  "autos",
  "signature",
  "signatures",
  "signed",
  "relic",
  "relics",
  "patch",
  "patches",
  "memorabilia",
  "material",
  "stitches",
  "jersey",
  "bat",
  "booklet",
  "cut",
  "medallion",
  "coin",
  "redemption",
  "redemptions",
];

const AUTO_RELIC = new RegExp(`\\b(?:${AUTO_RELIC_WORDS.join("|")})\\b`, "i");

type Section = "Insert" | "Parallel" | "Promo" | "Other";

// The page labels each table with a heading like "Parallel Sets (61)" but the capture keeps
// only the text, so a table is matched to its label by how many rows it has.
function sectionLabels(bodyText: string): Array<{ label: Section; count: number }> {
  const labels: Array<{ label: Section; count: number }> = [];
  for (const m of bodyText.matchAll(/(\w+) Sets \((\d+)\)/g)) {
    if (m[1] === "Insert" || m[1] === "Parallel" || m[1] === "Promo") labels.push({ label: m[1], count: Number(m[2]) });
  }
  return labels;
}

interface RawEntry {
  name: string;
  description: string;
  url: string;
  sourceRef: string | null;
}

export function readProduct(page: PageCapture): CapturedProduct {
  const title = readTitle(page.title);
  const productName = title.name ?? page.headings[0] ?? page.title;
  const baseUrl = page.url.replace("/Inserts.", "/Checklist.");

  const labels = sectionLabels(page.bodyText);
  const hasMarkers = labels.length > 0;
  const sections: Array<{ label: Section; entries: RawEntry[] }> = [];
  for (const table of page.tables) {
    const entries: RawEntry[] = [];
    for (const row of table.rows) {
      const cell = row.find((c) => hasLink(c, SET_LINK));
      const link = cell?.l.find((l) => SET_LINK.test(l.h));
      if (!cell || !link) continue;
      const after = cell.t.startsWith(link.t) ? cell.t.slice(link.t.length) : cell.t.replace(link.t, "");
      const url = new URL(link.h, page.url).href;
      entries.push({ name: link.t, description: after.trim(), url, sourceRef: sourceRefOf(link.h) });
    }
    if (entries.length === 0) continue;
    const at = labels.findIndex((l) => l.count === entries.length);
    // With no markers on the page every table is read as inserts; with markers, a table that
    // matches none of them is unknown and stays out of the default selection.
    const label: Section = at !== -1 ? labels.splice(at, 1)[0].label : hasMarkers ? "Other" : "Insert";
    sections.push({ label, entries });
  }

  const insertNames = sections.filter((s) => s.label === "Insert").flatMap((s) => s.entries.map((e) => e.name));
  const entries: ProductEntry[] = sections.flatMap(({ label, entries: raw }) =>
    raw.map((e): ProductEntry => {
      const entry = { ...e, parent: null };
      if (label === "Parallel") return { ...entry, group: "base_parallel" };
      if (label === "Promo") return { ...entry, group: "promo" };
      if (label === "Other") return { ...entry, group: "other" };
      if (AUTO_RELIC.test(e.name)) return { ...entry, group: "auto_relic" };
      const parent = insertNames
        .filter((n) => n !== e.name && e.name.startsWith(`${n} `))
        .sort((a, b) => b.length - a.length)[0];
      return parent ? { ...entry, group: "insert_parallel", parent } : { ...entry, group: "insert" };
    }),
  );

  return {
    productName,
    sport: title.sport,
    base: { name: productName, url: baseUrl, sourceRef: sourceRefOf(page.url) },
    entries,
  };
}
