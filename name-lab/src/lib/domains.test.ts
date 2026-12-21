import { describe, expect, it } from "vitest";
import { mergeGoDaddy } from "./domains";
import { parseRdap } from "./rdap";

const gd = (available: boolean, price: number | null) => ({ available, definitive: true, price, currency: "USD", checkedAt: "t" });

describe("mergeGoDaddy", () => {
  it("adds the registration price to a free name", () => {
    const r = mergeGoDaddy(parseRdap("credithread", 404, null), gd(true, 12.99));
    expect(r).toMatchObject({ status: "free", price: 12.99, label: "Free · $12.99/yr" });
  });
  it("trusts GoDaddy when RDAP thought a name was free", () => {
    const r = mergeGoDaddy(parseRdap("credithread", 404, null), gd(false, null));
    expect(r.status).toBe("taken");
  });
  it("leaves registered names alone", () => {
    const r = mergeGoDaddy(parseRdap("x", 200, { nameservers: [{ ldhName: "ns1.sedo.com" }] }), gd(false, null));
    expect(r.status).toBe("sale");
  });
});
