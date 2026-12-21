import type { ResearchResult } from "./types";

export type PossibleItem = {
  key: string;
  researchId: string;
  notes: string;
  savedAt: string;
  meaning: string | null;
  result: ResearchResult;
};

const RIVAL_WORD = { none: "None", loose: "Loose", close: "Close" } as const;
const LINKEDIN_WORD = { free: "Free", taken: "Taken", not_checked: "Not checked" } as const;

export function comText(r: ResearchResult): string {
  return r.com.label;
}

export function allSources(r: ResearchResult): string[] {
  const urls = [
    ...r.com.sources.filter((s) => s.startsWith("http") && !s.includes("api.godaddy.com")),
    ...(r.com.listingUrl ? [r.com.listingUrl] : []),
    ...r.similar.map((s) => s.url),
    ...r.linkedin.found.map((l) => l.url),
    ...r.trademark.marks.map((m) => m.url),
  ];
  return [...new Set(urls)];
}

export function keyMark(r: ResearchResult): string {
  const m = r.trademark.marks[0];
  if (!m) return "None found";
  return [m.mark, m.office, m.number, m.classes.length ? `cl. ${m.classes.join("/")}` : null, m.status]
    .filter(Boolean)
    .join(" · ");
}

export function rows(items: PossibleItem[]) {
  return items.map((i) => ({
    Name: i.result.name,
    Meaning: i.meaning ?? "",
    ".com": comText(i.result),
    "Similar names": i.result.similar.length
      ? `${RIVAL_WORD[i.result.rival]}: ${i.result.similar.map((s) => s.name).join(", ")}`
      : RIVAL_WORD[i.result.rival],
    LinkedIn: LINKEDIN_WORD[i.result.linkedin.manual],
    "TM risk": i.result.trademark.risk,
    "Key mark": keyMark(i.result),
    Notes: i.notes,
    Checked: i.result.checked_at.slice(0, 10),
    Sources: allSources(i.result).join(" "),
  }));
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(items: PossibleItem[]): string {
  const data = rows(items);
  const headers = ["Name", "Meaning", ".com", "Similar names", "LinkedIn", "TM risk", "Key mark", "Notes", "Checked", "Sources"] as const;
  return [headers.join(","), ...data.map((r) => headers.map((h) => csvCell(r[h])).join(","))].join("\n") + "\n";
}

const mdCell = (v: string) => v.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function toMarkdown(items: PossibleItem[]): string {
  const headers = ["Name", ".com", "Similar names", "LinkedIn", "TM risk", "Key mark", "Sources"] as const;
  const data = rows(items).map((r) => ({
    ...r,
    Sources: allSources(items.find((i) => i.result.name === r.Name)!.result)
      .map((u, n) => `[${n + 1}](${u})`)
      .join(" "),
  }));
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...data.map((r) => `| ${headers.map((h) => mdCell(r[h])).join(" | ")} |`),
  ].join("\n");
}
