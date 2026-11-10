import { describe, expect, test } from "vitest";
import { nameHasYear, setDisplayName, setNameInYearGroup, setSubtitle } from "./set-display";

describe("nameHasYear", () => {
  test("matches a year token anywhere in the name", () => {
    expect(nameHasYear("2025 Topps Series 1", 2025)).toBe(true);
    expect(nameHasYear("Topps Update 2024", 2024)).toBe(true);
  });
  test("does not match a different year or a year inside a longer number", () => {
    expect(nameHasYear("2025 Topps Series 1", 2024)).toBe(false);
    expect(nameHasYear("Set 12025", 2025)).toBe(false);
  });
});

describe("setDisplayName", () => {
  test("leaves a name alone when it already shows the year", () => {
    expect(setDisplayName({ name: "2025 Topps Series 1", year: 2025 })).toBe("2025 Topps Series 1");
  });
  test("appends the year when the name lacks it", () => {
    expect(setDisplayName({ name: "Bowman Chrome", year: 2021 })).toBe("Bowman Chrome 2021");
  });
  test("uses an explicit year (a multi-year card's own year) when given", () => {
    expect(setDisplayName({ name: "Topps Finest Rookies", year: 2019 }, 2023)).toBe("Topps Finest Rookies 2023");
    expect(setDisplayName({ name: "2023 Finest", year: 2019 }, 2023)).toBe("2023 Finest");
  });
});

describe("setNameInYearGroup", () => {
  test("strips a leading group year and separator", () => {
    expect(setNameInYearGroup({ name: "2025 Topps Series 1" }, 2025)).toBe("Topps Series 1");
    expect(setNameInYearGroup({ name: "2025 - Topps Chrome" }, 2025)).toBe("Topps Chrome");
  });
  test("leaves names that do not start with the group year", () => {
    expect(setNameInYearGroup({ name: "Topps Update 2024" }, 2024)).toBe("Topps Update 2024");
    expect(setNameInYearGroup({ name: "2024 Topps" }, 2025)).toBe("2024 Topps");
  });
  test("never returns an empty name", () => {
    expect(setNameInYearGroup({ name: "2025" }, 2025)).toBe("2025");
  });
});

describe("setSubtitle", () => {
  test("prefers the insert set name", () => {
    expect(setSubtitle({ set_type: "insert", insert_set_name: "Stars of MLB" })).toBe("Stars of MLB");
  });
  test("labels a base set", () => {
    expect(setSubtitle({ set_type: "base", insert_set_name: null })).toBe("Base Set");
  });
  test("falls back to the set type for other kinds", () => {
    expect(setSubtitle({ set_type: "rainbow", insert_set_name: null })).toBe("Rainbow");
    expect(setSubtitle({ set_type: "insert", insert_set_name: "" })).toBe("Insert");
  });
});
