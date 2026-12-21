export type BannedText = { text: string; reason: string };

export type Rules = {
  minLetters: number;
  maxLetters: number;
  bannedSubstrings: BannedText[];
  bannedStartOrEnd: BannedText[];
  bannedEndings: BannedText[];
  conflictDistance: number;
  conflicts: string[];
  ruledOut: string[];
};

export type Candidate = { name: string; meaning: string };
export type Removed = { name: string; reasons: string[] };

export type CheckOptions = {
  researched?: Set<string>;
  seen?: Set<string>;
};

export const nameKey = (name: string) => name.trim().toLowerCase();

export function cleanName(raw: string): string {
  const compact = raw.trim().replace(/\s+/g, "");
  return compact.charAt(0).toUpperCase() + compact.slice(1);
}

export function levenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[t.length];
}

export function checkName(raw: string, rules: Rules, opts: CheckOptions = {}): string[] {
  const name = cleanName(raw);
  const key = nameKey(name);
  const reasons: string[] = [];

  if (!/^[A-Za-z]+$/.test(name)) {
    reasons.push(
      /[^\x00-\x7F]/.test(name)
        ? "Has accented or non-English letters"
        : "Use letters only (no spaces, digits or hyphens)",
    );
  }
  const letters = name.replace(/[^A-Za-z]/g, "").length;
  if (letters < rules.minLetters || letters > rules.maxLetters) {
    reasons.push(`${letters} letters (keep to ${rules.minLetters}–${rules.maxLetters})`);
  }
  for (const b of rules.bannedSubstrings) {
    if (key.includes(b.text.toLowerCase())) reasons.push(b.reason);
  }
  for (const b of rules.bannedStartOrEnd) {
    const t = b.text.toLowerCase();
    if (key.startsWith(t) || key.endsWith(t)) reasons.push(b.reason);
  }
  for (const b of rules.bannedEndings) {
    if (key.endsWith(b.text.toLowerCase())) reasons.push(b.reason);
  }
  if (rules.ruledOut.some((r) => nameKey(r) === key)) {
    reasons.push("Already ruled out");
  }
  for (const c of rules.conflicts) {
    const d = levenshtein(key, c);
    if (d <= rules.conflictDistance) {
      reasons.push(d === 0 ? `Same as known conflict ${c}` : `One letter away from ${c}`);
    }
  }
  if (opts.researched?.has(key)) reasons.push("Already researched");
  if (opts.seen?.has(key)) reasons.push("Duplicate");
  return reasons;
}

export function filterCandidates(
  candidates: Candidate[],
  rules: Rules,
  opts: CheckOptions = {},
): { kept: Candidate[]; removed: Removed[] } {
  const seen = new Set(opts.seen ?? []);
  const kept: Candidate[] = [];
  const removed: Removed[] = [];
  for (const c of candidates) {
    const name = cleanName(c.name);
    const reasons = checkName(name, rules, { researched: opts.researched, seen });
    seen.add(nameKey(name));
    if (reasons.length) removed.push({ name, reasons });
    else kept.push({ name, meaning: c.meaning.trim() });
  }
  return { kept, removed };
}
