import { config } from "../../config";
import { db } from "./db";
import { GoDaddyError, godaddyCheck, godaddyCredential } from "./godaddy";
import { limiter } from "./limit";
import { checkRdap, rdapUrl } from "./rdap";
import { getGoDaddyStatus, isMockDomains, setGoDaddyStatus } from "./settings";
import type { DomainCheck, GoDaddyResult } from "./types";
import { nameKey } from "./rules";

const g = globalThis as unknown as { __rdapLimit?: ReturnType<typeof limiter> };
const rdapLimit = (g.__rdapLimit ??= limiter(config.rdapConcurrency));

export const money = (n: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

export function mergeGoDaddy(rdap: DomainCheck, gd: GoDaddyResult | null): DomainCheck {
  if (!gd) return rdap;
  const withGd = { ...rdap, godaddy: gd, sources: [...rdap.sources, "https://api.godaddy.com (availability API)"] };
  if (rdap.status !== "free") return withGd;
  if (gd.available) {
    return {
      ...withGd,
      price: gd.price,
      currency: gd.currency,
      label: gd.price !== null ? `Free · ${money(gd.price, gd.currency)}/yr` : "Free to register",
    };
  }
  return {
    ...withGd,
    status: "taken",
    price: null,
    label: "Taken (premium or reserved)",
    note: "RDAP shows it unregistered, but GoDaddy says it can't be registered.",
  };
}

function mockCheck(name: string): DomainCheck {
  const h = [...name.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const status = (["free", "free", "sale", "taken", "free"] as const)[h % 5];
  const base: DomainCheck = {
    status,
    label: "",
    price: null,
    currency: "USD",
    registrar: status === "free" ? null : "Mock Registrar, Inc.",
    created: status === "free" ? null : "2018-05-14T00:00:00Z",
    nameservers: status === "sale" ? ["ns1.afternic.com", "ns2.afternic.com"] : status === "taken" ? ["ns1.cloudflare.com"] : [],
    sources: [rdapUrl(name)],
    godaddy: null,
    note: "Mock result (MOCK_DOMAINS=1)",
  };
  if (status === "free") return { ...base, price: 12.99, label: "Free · $12.99/yr" };
  if (status === "sale") return { ...base, label: "For sale" };
  return { ...base, label: "Taken, not listed" };
}

export async function checkDomains(names: string[]): Promise<Record<string, DomainCheck>> {
  if (isMockDomains()) {
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
    return Object.fromEntries(names.map((n) => [n, mockCheck(n)]));
  }
  const rdap = await Promise.all(names.map((n) => rdapLimit(() => checkRdap(n))));
  const results: Record<string, DomainCheck> = Object.fromEntries(names.map((n, i) => [n, rdap[i]]));

  const cred = godaddyCredential();
  const denied = getGoDaddyStatus().state === "denied";
  const free = names.filter((n) => results[n].status === "free");
  if (cred && !denied && free.length) {
    try {
      const gd = await godaddyCheck(free.map((n) => `${n.toLowerCase()}.com`), cred);
      for (const n of free) results[n] = mergeGoDaddy(results[n], gd.get(`${n.toLowerCase()}.com`) ?? null);
      setGoDaddyStatus({ state: "ok", message: "Working" });
    } catch (e) {
      const err = e as GoDaddyError;
      setGoDaddyStatus({ state: err.kind === "denied" ? "denied" : "error", message: err.message });
      for (const n of free) results[n] = { ...results[n], note: `${err.message}. Showing RDAP only.` };
    }
  }

  const upsert = db().prepare(
    `insert into names(key,name,com,created_at) values(?,?,?,?)
     on conflict(key) do update set com=excluded.com`,
  );
  const now = new Date().toISOString();
  for (const n of names) upsert.run(nameKey(n), n, JSON.stringify(results[n]), now);
  return results;
}

export async function godaddyForResearch(name: string): Promise<{ gd: GoDaddyResult | null; note?: string }> {
  if (isMockDomains()) return { gd: null };
  const cred = godaddyCredential();
  if (!cred) return { gd: null, note: "GoDaddy key not set" };
  if (getGoDaddyStatus().state === "denied") return { gd: null, note: "GoDaddy account can't use availability checks" };
  try {
    const m = await godaddyCheck([`${name.toLowerCase()}.com`], cred);
    return { gd: m.get(`${name.toLowerCase()}.com`) ?? null };
  } catch (e) {
    const err = e as GoDaddyError;
    if (err.kind === "denied") setGoDaddyStatus({ state: "denied", message: err.message });
    return { gd: null, note: err.message };
  }
}

export async function checkDomainDetailed(name: string): Promise<DomainCheck> {
  if (isMockDomains()) return mockCheck(name);
  const rdap = await rdapLimit(() => checkRdap(name));
  const { gd, note } = await godaddyForResearch(name);
  const merged = mergeGoDaddy(rdap, gd);
  return note && !merged.note ? { ...merged, note } : merged;
}
