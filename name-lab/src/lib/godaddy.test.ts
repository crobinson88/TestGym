import { describe, expect, it } from "vitest";
import { godaddyCredential, isAccessDenied, parseV1, parseV3 } from "./godaddy";

const at = "2026-12-21T00:00:00Z";

describe("godaddyCredential", () => {
  it("prefers a PAT, falls back to key + secret", () => {
    expect(godaddyCredential({ GODADDY_PAT: "p", GODADDY_API_KEY: "k", GODADDY_API_SECRET: "s" })).toEqual({ kind: "pat", token: "p" });
    expect(godaddyCredential({ GODADDY_API_KEY: "k", GODADDY_API_SECRET: "s" })).toEqual({ kind: "classic", key: "k", secret: "s" });
    expect(godaddyCredential({ GODADDY_API_KEY: "k" })).toBeNull();
  });
});

describe("parseV3", () => {
  it("reads availability and the 1-year price in cents", () => {
    const r = parseV3(
      { domain: "credithread.com", available: true, definitive: true, prices: [{ period: 2, price: 3998 }, { period: 1, price: 1299, currency: "USD" }] },
      "credithread.com",
      at,
    );
    expect(r).toEqual({ available: true, definitive: true, price: 12.99, currency: "USD", checkedAt: at });
  });
  it("handles a domains list and a missing price", () => {
    const r = parseV3({ domains: [{ domain: "x.com", available: false }] }, "x.com", at);
    expect(r.available).toBe(false);
    expect(r.price).toBeNull();
  });
  it("throws on an unrecognised body", () => {
    expect(() => parseV3({ hello: 1 }, "x.com", at)).toThrow();
  });
});

describe("parseV1", () => {
  it("converts micro-units", () => {
    const r = parseV1({ available: true, definitive: true, price: 11990000, currency: "USD" }, "x.com", at);
    expect(r.price).toBe(11.99);
  });
  it("finds a domain in a bulk response", () => {
    const r = parseV1({ domains: [{ domain: "a.com", available: false }, { domain: "b.com", available: true, price: 999000000 }] }, "b.com", at);
    expect(r).toMatchObject({ available: true, price: 999 });
  });
});

describe("isAccessDenied", () => {
  it("detects 401/403 and ACCESS_DENIED", () => {
    expect(isAccessDenied(403, null)).toBe(true);
    expect(isAccessDenied(400, { code: "ACCESS_DENIED" })).toBe(true);
    expect(isAccessDenied(422, { code: "INVALID" })).toBe(false);
  });
});
