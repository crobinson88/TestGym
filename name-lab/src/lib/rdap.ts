import type { DomainCheck } from "./types";

export const SALE_MARKERS = ["afternic", "sedo", "dan.com", "namefind", "hugedomains", "namebright"];

export const rdapUrl = (name: string) =>
  `https://rdap.verisign.com/com/v1/domain/${name.toLowerCase()}.com`;

type RdapEntity = { roles?: string[]; vcardArray?: [string, unknown[][]]; publicIds?: { identifier: string }[] };
type RdapBody = {
  nameservers?: { ldhName?: string }[];
  entities?: RdapEntity[];
  events?: { eventAction?: string; eventDate?: string }[];
};

export function isSaleNameserver(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return SALE_MARKERS.some((m) => (m.includes(".") ? h === m || h.endsWith(`.${m}`) : h.includes(m)));
}

function registrarName(entities: RdapEntity[] = []): string | null {
  const reg = entities.find((e) => e.roles?.includes("registrar"));
  const fn = reg?.vcardArray?.[1]?.find((f) => Array.isArray(f) && f[0] === "fn");
  return typeof fn?.[3] === "string" ? fn[3] : null;
}

export function parseRdap(name: string, httpStatus: number, body: unknown): DomainCheck {
  const base: DomainCheck = {
    status: "error",
    label: "Check failed",
    price: null,
    currency: "USD",
    registrar: null,
    created: null,
    nameservers: [],
    sources: [rdapUrl(name)],
    godaddy: null,
  };
  if (httpStatus === 404) return { ...base, status: "free", label: "Free to register" };
  if (httpStatus !== 200 || !body || typeof body !== "object") {
    return { ...base, note: `RDAP returned HTTP ${httpStatus}` };
  }
  const b = body as RdapBody;
  const nameservers = (b.nameservers ?? [])
    .map((n) => n.ldhName?.toLowerCase())
    .filter((n): n is string => !!n);
  const created = b.events?.find((e) => e.eventAction === "registration")?.eventDate ?? null;
  const forSale = nameservers.some(isSaleNameserver);
  return {
    ...base,
    status: forSale ? "sale" : "taken",
    label: forSale ? "For sale" : "Taken, not listed",
    registrar: registrarName(b.entities),
    created,
    nameservers,
  };
}

export async function checkRdap(name: string): Promise<DomainCheck> {
  try {
    const res = await fetch(rdapUrl(name), {
      headers: { Accept: "application/rdap+json" },
      signal: AbortSignal.timeout(10_000),
    });
    const body = res.status === 200 ? await res.json().catch(() => null) : null;
    return parseRdap(name, res.status, body);
  } catch (e) {
    return { ...parseRdap(name, 0, null), note: `RDAP unreachable: ${(e as Error).message}` };
  }
}
