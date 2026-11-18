import { describe, it, expect } from "vitest";
import {
  AUTO_RELIC_WORDS,
  captureStatus,
  cardsToSave,
  classifyPage,
  readChecklist,
  readProduct,
  sourceHost,
  type CapturedCard,
  type CapturedChecklist,
} from "./reader";
import { cardRow, checklistPage, productPage, SOURCE, type RowSpec } from "./fixtures";

const card = (number: string, player: string, variation = false): CapturedCard => ({
  card_number: number,
  player_name: player,
  team: null,
  notes: null,
  variation,
});

function checklist(over: Partial<CapturedChecklist>): CapturedChecklist {
  return {
    setName: "Set",
    sport: "baseball",
    sourceRef: null,
    expectedTotal: null,
    cards: [],
    pages: { param: "PageIndex", total: 1, read: 1, failed: [] },
    ...over,
  };
}

describe("sourceHost", () => {
  it("is the address's host, or says it is unreadable", () => {
    expect(sourceHost("https://source.example/Checklist.cfm/sid/1")).toBe("source.example");
    expect(sourceHost("https://source.example:8443/x")).toBe("source.example:8443");
    expect(sourceHost("not an address")).toBe("an unreadable address");
  });
});

describe("classifyPage", () => {
  it("calls a page whose first table links to cards a checklist", () => {
    expect(classifyPage(checklistPage({ rows: [cardRow({ number: "1", people: ["Ada Vale"] })] }))).toBe("checklist");
  });

  it("calls a page whose tables link to other sets' checklists a product", () => {
    expect(classifyPage(productPage({ inserts: [{ name: "Night Games" }] }))).toBe("product");
  });

  it("calls a page with no usable table unknown", () => {
    const page = checklistPage({ rows: [] });
    expect(classifyPage({ ...page, tables: [] })).toBe("unknown");
    expect(classifyPage(page)).toBe("unknown");
  });
});

