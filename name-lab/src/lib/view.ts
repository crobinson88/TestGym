import type { ComStatus, DomainCheck, Rival, Risk, Stage } from "./types";
import type { Tone } from "@/components/ui";

export function comPill(d: DomainCheck | undefined | null): { tone: Tone; text: string } {
  if (!d) return { tone: "busy", text: "Checking" };
  const map: Record<ComStatus, Tone> = { free: "ok", sale: "warn", taken: "bad", error: "neutral" };
  return { tone: map[d.status], text: d.label };
}

export const comShort: Record<ComStatus, string> = { free: "Free", sale: "For sale", taken: "Taken", error: "Check failed" };

export function riskTone(r: Risk): Tone {
  return r === "Low" ? "ok" : r === "Low–Med" || r === "Medium" ? "warn" : "bad";
}

export function rivalPill(r: Rival): { tone: Tone; text: string } {
  return r === "none" ? { tone: "ok", text: "None" } : r === "loose" ? { tone: "warn", text: "Loose" } : { tone: "bad", text: "Close" };
}

export const RISK_ORDER: Risk[] = ["Low", "Low–Med", "Medium", "Med–High", "High"];

export function stageText(s: Stage): string {
  return s === "done" ? "✓" : s === "error" ? "failed" : s === "running" ? "…" : "waiting";
}

export function registerLinks(name: string) {
  const q = encodeURIComponent(name);
  return [
    { label: "TMview", href: `https://www.tmdn.org/tmview/#/tmview/results?page=1&pageSize=30&criteria=F&basicSearch=${q}` },
    { label: "USPTO", href: `https://tmsearch.uspto.gov/search/search-results?query=${q}&section=default` },
    { label: "INPI", href: `https://data.inpi.fr/search?q=${q}&type=brands` },
    { label: "WIPO Brand DB", href: `https://branddb.wipo.int/en/quicksearch/results?by=brandName&v=${q}` },
    { label: "UK IPO", href: `https://trademarks.ipo.gov.uk/ipo-tmtext?searchType=WORD&word=${q}` },
  ];
}

export const linkedinSearch = (name: string) =>
  `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(name)}`;

export function usageLine(u: { inputTokens: number; outputTokens: number; webSearches: number; webFetches: number; costUsd: number } | null) {
  if (!u) return null;
  const n = (x: number) => x.toLocaleString("en-US");
  const parts = [`${n(u.inputTokens)} tokens in`, `${n(u.outputTokens)} out`];
  if (u.webSearches) parts.push(`${u.webSearches} searches`);
  if (u.webFetches) parts.push(`${u.webFetches} page fetches`);
  parts.push(`est. $${u.costUsd.toFixed(2)}`);
  return parts.join(" · ");
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const notifyPossibleChanged = () => window.dispatchEvent(new Event("namelab:possible"));
