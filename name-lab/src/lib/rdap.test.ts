import { describe, expect, it } from "vitest";
import { isSaleNameserver, parseRdap } from "./rdap";

const registered = (ns: string[]) => ({
  nameservers: ns.map((ldhName) => ({ ldhName })),
  events: [{ eventAction: "registration", eventDate: "2019-03-02T10:00:00Z" }],
  entities: [{ roles: ["registrar"], vcardArray: ["vcard", [["version", {}, "text", "4.0"], ["fn", {}, "text", "GoDaddy.com, LLC"]]] }],
});

describe("parseRdap", () => {
  it("treats 404 as free", () => {
    const r = parseRdap("credithread", 404, null);
    expect(r.status).toBe("free");
    expect(r.sources).toEqual(["https://rdap.verisign.com/com/v1/domain/credithread.com"]);
  });
  it("marks Afternic-parked names as for sale", () => {
    const r = parseRdap("tradelore", 200, registered(["NS1.AFTERNIC.COM", "NS2.AFTERNIC.COM"]));
    expect(r.status).toBe("sale");
    expect(r.registrar).toBe("GoDaddy.com, LLC");
    expect(r.created).toBe("2019-03-02T10:00:00Z");
    expect(r.nameservers).toEqual(["ns1.afternic.com", "ns2.afternic.com"]);
  });
  it("marks other registered names as taken", () => {
    expect(parseRdap("oneloom", 200, registered(["ns1.cloudflare.com"])).status).toBe("taken");
  });
  it("reports other statuses as a failed check", () => {
    const r = parseRdap("x", 503, null);
    expect(r.status).toBe("error");
    expect(r.note).toContain("503");
  });
});

describe("isSaleNameserver", () => {
  it("matches marketplaces without false positives", () => {
    expect(isSaleNameserver("ns1.sedoparking.com")).toBe(true);
    expect(isSaleNameserver("ns1.dan.com")).toBe(true);
    expect(isSaleNameserver("ns2.hugedomains.com.")).toBe(true);
    expect(isSaleNameserver("ns1.jordan.com")).toBe(false);
    expect(isSaleNameserver("ns1.cloudflare.com")).toBe(false);
  });
});