describe("readChecklist", () => {
  const read = (...rows: RowSpec[]) => readChecklist(checklistPage({ rows: rows.map(cardRow) }));

  it("reads a rookie flag as a note", () => {
    const [c] = read({ number: "1", people: ["Ada Vale"], after: "RC", teams: ["Harbor Gulls"] }).cards;
    expect(c).toEqual({ card_number: "1", player_name: "Ada Vale", team: "Harbor Gulls", notes: "RC", variation: false });
  });

  it("keeps two flags together", () => {
    const [c] = read({ number: "2", people: ["Ada Vale"], after: "SP, RC" }).cards;
    expect(c.notes).toBe("SP, RC");
    expect(c.variation).toBe(false);
  });

  it("marks a variation and does not repeat its flag in its description", () => {
    const [c] = read({ number: "3b", people: ["Ada Vale"], after: "SP, VAR VAR: Traded variation" }).cards;
    expect(c.notes).toBe("SP · VAR: Traded variation");
    expect(c.variation).toBe(true);
    const [only] = read({ number: "3c", people: ["Ada Vale"], after: "VAR VAR: Traded variation" }).cards;
    expect(only.notes).toBe("VAR: Traded variation");
  });

  it("repairs an older capture with the flag glued to its description", () => {
    const [c] = read({ number: "3b", people: ["Ada Vale"], after: "VARVAR: Traded variation" }).cards;
    expect(c.notes).toBe("VAR: Traded variation");
    expect(c.variation).toBe(true);
  });

  it("uses the subject cell's text for a team card with no person", () => {
    const [c] = read({ number: "9", after: "Harbor Gulls Team Card", teams: ["Harbor Gulls"] }).cards;
    expect(c.player_name).toBe("Harbor Gulls Team Card");
    expect(c.team).toBe("Harbor Gulls");
    expect(c.notes).toBeNull();
  });

  it("reads notes and the variation flag on a card with no person", () => {
    const [c] = read({ number: "9b", after: "Harbor Gulls Team Card VAR VAR: Traded variation", teams: ["Harbor Gulls"] }).cards;
    expect(c.player_name).toBe("Harbor Gulls Team Card");
    expect(c.notes).toBe("VAR: Traded variation");
    expect(c.variation).toBe(true);
    const [rc] = read({ number: "9c", after: "Harbor Gulls Team Card RC" }).cards;
    expect(rc).toMatchObject({ player_name: "Harbor Gulls Team Card", notes: "RC", variation: false });
  });

  it("reads flags from the end of a person-less title and leaves all-caps words in the name", () => {
    const [mvp] = read({ number: "20", after: "Rivalry Night MVP Duo (Ana Reyes / Tom Okafor) VC" }).cards;
    expect(mvp).toMatchObject({ player_name: "Rivalry Night MVP Duo (Ana Reyes / Tom Okafor)", notes: "VC", variation: false });

    const [uer] = read({ number: "21", after: "Opening Day Fireworks (Ana Reyes) VC, UER UER: Wrong stadium named" }).cards;
    expect(uer.player_name).toBe("Opening Day Fireworks (Ana Reyes)");
    expect(uer.notes).toBe("VC · UER: Wrong stadium named");

    const [none] = read({ number: "22", after: "NL West Preview" }).cards;
    expect(none).toMatchObject({ player_name: "NL West Preview", notes: null, variation: false });
  });

  it("keeps the whole text as the name when it is nothing but flags", () => {
    const [c] = read({ number: "23", after: "VC" }).cards;
    expect(c).toMatchObject({ player_name: "VC", notes: null });
  });

  it("does not count a team card flagged VAR with a description", () => {
    const out = read(
      { number: "9", after: "Harbor City Team Card" },
      { number: "9b", after: "Harbor City Team Card VAR VAR: Night photo" },
    );
    expect(out.cards[1]).toMatchObject({ player_name: "Harbor City Team Card", variation: true });
    expect(captureStatus(out).listed).toBe(1);
  });

  it("does not count a flagged team card toward the listed total, but counts a plain one", () => {
    const out = read(
      { number: "9", after: "Harbor Gulls Team Card" },
      { number: "9b", after: "Harbor Gulls Team Card VAR" },
    );
    expect(captureStatus(out).listed).toBe(1);
  });

  it("joins two people on one card", () => {
    const [c] = read({ number: "5", people: ["Ada Vale", "Bo Tran"], teams: ["Harbor Gulls", "Lake Owls"] }).cards;
    expect(c.player_name).toBe("Ada Vale / Bo Tran");
    expect(c.team).toBe("Harbor Gulls / Lake Owls");
  });

  it("skips rows with no card link", () => {
    const page = checklistPage({ rows: [cardRow({ number: "1", people: ["Ada Vale"] })] });
    page.tables[0].rows.push([{ t: "Total", l: [], i: 0 }, { t: "", l: [], i: 0 }]);
    expect(readChecklist(page).cards).toHaveLength(1);
  });

  it("reads set name, sport, source number and expected total", () => {
    const out = readChecklist(checklistPage({ rows: [cardRow({ number: "1", people: ["Ada Vale"] })], total: 1350 }));
    expect(out.setName).toBe("2031 Sample Series One");
    expect(out.sport).toBe("baseball");
    expect(out.sourceRef).toBe("501234");
    expect(out.expectedTotal).toBe(1350);
  });

  it("leaves total and sport empty when the page says neither", () => {
    const out = readChecklist(
      checklistPage({ rows: [cardRow({ number: "1", people: ["Ada Vale"] })], total: null, title: "Something else" }),
    );
    expect(out.expectedTotal).toBeNull();
    expect(out.sport).toBeNull();
  });

  it("carries the page-reading result through", () => {
    const pages = { param: "PageIndex", total: 3, read: 2, failed: [3] };
    expect(readChecklist(checklistPage({ rows: [], pages })).pages).toEqual(pages);
  });
});

