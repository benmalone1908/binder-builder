import { describe, test, expect } from "vitest";
import { STATUS_LABELS, STATUS_FILTER_LABELS, STATUS_FILTERS, statusLabel } from "./status";

describe("status vocabulary", () => {
  test("owned is labelled Have", () => {
    expect(STATUS_LABELS.owned).toBe("Have");
    expect(statusLabel("owned")).toBe("Have");
  });
  test("filter labels include All", () => {
    expect(STATUS_FILTER_LABELS.all).toBe("All");
  });
  test("filter order", () => {
    expect(STATUS_FILTERS).toEqual(["need", "pending", "owned", "all"]);
  });
});
