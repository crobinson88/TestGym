import { z } from "zod";
import { money } from "./domains";
import type { DomainCheck, LinkedInManual, ResearchResult, Risk } from "./types";

export const RISKS: Risk[] = ["Low", "Low–Med", "Medium", "Med–High", "High"];

export function normaliseRisk(v: unknown): Risk | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim().toLowerCase().replace(/\s+/g, "").replace(/[-—‑]/g, "–");
  const map: Record<string, Risk> = {
    low: "Low",
    "low–med": "Low–Med",
    "low–medium": "Low–Med",
    medium: "Medium",
    med: "Medium",
    "med–high": "Med–High",
    "medium–high": "Med–High",
    high: "High",
  };
  return map[s];
}

const str = z.string().nullable().optional().transform((v) => v ?? null);

export const ModelOutput = z.object({
  com_listing: z
    .object({ asking_price: z.number().nullable().optional(), price_label: str, url: str })
    .nullable()
    .optional(),
  similar: z
    .array(z.object({ name: z.string(), country: str, sector: str, size: str, url: z.string(), note: str }))
    .default([]),
  rival: z.preprocess((v) => (typeof v === "string" ? v.toLowerCase() : v), z.enum(["none", "loose", "close"])),
  linkedin_found: z.array(z.object({ name: z.string(), url: z.string() })).default([]),
  trademark: z.object({
    risk: z.preprocess((v) => normaliseRisk(v) ?? v, z.enum(RISKS as [Risk, ...Risk[]])),
    reason: z.string(),
    marks: z
      .array(
        z.object({
          mark: z.string(),
          owner: str,
          number: z.union([z.string(), z.number()]).nullable().optional().transform((v) => (v == null ? null : String(v))),
          classes: z.array(z.coerce.number()).default([]),
          status: str,
          office: str,
          url: z.string(),
        }),
      )
      .default([]),
  }),
  summary: z.string(),
  unverified: z.array(z.string()).default([]),
});
export type ModelOutput = z.infer<typeof ModelOutput>;

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the reply");
  return JSON.parse(body.slice(start, end + 1));
}

export function parseModelOutput(text: string): { ok: true; value: ModelOutput } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = extractJson(text);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const r = ModelOutput.safeParse(raw);
  if (r.success) return { ok: true, value: r.data };
  return { ok: false, error: r.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
}

const isUrl = (u: string | null | undefined): u is string => !!u && /^https?:\/\/\S+$/i.test(u.trim());

export function buildResult(
  name: string,
  domain: DomainCheck,
  out: ModelOutput,
  manual: LinkedInManual = "not_checked",
  now = new Date().toISOString(),
): ResearchResult {
  const unverified = [...out.unverified];
  const keep = <T extends { url: string }>(items: T[], label: (t: T) => string) =>
    items.filter((t) => {
      if (isUrl(t.url)) return true;
      unverified.push(`${label(t)}: no source URL, not verified`);
      return false;
    });

  let com: ResearchResult["com"] = { ...domain, listingUrl: null };
  if (domain.status === "sale") {
    const listing = out.com_listing;
    const url = isUrl(listing?.url) ? listing!.url : null;
    const price = typeof listing?.asking_price === "number" ? listing.asking_price : null;
    com = {
      ...com,
      price,
      listingUrl: url,
      label: price !== null ? `For sale · ${money(price)}` : "For sale · Price on request",
      sources: url ? [...domain.sources, url] : domain.sources,
    };
  } else if (domain.status === "taken") {
    com = { ...com, label: domain.label.startsWith("Taken") ? domain.label : "Taken, not listed" };
  }

  return {
    name,
    com,
    similar: keep(out.similar, (s) => `Similar company ${s.name}`),
    rival: out.rival,
    linkedin: { found: keep(out.linkedin_found, (l) => `LinkedIn page ${l.name}`), manual },
    trademark: {
      risk: out.trademark.risk,
      reason: out.trademark.reason,
      marks: keep(out.trademark.marks, (m) => `Mark ${m.mark}`),
    },
    summary: out.summary,
    checked_at: now,
    unverified,
  };
}