describe("captureStatus", () => {
  const cards = (n: number, variations = 0) => [
    ...Array.from({ length: n }, (_, i) => card(String(i + 1), `P${i}`)),
    ...Array.from({ length: variations }, (_, i) => card(`${i + 1}b`, `P${i}`, true)),
  ];

  it("is complete and savable when listed cards match the total, variations aside", () => {
    const s = captureStatus(checklist({ cards: cards(350, 2), expectedTotal: 350 }));
    expect(s).toMatchObject({ listed: 350, variations: 2, expected: 350, short: 0, complete: true, canSave: true });
  });

  it("is short and not savable when cards are missing", () => {
    const s = captureStatus(checklist({ cards: cards(348), expectedTotal: 350 }));
    expect(s).toMatchObject({ listed: 348, short: 2, complete: false, canSave: false });
  });

  it("cannot be saved when a page failed", () => {
    const pages = { param: "PageIndex", total: 2, read: 1, failed: [2] };
    const s = captureStatus(checklist({ cards: cards(350), expectedTotal: 350, pages }));
    expect(s).toMatchObject({ failedPages: [2], complete: false, canSave: false });
  });

  it("is savable but not complete when the page states no total", () => {
    const s = captureStatus(checklist({ cards: cards(10), expectedTotal: null }));
    expect(s).toMatchObject({ expected: null, short: 0, complete: false, canSave: true, unchecked: true });
  });

  it("cannot be saved when fewer pages were read than the set has, even with none marked failed", () => {
    const pages = { param: "PageIndex", total: 3, read: 2, failed: [] };
    const s = captureStatus(checklist({ cards: cards(350), expectedTotal: 350, pages }));
    expect(s).toMatchObject({ complete: false, canSave: false });
  });

  it("allows saving more cards than the stated total", () => {
    const s = captureStatus(checklist({ cards: cards(352), expectedTotal: 350 }));
    expect(s).toMatchObject({ listed: 352, short: 0, complete: false, canSave: true });
  });

  it("counts distinct cards, so a repeated row cannot make up for a missing one", () => {
    const repeated = [card("1", "Ada Vale"), card("2", "Bo Tran"), card("2", " bo tran "), card("3", "Cy Dunn")];
    const s = captureStatus(checklist({ cards: repeated, expectedTotal: 4 }));
    expect(s).toMatchObject({ listed: 3, duplicates: 1, short: 1, complete: false, canSave: false });
  });

  it("is not unchecked when the page states a total", () => {
    expect(captureStatus(checklist({ cards: cards(5), expectedTotal: 5 })).unchecked).toBe(false);
  });

  it("reports no duplicates for a clean capture", () => {
    expect(captureStatus(checklist({ cards: cards(5), expectedTotal: 5 })).duplicates).toBe(0);
  });

  it("cannot save an empty capture", () => {
    expect(captureStatus(checklist({ cards: [], expectedTotal: null })).canSave).toBe(false);
  });
});

describe("cardsToSave", () => {
  const cards = [
    card("1", "Ada Vale"),
    card("2", "Bo Tran"),
    card("2", " bo tran ", true),
    card("2b", "Bo Tran", true),
  ];

  it("drops variations by default", () => {
    const out = cardsToSave(checklist({ cards }), false);
    expect(out.cards.map((c) => c.card_number)).toEqual(["1", "2"]);
    expect(out.leftOut).toBe(0);
  });

  it("keeps a variation with its own number and leaves out one sharing number and player", () => {
    const out = cardsToSave(checklist({ cards }), true);
    expect(out.cards.map((c) => c.card_number)).toEqual(["1", "2", "2b"]);
    expect(out.leftOut).toBe(1);
  });

  it("sends each card identity once, with or without variations", () => {
    const repeated = [card("1", "Ada Vale"), card("1", " ADA vale "), card("2", "Bo Tran")];
    expect(cardsToSave(checklist({ cards: repeated }), false).cards.map((c) => c.card_number)).toEqual(["1", "2"]);
    const withVariations = cardsToSave(checklist({ cards: repeated }), true);
    expect(withVariations.cards.map((c) => c.card_number)).toEqual(["1", "2"]);
    expect(withVariations.leftOut).toBe(0);
  });

  it("ignores case and surrounding whitespace in the card number when matching", () => {
    const out = cardsToSave(checklist({ cards: [card("2b", "Bo Tran"), card(" 2B ", "Bo Tran", true)] }), true);
    expect(out.cards).toHaveLength(1);
    expect(out.leftOut).toBe(1);
  });
});

