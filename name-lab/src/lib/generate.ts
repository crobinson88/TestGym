import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "../../config";
import { addUsage, anthropic, emptyUsage, FALLBACK_BETA, loadPrompt } from "./anthropic";
import { db } from "./db";
import { MOCK_CANDIDATES } from "./fixtures";
import { filterCandidates, nameKey, type Candidate, type Removed, type Rules } from "./rules";
import { isMockAi, loadRules, loadSettings } from "./settings";
import type { Usage } from "./types";

export type Style = "invented" | "compounds" | "both";

export type GenerateInput = {
  themes: string[];
  words: string[];
  suffixes: string[];
  style: Style;
  exclude: string[];
  allowResearched: boolean;
};

export type GenerateOutput = {
  names: Candidate[];
  removed: Removed[];
  usage: Usage;
  mock: boolean;
};

const Schema = z.object({
  candidates: z.array(z.object({ name: z.string(), meaning: z.string() })),
});

const STYLE_TEXT: Record<Style, string> = {
  invented: "Invented words only (coined names like Valtisse), not dictionary compounds.",
  compounds: "Real-word compounds only (like Credithread or OneLoom), written as one word.",
  both: "A mix of invented words and real-word compounds.",
};

const list = (xs: string[], none = "(none)") => (xs.length ? xs.join(", ") : none);

export function buildGeneratePrompt(input: GenerateInput, rules: Rules, businessContext: string, count: number, avoid: string[]) {
  return loadPrompt("generate.md", {
    count: String(count),
    business_context: businessContext,
    themes: list(input.themes, "(open: use the business context)"),
    words: list(input.words),
    suffixes: list(input.suffixes),
    style: STYLE_TEXT[input.style],
    min_letters: String(rules.minLetters),
    max_letters: String(rules.maxLetters),
    banned_substrings: list(rules.bannedSubstrings.map((b) => `"${b.text}"`)),
    banned_start_or_end: list(rules.bannedStartOrEnd.map((b) => `"${b.text}"`)),
    banned_endings: list(rules.bannedEndings.map((b) => `"${b.text}"`)),
    conflicts: list(rules.conflicts),
    ruled_out: list(rules.ruledOut),
    avoid: list(avoid.slice(-300)),
  });
}

function researchedKeys(): Set<string> {
  const rows = db().prepare("select distinct key from research where status='done'").all() as { key: string }[];
  return new Set(rows.map((r) => r.key));
}

async function askClaude(prompt: string, model: string, usage: Usage): Promise<{ candidates: Candidate[]; usage: Usage }> {
  const res = await anthropic().beta.messages.parse({
    model,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: config.effort.generate, format: betaZodOutputFormat(Schema) },
    messages: [{ role: "user", content: prompt }],
  });
  const next = addUsage(usage, model, res.usage);
  if (res.stop_reason === "refusal") throw new Error("Claude declined to generate names for this request.");
  if (!res.parsed_output) throw new Error("Claude's reply couldn't be read as a list of names. Try again.");
  return { candidates: res.parsed_output.candidates, usage: next };
}

export async function generateNames(input: GenerateInput): Promise<GenerateOutput> {
  const rules = loadRules();
  const settings = loadSettings();
  const mock = isMockAi();
  const researched = input.allowResearched ? new Set<string>() : researchedKeys();
  const seen = new Set(input.exclude.map(nameKey));
  const kept: Candidate[] = [];
  const removed: Removed[] = [];
  let usage = emptyUsage();

  for (let round = 0; round < 4 && kept.length < config.namesPerBatch; round++) {
    const need = config.namesPerBatch - kept.length;
    const ask = round === 0 ? config.overGenerate : Math.max(20, need * 2);
    const avoid = [...input.exclude, ...kept.map((k) => k.name), ...removed.map((r) => r.name)];
    let candidates: Candidate[];
    if (mock) {
      await new Promise((r) => setTimeout(r, 900));
      const offset = round * 7;
      candidates = [...MOCK_CANDIDATES.slice(offset), ...MOCK_CANDIDATES.slice(0, offset)];
    } else {
      const prompt = buildGeneratePrompt(input, rules, settings.businessContext, ask, avoid);
      ({ candidates, usage } = await askClaude(prompt, settings.modelGenerate, usage));
    }
    const res = filterCandidates(candidates, rules, { researched, seen });
    for (const c of res.kept) {
      seen.add(nameKey(c.name));
      if (kept.length < config.namesPerBatch) kept.push(c);
    }
    for (const r of res.removed) {
      if (r.reasons.length === 1 && r.reasons[0] === "Duplicate") continue;
      seen.add(nameKey(r.name));
      removed.push(r);
    }
    if (mock) break;
  }

  const now = new Date().toISOString();
  const runId = crypto.randomUUID();
  db()
    .prepare("insert into runs(id,kind,created_at,input,model,usage,note) values(?,?,?,?,?,?,?)")
    .run(runId, "generate", now, JSON.stringify(input), mock ? "mock" : settings.modelGenerate, JSON.stringify(usage), `${kept.length} kept, ${removed.length} removed`);
  const upsert = db().prepare(
    `insert into names(key,name,meaning,run_id,created_at) values(?,?,?,?,?)
     on conflict(key) do update set meaning=excluded.meaning, run_id=excluded.run_id`,
  );
  for (const k of kept) upsert.run(nameKey(k.name), k.name, k.meaning, runId, now);

  return { names: kept, removed, usage, mock };
}
