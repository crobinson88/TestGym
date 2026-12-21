import { describe, expect, it } from "vitest";
import { domainFacts, stageForQuery } from "./research";
import { parseRdap } from "./rdap";

describe("stageForQuery", () => {
  it("classifies searches into progress stages", () => {
    expect(stageForQuery({ query: "site:linkedin.com/company Credithread" })).toBe("linkedin");
    expect(stageForQuery({ query: "Credithread trademark USPTO class 36" })).toBe("trademark");
    expect(stageForQuery({ url: "https://www.tmdn.org/tmview/..." })).toBe("trademark");
    expect(stageForQuery({ query: "credithread.com afternic" })).toBeNull();
    expect(stageForQuery({ query: "Credithread fintech company" })).toBe("companies");
  });
});

describe("domainFacts", () => {
  it("summarises RDAP for the prompt", () => {
    const facts = domainFacts(parseRdap("x", 200, { nameservers: [{ ldhName: "ns1.afternic.com" }] }));
    expect(facts).toContain("registered");
    expect(facts).toContain("marketplace");
  });
});
