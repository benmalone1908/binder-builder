import type { CaptureCell, CapturePages, CaptureTable, PageCapture } from "./types";

// Builders for pages shaped like the real source: spacer cells, image cells, and number,
// person and team as links. All content is invented.
export const SOURCE = "https://source.example";

const spacer = (): CaptureCell => ({ t: "", l: [], i: 0 });
const image = (): CaptureCell => ({ t: "", l: [], i: 1 });
const linked = (t: string, h: string): CaptureCell => ({ t, l: [{ t, h }], i: 0 });

export interface RowSpec {
  number: string;
  // Link text of each person; empty for a team card.
  people?: string[];
  // What the subject cell reads after the names (flags, descriptions) or, with no people, its whole text.
  after?: string;
  teams?: string[];
}

export function cardRow(spec: RowSpec): CaptureCell[] {
  const people = spec.people ?? [];
  const subject: CaptureCell = {
    t: [people.join(" / "), spec.after].filter(Boolean).join(" "),
    l: people.map((p) => ({ t: p, h: `/Person.cfm/pid/1/${p.replace(/ /g, "-")}` })),
    i: 0,
  };
  const teams = spec.teams ?? [];
  const teamCell: CaptureCell = {
    t: teams.join(" / "),
    l: teams.map((t) => ({ t, h: `/Team.cfm/tid/1/${t.replace(/ /g, "-")}` })),
    i: 0,
  };
  return [
    image(),
    image(),
    spacer(),
    linked(spec.number, `/ViewCard.cfm/sid/1/cid/9/${spec.number}?PageIndex=1`),
    spacer(),
    subject,
    spacer(),
    teamCell,
  ];
}

export interface ChecklistPageSpec {
  title?: string;
  url?: string;
  // Defaults to the number of rows; null leaves the "Total Cards:" text out.
  total?: number | null;
  rows: CaptureCell[][];
  pages?: CapturePages;
}

export function checklistPage(spec: ChecklistPageSpec): PageCapture {
  const total = spec.total === undefined ? spec.rows.length : spec.total;
  return {
    url: spec.url ?? `${SOURCE}/Checklist.cfm/sid/501234/2031-Sample-Series-One`,
    title: spec.title ?? "2031 Sample Series One Baseball Checklist | Sample Database",
    headings: ["2031 Sample Series One"],
    bodyText: `Home Sets ${total === null ? "" : `Total Cards: ${total.toLocaleString("en-US")}`} Page 1 of 1`,
    tables: [
      { leafRows: spec.rows.length, rows: spec.rows },
      { leafRows: 1, rows: [[linked("Home", "/home")]] },
    ],
    pages: spec.pages ?? { param: "PageIndex", total: 1, read: 1, failed: [] },
  };
}

export interface SetLink {
  name: string;
  description?: string;
  // Defaults to a number derived from the name.
  sid?: string;
}

export function setRow(link: SetLink): CaptureCell[] {
  const sid = link.sid ?? String(100000 + link.name.length);
  const slug = link.name.replace(/ /g, "-");
  return [
    image(),
    spacer(),
    {
      t: [link.name, link.description].filter(Boolean).join(" "),
      l: [{ t: link.name, h: `/Checklist.cfm/sid/${sid}/2031-Sample-Series-One-${slug}` }],
      i: 0,
    },
  ];
}

export interface ProductPageSpec {
  url?: string;
  title?: string;
  inserts: SetLink[];
  parallels?: SetLink[];
  promos?: SetLink[];
}

export function productPage(spec: ProductPageSpec): PageCapture {
  const parallels = spec.parallels ?? [];
  const promos = spec.promos ?? [];
  const tables: CaptureTable[] = [
    { leafRows: spec.inserts.length, rows: spec.inserts.map(setRow) },
    { leafRows: parallels.length, rows: parallels.map(setRow) },
    { leafRows: promos.length, rows: promos.map(setRow) },
  ].filter((t) => t.leafRows > 0);
  const markers = [
    `Insert Sets (${spec.inserts.length})`,
    parallels.length > 0 ? `Parallel Sets (${parallels.length})` : "",
    promos.length > 0 ? `Promo Sets (${promos.length})` : "",
  ].filter(Boolean);
  return {
    url: spec.url ?? `${SOURCE}/Inserts.cfm/sid/501234/2031-Sample-Series-One`,
    title: spec.title ?? "2031 Sample Series One Baseball - Inserts and Related Sets | Sample Database",
    headings: ["2031 Sample Series One"],
    // The tab bar names the sections without counts before the counted headings.
    bodyText: `Insert Sets | Parallel Sets | Promo Sets | ${markers.join(" ... ")}`,
    tables,
    pages: { param: null, total: 1, read: 1, failed: [] },
  };
}
