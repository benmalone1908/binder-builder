import { describe, it, expect } from "vitest";
import { SPORTS, SPORT_LABELS } from "@/lib/sports";

describe("sports", () => {
  it("includes golf, ahead of other", () => {
    expect(SPORTS).toContain("golf");
    expect(SPORTS.indexOf("golf")).toBeLessThan(SPORTS.indexOf("other"));
  });

  it("labels golf", () => {
    expect(SPORT_LABELS.golf).toBe("Golf");
  });
});
