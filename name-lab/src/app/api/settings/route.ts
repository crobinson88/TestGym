import { config } from "../../../../config";
import { godaddyCredential } from "@/lib/godaddy";
import { body, fail, ok } from "@/lib/http";
import type { Rules } from "@/lib/rules";
import { getGoDaddyStatus, isMockAi, isMockDomains, loadRules, loadSettings, saveRules, saveSettings, type AppSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function snapshot() {
  const cred = godaddyCredential();
  const [settings, rules, godaddyStatus] = await Promise.all([loadSettings(), loadRules(), getGoDaddyStatus()]);
  return {
    settings,
    defaults: { businessContext: config.businessContext, modelGenerate: config.models.generate, modelResearch: config.models.research, maxNamesPerRun: config.maxNamesPerRun },
    rules,
    keys: {
      anthropic: process.env.ANTHROPIC_API_KEY?.trim() ? "set" : "not set",
      godaddy: cred ? (cred.kind === "pat" ? "set (personal access token)" : "set (key + secret)") : "not set",
    },
    godaddyStatus,
    mock: { ai: isMockAi(), domains: isMockDomains() },
  };
}

export async function GET() {
  return ok(await snapshot());
}

const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isBannedList = (v: unknown) =>
  Array.isArray(v) && v.every((x) => x && typeof x.text === "string" && x.text.trim() && typeof x.reason === "string");

export async function PUT(req: Request) {
  const b = await body<{ settings?: Partial<AppSettings>; rules?: Rules }>(req);
  if (!b) return fail("Send JSON");
  if (b.settings) {
    const s = b.settings;
    const max = Number(s.maxNamesPerRun);
    if (s.maxNamesPerRun !== undefined && (!Number.isInteger(max) || max < 1 || max > 30)) return fail("Max names per run must be 1 to 30");
    if (s.businessContext !== undefined && !s.businessContext.trim()) return fail("Business context can't be empty");
    if ((s.modelGenerate !== undefined && !s.modelGenerate.trim()) || (s.modelResearch !== undefined && !s.modelResearch.trim())) return fail("Model names can't be empty");
    await saveSettings({ ...s, maxNamesPerRun: s.maxNamesPerRun === undefined ? undefined : max });
  }
  if (b.rules) {
    const r = b.rules;
    const min = Number(r.minLetters);
    const max = Number(r.maxLetters);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) return fail("Letter range is invalid");
    if (!isStrList(r.conflicts) || !isStrList(r.ruledOut)) return fail("Lists must be text");
    if (!isBannedList(r.bannedSubstrings) || !isBannedList(r.bannedStartOrEnd) || !isBannedList(r.bannedEndings)) return fail("Each banned text needs a reason");
    await saveRules({
      minLetters: min,
      maxLetters: max,
      bannedSubstrings: r.bannedSubstrings,
      bannedStartOrEnd: r.bannedStartOrEnd,
      bannedEndings: r.bannedEndings,
      conflictDistance: Number.isInteger(Number(r.conflictDistance)) ? Number(r.conflictDistance) : 1,
      conflicts: r.conflicts.map((x) => x.trim()).filter(Boolean),
      ruledOut: r.ruledOut.map((x) => x.trim()).filter(Boolean),
    });
  }
  return ok(await snapshot());
}
