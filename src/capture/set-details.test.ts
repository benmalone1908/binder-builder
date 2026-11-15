import { describe, expect, it } from "vitest";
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
    const d = detailsFromSetName("Topps Update", "baseball", BRANDS);
    expect(d.year).toBe(new Date().getFullYear());
    expect(d.brand).toBe("Topps");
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
    expect(d).toMatchObject({ name: "2026 Topps Update", set_type: "base", insert_set_name: null, sport: "baseball" });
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
});
