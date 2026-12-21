import { describe, expect, it } from "vitest";
import { toCsv, toMarkdown, type PossibleItem } from "./export";
import type { ResearchResult } from "./types";

const result: ResearchResult = {
  name: "Credithread",
  com: {
    status: "free", label: "Free · $12.99/yr", price: 12.99, currency: "USD", registrar: null, created: null,
    nameservers: [], sources: ["https://rdap.verisign.com/com/v1/domain/credithread.com", "https://api.godaddy.com (availability API)"],
    godaddy: null, listingUrl: null,
  },
  similar: [{ name: "Thredd", country: "UK", sector: "cards", size: null, url: "https://thredd.com", note: null }],
  rival: "loose",
  linkedin: { found: [], manual: "free" },
  trademark: {
    risk: "Low–Med", reason: "r",
    marks: [{ mark: "THREDD", owner: null, number: "97691306", classes: [9, 36, 42], status: "pending", office: "USPTO", url: "https://example.com/tm" }],
  },
  summary: "s", checked_at: "2026-12-21T10:00:00Z", unverified: [],
};
const item: PossibleItem = { key: "credithread", researchId: "r1", notes: 'Liked by "Sam", ok', savedAt: "t", meaning: "Thread | link", result };

describe("toCsv", () => {
  it("quotes cells that need it", () => {
    const csv = toCsv([item]);
    expect(csv.split("\n")[0]).toBe("Name,Meaning,.com,Similar names,LinkedIn,TM risk,Key mark,Notes,Checked,Sources");
    expect(csv).toContain('"Liked by ""Sam"", ok"');
    expect(csv).toContain("Loose: Thredd");
    expect(csv).toContain("https://rdap.verisign.com/com/v1/domain/credithread.com https://thredd.com https://example.com/tm");
    expect(csv).not.toContain("api.godaddy.com");
  });
});

describe("toMarkdown", () => {
  it("builds the deck table", () => {
    const md = toMarkdown([item]).split("\n");
    expect(md[0]).toBe("| Name | .com | Similar names | LinkedIn | TM risk | Key mark | Sources |");
    expect(md[2]).toContain("| Credithread | Free · $12.99/yr | Loose: Thredd | Free | Low–Med | THREDD · USPTO · 97691306 · cl. 9/36/42 · pending |");
    expect(md[2]).toContain("[1](https://rdap.verisign.com/com/v1/domain/credithread.com)");
  });
});
