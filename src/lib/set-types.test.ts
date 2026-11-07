import { describe, test, expect } from "vitest";
import { SET_TYPE_LABELS, isMultiYear, isRainbow, isStandaloneType } from "./set-types";

describe("set type vocabulary", () => {
  test("multi-year label", () => {
    expect(SET_TYPE_LABELS.multi_year_insert).toBe("Multi-year");
  });
  test("standalone types", () => {
    expect(isStandaloneType("rainbow")).toBe(true);
    expect(isStandaloneType("multi_year_insert")).toBe(true);
    expect(isStandaloneType("insert")).toBe(false);
    expect(isStandaloneType("base")).toBe(false);
  });
  test("single-type predicates", () => {
    expect(isMultiYear("multi_year_insert")).toBe(true);
    expect(isMultiYear("rainbow")).toBe(false);
    expect(isRainbow("rainbow")).toBe(true);
    expect(isRainbow("base")).toBe(false);
  });
});