describe("readProduct", () => {
  const product = readProduct(
    productPage({
      inserts: [
        { name: "Night Games", description: "Inserted 1:12 packs" },
        { name: "Night Games Blue", sid: "700001" },
        { name: "Night Games Blue Foil" },
        { name: "Night Games Red" },
        { name: "Sample Autographs" },
        { name: "Sample Relics" },
        { name: "Major League Material" },
        { name: "Stadium Lights" },
      ],
      parallels: [{ name: "Gold" }, { name: "Silver Foil" }],
      promos: [{ name: "Promo Pack Card" }],
    }),
  );
  const byName = (name: string) => product.entries.find((e) => e.name === name)!;

  it("reads name, sport and the base set's checklist address", () => {
    expect(product.productName).toBe("2031 Sample Series One");
    expect(product.sport).toBe("baseball");
    expect(product.base.name).toBe("2031 Sample Series One");
    expect(product.base.url).toBe(`${SOURCE}/Checklist.cfm/sid/501234/2031-Sample-Series-One`);
    expect(product.base.sourceRef).toBe("501234");
  });

  it("labels sections by their counts", () => {
    expect(byName("Stadium Lights").group).toBe("insert");
    expect(byName("Gold").group).toBe("base_parallel");
    expect(byName("Silver Foil").group).toBe("base_parallel");
    expect(byName("Promo Pack Card").group).toBe("promo");
  });

  it("treats an insert's colour parallels as parallels of the insert, longest parent first", () => {
    expect(byName("Night Games Blue")).toMatchObject({ group: "insert_parallel", parent: "Night Games" });
    expect(byName("Night Games Red")).toMatchObject({ group: "insert_parallel", parent: "Night Games" });
    expect(byName("Night Games Blue Foil")).toMatchObject({ group: "insert_parallel", parent: "Night Games Blue" });
    expect(byName("Night Games")).toMatchObject({ group: "insert", parent: null });
  });

  it("groups autographs, relics and materials apart", () => {
    expect(byName("Sample Autographs").group).toBe("auto_relic");
    expect(byName("Sample Relics").group).toBe("auto_relic");
    expect(byName("Major League Material").group).toBe("auto_relic");
  });

  it("reads description, absolute address and source number of each entry", () => {
    expect(byName("Night Games").description).toBe("Inserted 1:12 packs");
    expect(byName("Stadium Lights").description).toBe("");
    expect(byName("Night Games Blue").url).toBe(`${SOURCE}/Checklist.cfm/sid/700001/2031-Sample-Series-One-Night-Games-Blue`);
    expect(byName("Night Games Blue").sourceRef).toBe("700001");
  });

  it("matches a whole word only", () => {
    const p = readProduct(productPage({ inserts: [{ name: "Battery Pack" }, { name: "Automatic Wins" }] }));
    expect(p.entries.map((e) => e.group)).toEqual(["insert", "insert"]);
    const q = readProduct(productPage({ inserts: [{ name: "Sample Auto Book" }] }));
    expect(q.entries[0].group).toBe("auto_relic");
    expect(AUTO_RELIC_WORDS).toContain("relics");
  });

  it("only treats a longer name as a parallel when the shorter one plus a space prefixes it", () => {
    const p = readProduct(productPage({ inserts: [{ name: "Night" }, { name: "Night Games" }, { name: "Nightfall" }] }));
    const by = (n: string) => p.entries.find((e) => e.name === n)!;
    expect(by("Night Games")).toMatchObject({ group: "insert_parallel", parent: "Night" });
    expect(by("Nightfall")).toMatchObject({ group: "insert", parent: null });
    expect(by("Night")).toMatchObject({ group: "insert", parent: null });
  });

  it("puts a table in other when the page has markers and its row count matches none", () => {
    const page = productPage({ inserts: [{ name: "A" }], parallels: [{ name: "Gold" }, { name: "Silver" }] });
    page.bodyText = "Insert Sets (1) Parallel Sets (9)";
    expect(readProduct(page).entries.map((e) => e.group)).toEqual(["insert", "other", "other"]);
  });

  it("calls a section with no matching marker an insert section", () => {
    const page = productPage({ inserts: [{ name: "A" }] });
    page.bodyText = "nothing useful";
    expect(readProduct(page).entries[0].group).toBe("insert");
  });
});
