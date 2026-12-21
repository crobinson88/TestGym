import { config } from "../../config";
import type { GoDaddyResult } from "./types";
import { sleep } from "./limit";

const BASE = "https://api.godaddy.com";

export type GoDaddyCredential =
  | { kind: "pat"; token: string }
  | { kind: "classic"; key: string; secret: string };

export function godaddyCredential(env: Record<string, string | undefined> = process.env): GoDaddyCredential | null {
  const pat = env.GODADDY_PAT?.trim();
  if (pat) return { kind: "pat", token: pat };
  const key = env.GODADDY_API_KEY?.trim();
  const secret = env.GODADDY_API_SECRET?.trim();
  if (key && secret) return { kind: "classic", key, secret };
  return null;
}

export class GoDaddyError extends Error {
  constructor(
    public kind: "denied" | "http" | "network" | "parse",
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function pickEntry(body: unknown, domain: string): Json | null {
  const list = Array.isArray(body) ? body : isObj(body) && Array.isArray(body.domains) ? body.domains : null;
  if (list) {
    const match = list.find((d) => isObj(d) && String(d.domain ?? "").toLowerCase() === domain.toLowerCase());
    return isObj(match) ? match : isObj(list[0]) ? list[0] : null;
  }
  return isObj(body) ? body : null;
}

function readAvailable(e: Json): boolean | null {
  if (typeof e.available === "boolean") return e.available;
  if (typeof e.availability === "string") return e.availability.toUpperCase() === "AVAILABLE";
  return null;
}

export function parseV3(body: unknown, domain: string, checkedAt: string): GoDaddyResult {
  const e = pickEntry(body, domain);
  const available = e ? readAvailable(e) : null;
  if (!e || available === null) throw new GoDaddyError("parse", "Unexpected GoDaddy v3 response");
  const prices = Array.isArray(e.prices) ? e.prices.filter(isObj) : [];
  const yearly =
    prices.find((p) => [p.period, p.years, p.duration, p.term].some((v) => v === 1)) ?? prices[0];
  let minor: number | null = null;
  let currency = "USD";
  if (yearly) {
    for (const f of ["price", "amount", "listPrice", "salePrice", "total"]) {
      const v = yearly[f];
      if (num(v) !== null) {
        minor = v as number;
        break;
      }
      if (isObj(v) && num(v.value ?? v.amount) !== null) {
        minor = num(v.value ?? v.amount);
        if (typeof v.currency === "string") currency = v.currency;
        break;
      }
    }
    if (typeof yearly.currency === "string") currency = yearly.currency;
  }
  return {
    available,
    definitive: typeof e.definitive === "boolean" ? e.definitive : null,
    price: minor === null ? null : Math.round(minor) / 100,
    currency,
    checkedAt,
  };
}

export function parseV1(body: unknown, domain: string, checkedAt: string): GoDaddyResult {
  const e = pickEntry(body, domain);
  const available = e ? readAvailable(e) : null;
  if (!e || available === null) throw new GoDaddyError("parse", "Unexpected GoDaddy v1 response");
  const micro = num(e.price);
  return {
    available,
    definitive: typeof e.definitive === "boolean" ? e.definitive : null,
    price: micro === null ? null : Math.round(micro / 10_000) / 100,
    currency: typeof e.currency === "string" ? e.currency : "USD",
    checkedAt,
  };
}

export function isAccessDenied(status: number, body: unknown): boolean {
  if (status === 401 || status === 403) return true;
  return isObj(body) && typeof body.code === "string" && body.code.toUpperCase() === "ACCESS_DENIED";
}

const g = globalThis as unknown as { __gdCalls?: number[] };
async function acquireSlot() {
  const calls = (g.__gdCalls ??= []);
  for (;;) {
    const now = Date.now();
    while (calls.length && now - calls[0] > 60_000) calls.shift();
    if (calls.length < config.godaddyPerMinute) {
      calls.push(now);
      return;
    }
    await sleep(60_000 - (now - calls[0]) + 50);
  }
}

async function request(url: string, cred: GoDaddyCredential, init: RequestInit = {}): Promise<unknown> {
  const auth = cred.kind === "pat" ? `Bearer ${cred.token}` : `sso-key ${cred.key}:${cred.secret}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    await acquireSlot();
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: { Authorization: auth, Accept: "application/json", "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      throw new GoDaddyError("network", `GoDaddy unreachable: ${(e as Error).message}`);
    }
    if (res.status === 429) {
      const wait = Number(res.headers.get("retry-after")) || 5;
      await sleep(Math.min(wait, 60) * 1000);
      continue;
    }
    const body = await res.json().catch(() => null);
    if (isAccessDenied(res.status, body)) {
      throw new GoDaddyError("denied", "GoDaddy key works but this account can't use availability checks", res.status);
    }
    if (!res.ok) {
      const msg = isObj(body) && typeof body.message === "string" ? body.message : `HTTP ${res.status}`;
      throw new GoDaddyError("http", `GoDaddy error: ${msg}`, res.status);
    }
    return body;
  }
  throw new GoDaddyError("http", "GoDaddy rate limit: still busy after retries", 429);
}

export async function godaddyCheck(domains: string[], cred: GoDaddyCredential): Promise<Map<string, GoDaddyResult>> {
  const out = new Map<string, GoDaddyResult>();
  if (cred.kind === "classic" && domains.length > 1) {
    const body = await request(`${BASE}/v1/domains/available?checkType=FULL`, cred, {
      method: "POST",
      body: JSON.stringify(domains),
    });
    const at = new Date().toISOString();
    for (const d of domains) {
      try {
        out.set(d, parseV1(body, d, at));
      } catch {}
    }
    return out;
  }
  for (const d of domains) {
    const url =
      cred.kind === "pat"
        ? `${BASE}/v3/domains/check-availability?domain=${encodeURIComponent(d)}`
        : `${BASE}/v1/domains/available?domain=${encodeURIComponent(d)}&checkType=FULL`;
    const body = await request(url, cred);
    const at = new Date().toISOString();
    out.set(d, cred.kind === "pat" ? parseV3(body, d, at) : parseV1(body, d, at));
  }
  return out;
}
