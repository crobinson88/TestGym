import { describe, expect, it } from "vitest";
import { parseRdap } from "./rdap";
import { buildResult, extractJson, normaliseRisk, parseModelOutput } from "./researchResult";

const sample = {
  com_listing: { asking_price: 4500, price_label: "$4,500", url: "https://www.afternic.com/domain/tradeloom.com" },
  similar: [
    { name: "Thredd", country: "UK", sector: "card processing", size: null, url: "https://thredd.com", note: null },
    { name: "Ghost Co", country: null, sector: null, size: null, url: "not a url", note: null },
  ],
  rival: "Loose",
  linkedin_found: [],
  trademark: {
    risk: "low-med",
    reason: "THREDD pending",
    marks: [{ mark: "THREDD", owner: "Thredd", number: 97691306, classes: ["9", 36], status: "pending", office: "USPTO", url: "https://trademarks.justia.com/976/91/thredd-97691306.html" }],
  },
  summary: "Worth pursuing.",
};

describe("extractJson", () => {
  it("reads fenced and bare JSON", () => {
    expect(extractJson('Here:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('noise {"a":{"b":2}} trailing')).toEqual({ a: { b: 2 } });
    expect(() => extractJson("nothing here")).toThrow();
  });
});

describe("normaliseRisk", () => {
  it("accepts hyphen and case variants", () => {
    expect(normaliseRisk("low-med")).toBe("Low–Med");
    expect(normaliseRisk("Medium-High")).toBe("Med–High");
    expect(normaliseRisk("HIGH")).toBe("High");
    expect(normaliseRisk("unknown")).toBeUndefined();
  });
});

describe("parseModelOutput", () => {
  it("coerces numbers, risks and rivals", () => {
    const r = parseModelOutput(JSON.stringify(sample));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rival).toBe("loose");
    expect(r.value.trademark.risk).toBe("Low–Med");
    expect(r.value.trademark.marks[0]).toMatchObject({ number: "97691306", classes: [9, 36] });
  });
  it("reports schema problems for the retry", () => {
    const r = parseModelOutput(JSON.stringify({ ...sample, rival: "maybe" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("rival");
  });
});

describe("buildResult", () => {
  it("drops findings without a URL into unverified and prices a listing", () => {
    const parsed = parseModelOutput(JSON.stringify(sample));
    if (!parsed.ok) throw new Error(parsed.error);
    const domain = parseRdap("tradeloom", 200, { nameservers: [{ ldhName: "ns1.afternic.com" }] });
    const r = buildResult("Tradeloom", domain, parsed.value, "not_checked", "2026-12-21");
    expect(r.similar.map((s) => s.name)).toEqual(["Thredd"]);
    expect(r.unverified).toEqual(["Similar company Ghost Co: no source URL, not verified"]);
    expect(r.com).toMatchObject({ status: "sale", price: 4500, label: "For sale · $4,500" });
    expect(r.com.sources).toContain("https://www.afternic.com/domain/tradeloom.com");
  });
  it("says Price on request when no asking price was found", () => {
    const parsed = parseModelOutput(JSON.stringify({ ...sample, com_listing: null }));
    if (!parsed.ok) throw new Error(parsed.error);
    const domain = parseRdap("x", 200, { nameservers: [{ ldhName: "ns1.sedo.com" }] });
    expect(buildResult("X", domain, parsed.value).com.label).toBe("For sale · Price on request");
  });
});
