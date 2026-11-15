import { describe, expect, test } from "vitest";
import { nameHasYear, setDisplayName, setNameInYearGroup, setRowName } from "./set-display";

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

describe("setRowName", () => {
  test("leaves a name that already includes its insert name", () => {
    expect(setRowName({ name: "Topps Series 1 - Stars of MLB", insert_set_name: "Stars of MLB" })).toBe(
      "Topps Series 1 - Stars of MLB",
    );
  });
  test("leaves a name whose suffix differs from the insert family", () => {
    expect(setRowName({ name: "2024 Topps Series 2 - 1989", insert_set_name: "35th Anniversary" })).toBe(
      "2024 Topps Series 2 - 1989",
    );
  });
  test("appends an insert name the set name lacks", () => {
    expect(setRowName({ name: "Bowman", insert_set_name: "Prospects" })).toBe("Bowman - Prospects");
  });
  test("strips the group year and ignores a blank insert name", () => {
    expect(setRowName({ name: "2025 Topps Series 1", insert_set_name: "" }, 2025)).toBe("Topps Series 1");
    expect(setRowName({ name: "Topps Update", insert_set_name: null })).toBe("Topps Update");
  });
});
