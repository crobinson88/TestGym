import { describe, expect, it } from "vitest";
import { parseStatsTab } from "./statsTabs";

describe("parseStatsTab", () => {
  it("accepts a known tab", () => {
    expect(parseStatsTab("gym")).toBe("gym");
  });
  it("falls back to today for a missing or unknown tab", () => {
    expect(parseStatsTab(null)).toBe("today");
    expect(parseStatsTab("nope")).toBe("today");
  });
});
