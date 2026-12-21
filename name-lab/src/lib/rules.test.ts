import { describe, expect, it } from "vitest";
import rulesJson from "../../rules.json";
import { checkName, cleanName, filterCandidates, levenshtein, type Rules } from "./rules";

const rules = rulesJson as Rules;
const ok = (n: string) => expect(checkName(n, rules)).toEqual([]);
const fails = (n: string, match: RegExp) =>
  expect(checkName(n, rules).some((r) => match.test(r))).toBe(true);

describe("levenshtein", () => {
  it("measures edits case-insensitively", () => {
    expect(levenshtein("Loom", "loom")).toBe(0);
    expect(levenshtein("Loom", "Looms")).toBe(1);
    expect(levenshtein("Pledg", "Pledge")).toBe(1);
    expect(levenshtein("Fabric", "Fabrik")).toBe(1);
    expect(levenshtein("Fabric", "Fibrok")).toBe(3);
    expect(levenshtein("", "abc")).toBe(3);
  });
});

describe("checkName", () => {
  it("passes names we liked", () => {
    for (const n of ["UnionFlow", "Credithread", "OneLoom", "Valtisse"]) ok(n);
  });
  it("flags Tradelore as one letter from Trademore", () => fails("Tradelore", /Trademore/));
  it("rejects diacritics and non-letters", () => {
    fails("Créditum", /accented/);
    fails("Trade-Lore", /letters only/);
    fails("Flow2Go", /letters only/);
  });
  it("enforces 4 to 12 letters", () => {
    fails("Axo", /3 letters/);
    fails("Tradeloreweave", /14 letters/);
    ok("Axon");
    ok("Tradeloreweb");
  });
  it("bans Pay and Payment anywhere", () => {
    fails("Paylane", /Pay/);
    fails("SwiftPayment", /Pay/);
  });
  it("bans Intel at the start or end only", () => {
    fails("Intelflow", /Intel/);
    fails("Garintel", /Intel/);
    expect(checkName("Brintelo", rules).some((r) => /Intel/.test(r))).toBe(false);
  });
  it("bans Data", () => fails("Tradata", /Data/));
  it("bans Concentrix echoes", () => {
    fails("Concentrixa", /Concentrix/);
    fails("Cnxflow", /CNX/);
    fails("Fashtrix", /trix/);
  });
  it("bans names within one letter of a conflict", () => {
    fails("Pledge", /Pledg/);
    fails("Looms", /Loom/);
    fails("Fabrik", /Fabric/);
    fails("Loom", /Same as known conflict Loom/);
    ok("Fibrok");
  });
  it("bans ruled-out names exactly", () => {
    fails("Collecta", /ruled out/);
    fails("societyflow", /ruled out/);
  });
  it("skips researched names and duplicates", () => {
    expect(checkName("Valtisse", rules, { researched: new Set(["valtisse"]) })).toContain(
      "Already researched",
    );
    expect(checkName("Valtisse", rules, { seen: new Set(["valtisse"]) })).toContain("Duplicate");
  });
});

describe("filterCandidates", () => {
  it("keeps passing names and explains removals", () => {
    const { kept, removed } = filterCandidates(
      [
        { name: "credithread", meaning: "a" },
        { name: "Credithread", meaning: "dup" },
        { name: "ClubPay", meaning: "b" },
      ],
      rules,
    );
    expect(kept).toEqual([{ name: "Credithread", meaning: "a" }]);
    expect(removed.map((r) => r.name)).toEqual(["Credithread", "ClubPay"]);
    expect(removed[0].reasons).toEqual(["Duplicate"]);
  });
  it("cleans spacing and capitalises", () => expect(cleanName(" trade lore ")).toBe("Tradelore"));
});
