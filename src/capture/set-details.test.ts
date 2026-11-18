import { describe, expect, it, vi } from "vitest";
import { detailsForBase, detailsForEntry, detailsFromSetName } from "@/capture/set-details";
import type { ProductEntry } from "@/capture/reader";

const BRANDS = ["Topps", "Topps Chrome", "Bowman", "Upper Deck"];

const entry = (over: Partial<ProductEntry>): ProductEntry => ({
  name: "Stars of MLB",
  description: "",
  url: "https://source.example/x",
  sourceRef: null,
  group: "insert",
  parent: null,
  ...over,
});

describe("detailsFromSetName", () => {
  it("splits a base set into year, brand and product line", () => {
    expect(detailsFromSetName("2026 Topps Update", "baseball", BRANDS)).toEqual({
      name: "2026 Topps Update",
      year: 2026,
      sport: "baseball",
      brand: "Topps",
      product_line: "Update",
      set_type: "base",
      insert_set_name: null,
    });
  });

  it("prefers the longest matching brand", () => {
    const d = detailsFromSetName("2025 Topps Chrome Update", "baseball", BRANDS);
    expect(d.brand).toBe("Topps Chrome");
    expect(d.product_line).toBe("Update");
  });

  it("matches brands case-insensitively and returns the list's casing", () => {
    expect(detailsFromSetName("2025 TOPPS CHROME Update", "baseball", BRANDS).brand).toBe("Topps Chrome");
  });

  it("only matches a brand at a word boundary", () => {
    const d = detailsFromSetName("2025 Toppsy Cards", "baseball", BRANDS);
    expect(d.brand).toBe("");
    expect(d.product_line).toBe("Toppsy Cards");
  });

  it("uses the first year of a season", () => {
    const d = detailsFromSetName("2025-26 Upper Deck Series 1", "hockey", ["Upper Deck"]);
    expect(d.year).toBe(2025);
    expect(d.brand).toBe("Upper Deck");
    expect(d.product_line).toBe("Series 1");
  });

  it("gives an empty brand and the whole rest as product line when no brand matches", () => {
    const d = detailsFromSetName("2024 Mystery Cards Gold", "baseball", BRANDS);
    expect(d.brand).toBe("");
    expect(d.product_line).toBe("Mystery Cards Gold");
  });

  it("falls back to the current year when there is none", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2031-06-15T12:00:00Z"));
    try {
      const d = detailsFromSetName("Topps Update", "baseball", BRANDS);
      expect(d.year).toBe(2031);
      expect(d.brand).toBe("Topps");
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads a four-digit season range as its first year", () => {
    expect(detailsFromSetName("2025-2026 Upper Deck Series 1", "hockey", BRANDS).year).toBe(2025);
  });

  it("calls a product that is only a year and a brand Flagship", () => {
    const d = detailsFromSetName("2026 Topps", "baseball", BRANDS);
    expect(d.brand).toBe("Topps");
    expect(d.product_line).toBe("Flagship");
    expect(detailsFromSetName("2025-26 Upper Deck", "hockey", BRANDS).product_line).toBe("Flagship");
  });

  it("collapses stray whitespace so a brand still matches", () => {
    const d = detailsFromSetName("  2025  Upper  Deck   Series 1 ", "hockey", BRANDS);
    expect(d.name).toBe("2025 Upper Deck Series 1");
    expect(d.brand).toBe("Upper Deck");
    expect(d.product_line).toBe("Series 1");
  });

  it("matches the same set whatever the spacing in the insert", () => {
    expect(detailsFromSetName("2026 Topps Update  -  Stars   of MLB", "baseball", BRANDS).insert_set_name).toBe(
      "Stars of MLB",
    );
  });

  it("agrees with detailsForEntry for a plain insert", () => {
    expect(detailsFromSetName("2026 Topps Update - Stars of MLB", "baseball", BRANDS)).toEqual(
      detailsForEntry("2026 Topps Update", "baseball", entry({}), BRANDS),
    );
  });

  it("reads an insert from the text after the first ' - '", () => {
    const d = detailsFromSetName("2026 Topps Update - Stars of MLB", "baseball", BRANDS);
    expect(d.name).toBe("2026 Topps Update - Stars of MLB");
    expect(d.set_type).toBe("insert");
    expect(d.insert_set_name).toBe("Stars of MLB");
    expect(d.product_line).toBe("Update");
  });

  it("keeps later hyphens in the insert name", () => {
    const d = detailsFromSetName("2026 Topps Update - Stars - Gold", "baseball", BRANDS);
    expect(d.insert_set_name).toBe("Stars - Gold");
  });

  it("defaults a null sport to baseball and passes golf through", () => {
    expect(detailsFromSetName("2026 Topps Update", null, BRANDS).sport).toBe("baseball");
    expect(detailsFromSetName("2026 Topps Update", "golf", BRANDS).sport).toBe("golf");
  });
});

describe("detailsForBase", () => {
  it("is a base set named after the product", () => {
    const d = detailsForBase("2026 Topps Update", null, BRANDS);
    expect(d).toEqual({
      name: "2026 Topps Update",
      year: 2026,
      sport: "baseball",
      brand: "Topps",
      product_line: "Update",
      set_type: "base",
      insert_set_name: null,
    });
  });

  it("gives a bare year-and-brand product the same Flagship line", () => {
    const d = detailsForBase("2026 Topps", "baseball", BRANDS);
    expect(d).toMatchObject({ brand: "Topps", product_line: "Flagship" });
  });
});

describe("detailsForEntry", () => {
  it("names an insert after the product and the entry", () => {
    const d = detailsForEntry("2026 Topps Update", "baseball", entry({}), BRANDS);
    expect(d.name).toBe("2026 Topps Update - Stars of MLB");
    expect(d.set_type).toBe("insert");
    expect(d.insert_set_name).toBe("Stars of MLB");
    expect(d.brand).toBe("Topps");
    expect(d.product_line).toBe("Update");
  });

  it("treats an entry of an unrecognised group as an insert named for itself", () => {
    const d = detailsForEntry("2026 Topps Update", "baseball", entry({ name: "Mystery Cards", group: "other" }), BRANDS);
    expect(d).toMatchObject({ name: "2026 Topps Update - Mystery Cards", set_type: "insert", insert_set_name: "Mystery Cards" });
  });

  it("files a parallel under its parent insert", () => {
    const d = detailsForEntry(
      "2026 Topps Update",
      "baseball",
      entry({ name: "Stars of MLB Gold", group: "insert_parallel", parent: "Stars of MLB" }),
      BRANDS,
    );
    expect(d.name).toBe("2026 Topps Update - Stars of MLB Gold");
    expect(d.insert_set_name).toBe("Stars of MLB");
  });

  it("defaults a null sport to baseball", () => {
    expect(detailsForEntry("2026 Topps Update", null, entry({}), BRANDS).sport).toBe("baseball");
  });

  it("gives a bare year-and-brand product the same Flagship line", () => {
    const d = detailsForEntry("2026 Topps", "baseball", entry({}), BRANDS);
    expect(d).toMatchObject({ brand: "Topps", product_line: "Flagship", name: "2026 Topps - Stars of MLB" });
  });

  it("collapses whitespace in the product, entry and parent", () => {
    const d = detailsForEntry(
      " 2025  Upper  Deck Series 1 ",
      "hockey",
      entry({ name: " Young  Guns  Gold ", group: "insert_parallel", parent: " Young   Guns " }),
      BRANDS,
    );
    expect(d.name).toBe("2025 Upper Deck Series 1 - Young Guns Gold");
    expect(d.brand).toBe("Upper Deck");
    expect(d.insert_set_name).toBe("Young Guns");
  });
});
